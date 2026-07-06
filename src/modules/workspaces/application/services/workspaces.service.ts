import { Injectable } from '@nestjs/common';
import { DomainError } from '../../../../common/errors/domain-error';
import { AuditService } from '../../../audit/application/services/audit.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccessControlService } from '../../../../common/access/access-control.service';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessControlService,
  ) {}

  async listForUser(userId: string) {
    return this.prisma.client.workspace.findMany({
      where: {
        OR: [{ createdBy: userId }, { memberships: { some: { userId } } }],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(userId: string, workspaceId: string) {
    await this.access.workspaceRole(userId, workspaceId);
    return this.prisma.client.workspace.findUnique({
      where: { id: workspaceId },
      include: { memberships: { include: { user: true } } },
    });
  }

  async update(
    userId: string,
    workspaceId: string,
    input: { name?: string; slug?: string },
  ) {
    await this.access.requireWorkspaceRole(userId, workspaceId, [
      'owner',
      'admin',
    ]);
    return this.prisma.client.workspace.update({
      where: { id: workspaceId },
      data: input,
    });
  }

  async listMembers(userId: string, workspaceId: string) {
    await this.access.workspaceRole(userId, workspaceId);
    return this.prisma.client.workspaceMembership.findMany({
      where: { workspaceId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async upsertMember(
    actorId: string,
    workspaceId: string,
    targetUserId: string,
    role: 'owner' | 'admin' | 'teacher' | 'student',
  ) {
    await this.access.requireWorkspaceRole(actorId, workspaceId, [
      'owner',
      'admin',
    ]);
    const member = await this.prisma.client.workspaceMembership.upsert({
      where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
      update: { role },
      create: { workspaceId, userId: targetUserId, role },
    });
    await this.audit.record({
      event: 'workspace.member.upserted',
      actorId,
      workspaceId,
      entityType: 'profile',
      entityId: targetUserId,
      metadata: { role },
    });
    return member;
  }

  async removeMember(
    actorId: string,
    workspaceId: string,
    targetUserId: string,
  ) {
    await this.access.requireWorkspaceRole(actorId, workspaceId, [
      'owner',
      'admin',
    ]);
    const workspace = await this.prisma.client.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (workspace?.createdBy === targetUserId) {
      throw new DomainError(
        'WORKSPACE_OWNER_REQUIRED',
        'No se puede retirar al propietario del workspace.',
        409,
      );
    }
    await this.prisma.client.workspaceMembership.delete({
      where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    });
    return { removed: true };
  }

  async createPersonal(
    userId: string,
    input: { name: string; slug: string; type?: 'personal' | 'institution' },
  ) {
    const workspace = await this.prisma.client.workspace.create({
      data: {
        name: input.name,
        slug: input.slug,
        type: input.type ?? 'personal',
        createdBy: userId,
        memberships: {
          create: {
            userId,
            role: 'owner',
          },
        },
      },
    });

    await this.audit.record({
      event: 'workspace.created',
      actorId: userId,
      workspaceId: workspace.id,
      entityType: 'workspace',
      entityId: workspace.id,
    });

    return workspace;
  }

  async deleteWorkspace(userId: string, workspaceId: string) {
    const workspace = await this.prisma.client.workspace.findUnique({
      where: { id: workspaceId },
      include: { memberships: { where: { userId } } },
    });

    if (!workspace) {
      throw new DomainError(
        'WORKSPACE_NOT_FOUND',
        'Workspace no encontrado.',
        404,
      );
    }

    const role = workspace.memberships[0]?.role;
    if (
      workspace.createdBy !== userId &&
      role !== 'owner' &&
      role !== 'admin'
    ) {
      throw new DomainError(
        'WORKSPACE_FORBIDDEN',
        'No tienes permisos para eliminar este workspace.',
        403,
      );
    }

    await this.audit.record({
      event: 'workspace.deleted',
      actorId: userId,
      workspaceId,
      entityType: 'workspace',
      entityId: workspaceId,
    });

    return this.prisma.client.workspace.delete({ where: { id: workspaceId } });
  }
}
