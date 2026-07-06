import { Injectable } from '@nestjs/common';
import { Prisma, SnapshotReason } from '@prisma/client';
import { AuditService } from '../../../audit/application/services/audit.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccessControlService } from '../../../../common/access/access-control.service';
import { CollaborationService } from '../../../collaboration/application/services/collaboration.service';
import { DomainError } from '../../../../common/errors/domain-error';

@Injectable()
export class SnapshotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessControlService,
    private readonly collaboration: CollaborationService,
  ) {}

  async list(userId: string, mapId: string) {
    await this.access.mapPermission(userId, mapId);
    return this.prisma.client.mapSnapshot.findMany({
      where: { mapId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(
    userId: string,
    mapId: string,
    input: { reason?: string; canvasState: unknown; schemaVersion?: number },
  ) {
    await this.access.requireMapEditable(userId, mapId);
    const snapshot = await this.prisma.client.mapSnapshot.create({
      data: {
        mapId,
        reason: (input.reason ?? 'manual') as SnapshotReason,
        schemaVersion: input.schemaVersion ?? 1,
        canvasState: input.canvasState as Prisma.InputJsonValue,
        createdBy: userId,
      },
    });

    await this.audit.record({
      event: 'snapshot.created',
      actorId: userId,
      mapId,
      entityType: 'map_snapshot',
      entityId: snapshot.id,
    });

    return snapshot;
  }

  async get(userId: string, mapId: string, snapshotId: string) {
    await this.access.mapPermission(userId, mapId);
    const snapshot = await this.prisma.client.mapSnapshot.findFirst({
      where: { id: snapshotId, mapId },
    });
    if (!snapshot)
      throw new DomainError(
        'SNAPSHOT_NOT_FOUND',
        'Snapshot no encontrado.',
        404,
      );
    return snapshot;
  }

  async restore(userId: string, mapId: string, snapshotId: string) {
    await this.access.requireMapManager(userId, mapId);
    const snapshot = await this.get(userId, mapId, snapshotId);
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
    });
    if (!map)
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    const current = await this.prisma.client.mapSnapshot.findFirst({
      where: { mapId },
      orderBy: { createdAt: 'desc' },
    });
    if (current) {
      await this.prisma.client.mapSnapshot.create({
        data: {
          mapId,
          schemaVersion: current.schemaVersion,
          reason: 'auto_checkpoint',
          canvasState: current.canvasState as Prisma.InputJsonValue,
          createdBy: userId,
        },
      });
    }
    const provider = await this.collaboration.replaceStorage(
      map.liveblocksRoomId,
      snapshot.canvasState as Record<string, unknown>,
    );
    const restored = await this.prisma.client.mapSnapshot.create({
      data: {
        mapId,
        schemaVersion: snapshot.schemaVersion,
        reason: 'restore',
        canvasState: snapshot.canvasState as Prisma.InputJsonValue,
        createdBy: userId,
      },
    });
    await this.audit.record({
      event: 'snapshot.restored',
      actorId: userId,
      workspaceId: map.workspaceId,
      mapId,
      entityType: 'map_snapshot',
      entityId: snapshotId,
      metadata: { restoredSnapshotId: restored.id },
    });
    return { snapshot: restored, provider };
  }
}
