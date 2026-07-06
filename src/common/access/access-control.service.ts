import { Injectable } from '@nestjs/common';
import { DomainError } from '../errors/domain-error';
import { PrismaService } from '../../modules/prisma/prisma.service';

type WorkspaceRole = 'owner' | 'admin' | 'teacher' | 'student';
type MapPermission = 'owner' | 'editor' | 'viewer';

@Injectable()
export class AccessControlService {
  constructor(private readonly prisma: PrismaService) {}

  async workspaceRole(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceRole> {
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

    if (workspace.createdBy === userId) {
      return 'owner';
    }

    const role = workspace.memberships[0]?.role;
    if (!role) {
      throw new DomainError(
        'WORKSPACE_FORBIDDEN',
        'No tienes acceso a este workspace.',
        403,
      );
    }

    return role;
  }

  async requireWorkspaceRole(
    userId: string,
    workspaceId: string,
    roles: WorkspaceRole[],
  ) {
    const role = await this.workspaceRole(userId, workspaceId);
    if (!roles.includes(role)) {
      throw new DomainError(
        'WORKSPACE_FORBIDDEN',
        'Tu rol no permite realizar esta accion.',
        403,
      );
    }
    return role;
  }

  async mapPermission(userId: string, mapId: string): Promise<MapPermission> {
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
      include: {
        members: { where: { userId } },
        workspace: { include: { memberships: { where: { userId } } } },
        course: { include: { memberships: { where: { userId } } } },
      },
    });

    if (!map || map.status === 'archived') {
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    }
    if (map.ownerId === userId) return 'owner';

    const workspaceRole = map.workspace.memberships[0]?.role;
    if (
      map.workspace.createdBy === userId ||
      workspaceRole === 'owner' ||
      workspaceRole === 'admin'
    ) {
      return 'owner';
    }

    const explicit = map.members[0]?.permission;
    if (explicit) return explicit;

    const courseRole = map.course?.memberships[0]?.role;
    if (courseRole === 'teacher') return 'editor';
    if (courseRole === 'student') return 'viewer';

    throw new DomainError(
      'MAP_FORBIDDEN',
      'No tienes permisos para acceder a este mapa.',
      403,
    );
  }

  async requireMapEditable(userId: string, mapId: string) {
    const permission = await this.mapPermission(userId, mapId);
    if (permission === 'viewer') {
      throw new DomainError(
        'MAP_FORBIDDEN',
        'No tienes permisos para editar este mapa.',
        403,
      );
    }

    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
      select: { editingLocked: true, ownerId: true },
    });
    if (map?.editingLocked && permission !== 'owner') {
      throw new DomainError(
        'MAP_EDITING_LOCKED',
        'El docente bloqueo temporalmente la edicion.',
        423,
      );
    }
    return permission;
  }

  async requireMapManager(userId: string, mapId: string) {
    const permission = await this.mapPermission(userId, mapId);
    if (permission !== 'owner') {
      throw new DomainError(
        'MAP_FORBIDDEN',
        'Solo el propietario o un administrador puede realizar esta accion.',
        403,
      );
    }
    return permission;
  }
}
