import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { DomainError } from '../../../../common/errors/domain-error';
import { createOpaqueToken, hashSecret } from '../../../../common/utils/hash';
import { AuditService } from '../../../audit/application/services/audit.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccessControlService } from '../../../../common/access/access-control.service';

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessControlService,
  ) {}

  async createSession(
    userId: string,
    mapId: string,
    input: {
      title?: string;
      startsAt?: string;
      endsAt?: string;
      maxParticipants?: number;
    },
  ) {
    await this.access.requireMapManager(userId, mapId);
    const joinCode = createOpaqueToken(6)
      .replace(/[-_]/g, '')
      .slice(0, 8)
      .toUpperCase();
    const session = await this.prisma.client.collaborationSession.create({
      data: {
        mapId,
        title: input.title,
        startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
        endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
        maxParticipants: input.maxParticipants ?? 15,
        joinCodeHash: hashSecret(joinCode),
        createdBy: userId,
      },
    });

    await this.audit.record({
      event: 'session.created',
      actorId: userId,
      mapId,
      entityType: 'collaboration_session',
      entityId: session.id,
    });

    return { ...session, joinCode };
  }

  async createInvite(
    userId: string,
    mapId: string,
    input: {
      sessionId?: string;
      permission?: 'editor' | 'viewer';
      expiresAt?: string;
      maxUses?: number;
    },
  ) {
    await this.access.requireMapManager(userId, mapId);
    if (input.sessionId) {
      const session = await this.prisma.client.collaborationSession.findUnique({
        where: { id: input.sessionId },
      });
      if (!session || session.mapId !== mapId) {
        throw new DomainError(
          'SESSION_NOT_FOUND',
          'La sesion no pertenece al mapa.',
          404,
        );
      }
    }
    const token = createOpaqueToken();
    const invite = await this.prisma.client.mapInvite.create({
      data: {
        mapId,
        sessionId: input.sessionId,
        tokenHash: hashSecret(token),
        permission: input.permission ?? 'editor',
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
        maxUses: input.maxUses,
        createdBy: userId,
      },
    });

    await this.audit.record({
      event: 'invite.created',
      actorId: userId,
      mapId,
      entityType: 'map_invite',
      entityId: invite.id,
    });

    return { ...invite, token };
  }

  async resolveInvite(token: string) {
    const invite = await this.findUsableInvite(token);

    return {
      invite: {
        id: invite.id,
        permission: invite.permission,
        status: invite.status,
        expiresAt: invite.expiresAt,
        maxUses: invite.maxUses,
        useCount: invite.useCount,
      },
      map: {
        id: invite.map.id,
        title: invite.map.title,
        description: invite.map.description,
        liveblocksRoomId: invite.map.liveblocksRoomId,
        workspaceId: invite.map.workspaceId,
        courseId: invite.map.courseId,
      },
      session: invite.session
        ? {
            id: invite.session.id,
            title: invite.session.title,
            status: invite.session.status,
            startsAt: invite.session.startsAt,
            endsAt: invite.session.endsAt,
          }
        : null,
    };
  }

  async acceptInvite(user: AuthenticatedUser, token: string) {
    const invite = await this.findUsableInvite(token);

    await this.prisma.client.profile.upsert({
      where: { id: user.id },
      update: {
        email: user.email ?? '',
        displayName: user.displayName ?? user.email ?? 'Usuario',
      },
      create: {
        id: user.id,
        email: user.email ?? '',
        displayName: user.displayName ?? user.email ?? 'Usuario',
      },
    });

    await this.grantInviteAccess(invite, user.id);

    await this.audit.record({
      event: 'invite.accepted',
      actorId: user.id,
      mapId: invite.mapId,
      entityType: 'map_invite',
      entityId: invite.id,
      metadata: {
        permission: invite.permission,
        sessionId: invite.sessionId,
      },
    });

    return {
      mapId: invite.mapId,
      permission: invite.permission,
      accepted: true,
      redirectTo: `/maps/${invite.mapId}`,
    };
  }

  async listSessions(userId: string, mapId: string) {
    await this.access.mapPermission(userId, mapId);
    return this.prisma.client.collaborationSession.findMany({
      where: { mapId },
      include: { _count: { select: { participants: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async startSession(userId: string, sessionId: string) {
    const session = await this.getManagedSession(userId, sessionId);
    if (session.status !== 'scheduled') {
      throw new DomainError(
        'SESSION_INVALID_STATE',
        'Solo una sesion programada puede iniciarse.',
        409,
      );
    }
    const updated = await this.prisma.client.collaborationSession.update({
      where: { id: sessionId },
      data: { status: 'active', startsAt: session.startsAt ?? new Date() },
    });
    await this.audit.record({
      event: 'session.started',
      actorId: userId,
      mapId: session.mapId,
      entityType: 'collaboration_session',
      entityId: sessionId,
    });
    return updated;
  }

  async endSession(
    userId: string,
    sessionId: string,
    input: { canvasState?: Record<string, unknown>; schemaVersion?: number },
  ) {
    const session = await this.getManagedSession(userId, sessionId);
    if (session.status !== 'active') {
      throw new DomainError(
        'SESSION_INVALID_STATE',
        'Solo una sesion activa puede finalizarse.',
        409,
      );
    }
    const result = await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.collaborationSession.update({
        where: { id: sessionId },
        data: { status: 'ended', endsAt: new Date() },
      });
      const snapshot = input.canvasState
        ? await tx.mapSnapshot.create({
            data: {
              mapId: session.mapId,
              schemaVersion: input.schemaVersion ?? 1,
              reason: 'session_end',
              canvasState: input.canvasState as Prisma.InputJsonValue,
              createdBy: userId,
            },
          })
        : null;
      return { session: updated, snapshot };
    });
    await this.audit.record({
      event: 'session.ended',
      actorId: userId,
      mapId: session.mapId,
      entityType: 'collaboration_session',
      entityId: sessionId,
    });
    return { ...result, metrics: await this.sessionMetrics(userId, sessionId) };
  }

  async joinByCode(user: AuthenticatedUser, code: string) {
    const session = await this.prisma.client.collaborationSession.findFirst({
      where: { joinCodeHash: hashSecret(code.trim().toUpperCase()) },
      include: { map: true, _count: { select: { participants: true } } },
    });
    if (!session)
      throw new DomainError(
        'SESSION_CODE_INVALID',
        'El codigo no existe.',
        404,
      );
    if (session.status === 'ended' || session.status === 'cancelled') {
      throw new DomainError('SESSION_EXPIRED', 'La sesion ya finalizo.', 410);
    }
    if (session.endsAt && session.endsAt.getTime() < Date.now()) {
      throw new DomainError('SESSION_EXPIRED', 'La sesion ha expirado.', 410);
    }
    const alreadyJoined =
      await this.prisma.client.sessionParticipant.findUnique({
        where: { sessionId_userId: { sessionId: session.id, userId: user.id } },
      });
    if (
      !alreadyJoined &&
      session._count.participants >= session.maxParticipants
    ) {
      throw new DomainError(
        'SESSION_FULL',
        'La sesion alcanzo el maximo de participantes.',
        409,
      );
    }
    await this.ensureProfile(user);
    await this.prisma.client.$transaction([
      this.prisma.client.mindMapMember.upsert({
        where: { mapId_userId: { mapId: session.mapId, userId: user.id } },
        update: {},
        create: {
          mapId: session.mapId,
          userId: user.id,
          permission: 'editor',
          grantedBy: session.createdBy,
        },
      }),
      this.prisma.client.sessionParticipant.upsert({
        where: { sessionId_userId: { sessionId: session.id, userId: user.id } },
        update: { lastActiveAt: new Date() },
        create: { sessionId: session.id, userId: user.id },
      }),
    ]);
    return {
      sessionId: session.id,
      mapId: session.mapId,
      permission: 'editor',
      joined: true,
    };
  }

  async heartbeat(userId: string, sessionId: string) {
    const participant = await this.prisma.client.sessionParticipant.updateMany({
      where: { sessionId, userId },
      data: { lastActiveAt: new Date() },
    });
    if (!participant.count)
      throw new DomainError(
        'SESSION_PARTICIPANT_NOT_FOUND',
        'No perteneces a esta sesion.',
        404,
      );
    return { active: true };
  }

  async sessionMetrics(userId: string, sessionId: string) {
    const session = await this.prisma.client.collaborationSession.findUnique({
      where: { id: sessionId },
      include: {
        participants: true,
        map: {
          include: { snapshots: { orderBy: { createdAt: 'desc' }, take: 1 } },
        },
      },
    });
    if (!session)
      throw new DomainError('SESSION_NOT_FOUND', 'Sesion no encontrada.', 404);
    await this.access.mapPermission(userId, session.mapId);
    const state = session.map.snapshots[0]?.canvasState as
      | { nodes?: unknown[] }
      | undefined;
    return {
      sessionId,
      participants: session.participants.length,
      activeParticipants: session.participants.filter(
        (p) => p.lastActiveAt.getTime() >= Date.now() - 120_000,
      ).length,
      nodesCreated: Array.isArray(state?.nodes) ? state.nodes.length : 0,
      status: session.status,
      startedAt: session.startsAt,
      endedAt: session.endsAt,
    };
  }

  async revokeInvite(userId: string, inviteId: string) {
    const invite = await this.prisma.client.mapInvite.findUnique({
      where: { id: inviteId },
    });
    if (!invite)
      throw new DomainError('INVITE_INVALID', 'Invitacion no encontrada.', 404);
    await this.access.requireMapManager(userId, invite.mapId);
    return this.prisma.client.mapInvite.update({
      where: { id: inviteId },
      data: { status: 'revoked', revokedAt: new Date() },
    });
  }

  private async getManagedSession(userId: string, sessionId: string) {
    const session = await this.prisma.client.collaborationSession.findUnique({
      where: { id: sessionId },
    });
    if (!session)
      throw new DomainError('SESSION_NOT_FOUND', 'Sesion no encontrada.', 404);
    await this.access.requireMapManager(userId, session.mapId);
    return session;
  }

  private async ensureProfile(user: AuthenticatedUser) {
    return this.prisma.client.profile.upsert({
      where: { id: user.id },
      update: {
        email: user.email ?? '',
        displayName: user.displayName ?? user.email ?? 'Usuario',
      },
      create: {
        id: user.id,
        email: user.email ?? '',
        displayName: user.displayName ?? user.email ?? 'Usuario',
      },
    });
  }

  private async grantInviteAccess(
    invite: Awaited<ReturnType<SessionsService['findUsableInvite']>>,
    userId: string,
  ) {
    const nextUseCount = invite.useCount + 1;
    await this.prisma.client.$transaction(async (tx) => {
      const claimed = await tx.mapInvite.updateMany({
        where: {
          id: invite.id,
          status: 'active',
          useCount: invite.useCount,
        },
        data: {
          useCount: nextUseCount,
          status:
            invite.maxUses !== null && nextUseCount >= invite.maxUses
              ? 'consumed'
              : 'active',
        },
      });
      if (!claimed.count)
        throw new DomainError(
          'INVITE_LIMIT_REACHED',
          'La invitacion ya fue utilizada.',
          409,
        );
      await tx.mindMapMember.upsert({
        where: { mapId_userId: { mapId: invite.mapId, userId } },
        update: { permission: invite.permission, grantedBy: invite.createdBy },
        create: {
          mapId: invite.mapId,
          userId,
          permission: invite.permission,
          grantedBy: invite.createdBy,
        },
      });
      if (invite.sessionId) {
        await tx.sessionParticipant.upsert({
          where: { sessionId_userId: { sessionId: invite.sessionId, userId } },
          update: { lastActiveAt: new Date() },
          create: { sessionId: invite.sessionId, userId },
        });
      }
    });
  }

  private async findUsableInvite(token: string) {
    const invite = await this.prisma.client.mapInvite.findUnique({
      where: { tokenHash: hashSecret(token) },
      include: {
        map: true,
        session: true,
      },
    });

    if (!invite) {
      throw new DomainError(
        'INVITE_INVALID',
        'La invitacion no existe o el token es invalido.',
        404,
      );
    }

    if (invite.status !== 'active') {
      throw new DomainError(
        'INVITE_INVALID',
        'La invitacion ya no esta activa.',
        410,
      );
    }

    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      await this.prisma.client.mapInvite.update({
        where: { id: invite.id },
        data: { status: 'expired' },
      });
      throw new DomainError(
        'INVITE_EXPIRED',
        'La invitacion ha expirado.',
        410,
      );
    }

    if (invite.maxUses !== null && invite.useCount >= invite.maxUses) {
      throw new DomainError(
        'INVITE_LIMIT_REACHED',
        'La invitacion alcanzo su limite de usos.',
        410,
      );
    }

    return invite;
  }
}
