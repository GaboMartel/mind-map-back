import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { Prisma } from '@prisma/client';

interface AuditEventInput {
  event: string;
  actorId?: string;
  actorType?: 'user' | 'system' | 'ai';
  workspaceId?: string;
  mapId?: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditEventInput) {
    this.logger.log(input.event);

    try {
      await this.prisma.client.auditEvent.create({
        data: {
          event: input.event,
          actorId: input.actorId,
          actorType: input.actorType ?? 'user',
          workspaceId: input.workspaceId,
          mapId: input.mapId,
          entityType: input.entityType,
          entityId: input.entityId,
          metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch {
      this.logger.warn(`Audit event not persisted: ${input.event}`);
    }
  }
}
