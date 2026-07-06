import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DomainError } from '../../../../common/errors/domain-error';
import { AuditService } from '../../../audit/application/services/audit.service';
import { CollaborationService } from '../../../collaboration/application/services/collaboration.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccessControlService } from '../../../../common/access/access-control.service';

@Injectable()
export class MapsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly collaboration: CollaborationService,
    private readonly audit: AuditService,
    private readonly access: AccessControlService,
  ) {}

  listForUser(userId: string) {
    return this.prisma.client.mindMap.findMany({
      where: {
        status: 'active',
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
          {
            workspace: {
              memberships: {
                some: { userId, role: { in: ['owner', 'admin'] } },
              },
            },
          },
          { course: { memberships: { some: { userId } } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMap(userId: string, mapId: string) {
    const permission = await this.access.mapPermission(userId, mapId);
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
      include: {
        workspace: true,
        course: true,
        members: true,
      },
    });

    if (!map) {
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    }

    return { ...map, permission };
  }

  async createMap(
    userId: string,
    input: {
      workspaceId: string;
      courseId?: string;
      title: string;
      description?: string;
    },
  ) {
    await this.access.requireWorkspaceRole(userId, input.workspaceId, [
      'owner',
      'admin',
      'teacher',
    ]);
    if (input.courseId) {
      const course = await this.prisma.client.course.findUnique({
        where: { id: input.courseId },
      });
      if (!course || course.workspaceId !== input.workspaceId) {
        throw new DomainError(
          'COURSE_NOT_FOUND',
          'El curso no pertenece al workspace.',
          404,
        );
      }
    }
    const mapId = randomUUID();
    const roomId = `mindmap:${mapId}`;

    await this.collaboration.createPrivateRoom({
      roomId,
      ownerId: userId,
      mapId,
      workspaceId: input.workspaceId,
    });

    try {
      const map = await this.prisma.client.mindMap.create({
        data: {
          id: mapId,
          workspaceId: input.workspaceId,
          courseId: input.courseId,
          title: input.title,
          description: input.description,
          ownerId: userId,
          liveblocksRoomId: roomId,
          members: {
            create: {
              userId,
              permission: 'owner',
              grantedBy: userId,
            },
          },
          snapshots: {
            create: {
              schemaVersion: 1,
              reason: 'initial',
              createdBy: userId,
              canvasState: {
                schemaVersion: 1,
                rootNodeId: 'node-root',
                nodes: [],
                edges: [],
              },
            },
          },
        },
      });

      await this.audit.record({
        event: 'map.created',
        actorId: userId,
        workspaceId: input.workspaceId,
        mapId: map.id,
        entityType: 'mind_map',
        entityId: map.id,
      });

      return { ...map, permission: 'owner' };
    } catch (error) {
      await this.collaboration.deleteRoom(roomId);
      throw error;
    }
  }

  async getEffectivePermission(
    userId: string,
    mapId: string,
  ): Promise<'owner' | 'editor' | 'viewer'> {
    return this.access.mapPermission(userId, mapId);
  }

  async issueCollaborationToken(
    user: { id: string; email?: string; displayName?: string },
    mapId: string,
  ) {
    let permission = await this.access.mapPermission(user.id, mapId);
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
      select: {
        id: true,
        workspaceId: true,
        ownerId: true,
        liveblocksRoomId: true,
        editingLocked: true,
      },
    });

    if (!map) {
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    }
    if (map.editingLocked && permission !== 'owner') permission = 'viewer';

    await this.collaboration.ensureRoom({
      roomId: map.liveblocksRoomId,
      ownerId: map.ownerId,
      mapId: map.id,
      workspaceId: map.workspaceId,
    });

    const token = await this.collaboration.issueToken({
      roomId: map.liveblocksRoomId,
      userId: user.id,
      permission,
      userInfo: {
        name: user.displayName,
        email: user.email,
      },
    });

    await this.audit.record({
      event: 'collaboration.token.issued',
      actorId: user.id,
      workspaceId: map.workspaceId,
      mapId: map.id,
      entityType: 'mind_map',
      entityId: map.id,
      metadata: { permission },
    });

    return token;
  }

  async archiveMap(userId: string, mapId: string) {
    await this.access.requireMapManager(userId, mapId);

    const map = await this.prisma.client.mindMap.update({
      where: { id: mapId },
      data: { status: 'archived', archivedAt: new Date() },
    });

    await this.audit.record({
      event: 'map.archived',
      actorId: userId,
      workspaceId: map.workspaceId,
      mapId,
      entityType: 'mind_map',
      entityId: mapId,
    });

    return map;
  }

  async updateMap(
    userId: string,
    mapId: string,
    input: { title?: string; description?: string; editingLocked?: boolean },
  ) {
    await this.access.requireMapManager(userId, mapId);
    const map = await this.prisma.client.mindMap.update({
      where: { id: mapId },
      data: input,
    });
    await this.audit.record({
      event:
        input.editingLocked === undefined
          ? 'map.updated'
          : 'map.editing.changed',
      actorId: userId,
      workspaceId: map.workspaceId,
      mapId,
      entityType: 'mind_map',
      entityId: mapId,
      metadata: { editingLocked: input.editingLocked },
    });
    return map;
  }

  async listMembers(userId: string, mapId: string) {
    await this.access.mapPermission(userId, mapId);
    return this.prisma.client.mindMapMember.findMany({
      where: { mapId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async upsertMember(
    actorId: string,
    mapId: string,
    userId: string,
    permission: 'editor' | 'viewer',
  ) {
    await this.access.requireMapManager(actorId, mapId);
    const member = await this.prisma.client.mindMapMember.upsert({
      where: { mapId_userId: { mapId, userId } },
      update: { permission, grantedBy: actorId },
      create: { mapId, userId, permission, grantedBy: actorId },
    });
    await this.audit.record({
      event: 'map.member.upserted',
      actorId,
      mapId,
      entityType: 'profile',
      entityId: userId,
      metadata: { permission },
    });
    return member;
  }

  async removeMember(actorId: string, mapId: string, userId: string) {
    await this.access.requireMapManager(actorId, mapId);
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
    });
    if (map?.ownerId === userId) {
      throw new DomainError(
        'MAP_OWNER_REQUIRED',
        'No se puede retirar al propietario del mapa.',
        409,
      );
    }
    await this.prisma.client.mindMapMember.delete({
      where: { mapId_userId: { mapId, userId } },
    });
    return { removed: true };
  }
}
