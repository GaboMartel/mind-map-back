import { Injectable } from '@nestjs/common';
import { Liveblocks, LiveblocksError, PlainLsonObject } from '@liveblocks/node';
import { AppConfigService } from '../../../../config/app-config.service';
import { DomainError } from '../../../../common/errors/domain-error';

type CollaborationPermission = 'owner' | 'editor' | 'viewer';

@Injectable()
export class CollaborationService {
  private liveblocks?: Liveblocks;

  constructor(private readonly config: AppConfigService) {}

  async createPrivateRoom(input: {
    roomId: string;
    ownerId: string;
    mapId: string;
    workspaceId: string;
  }) {
    if (!this.config.liveblocksSecretKey) {
      return {
        id: input.roomId,
        provider: 'liveblocks',
        simulated: true,
      };
    }

    try {
      const room = await this.getLiveblocks().getOrCreateRoom(input.roomId, {
        defaultAccesses: [],
        usersAccesses: {
          [input.ownerId]: ['room:write'],
        },
        metadata: {
          mapId: input.mapId,
          workspaceId: input.workspaceId,
        },
      });

      return {
        id: room.id,
        provider: 'liveblocks',
        simulated: false,
      };
    } catch (error) {
      throw new DomainError(
        'LIVEBLOCKS_ROOM_CREATE_FAILED',
        this.formatLiveblocksError(
          error,
          'No se pudo crear la room Liveblocks.',
        ),
        503,
      );
    }
  }

  async ensureRoom(input: {
    roomId: string;
    ownerId: string;
    mapId: string;
    workspaceId: string;
  }) {
    return this.createPrivateRoom(input);
  }

  async deleteRoom(roomId: string) {
    if (!this.config.liveblocksSecretKey) {
      return { deleted: true, simulated: true };
    }

    try {
      await this.getLiveblocks().deleteRoom(roomId);
      return { deleted: true, simulated: false };
    } catch (error) {
      if (error instanceof LiveblocksError && error.status === 404) {
        return { deleted: true, simulated: false };
      }

      throw error;
    }
  }

  async issueToken(input: {
    roomId: string;
    userId: string;
    permission: CollaborationPermission;
    userInfo?: { name?: string; email?: string };
  }) {
    if (!this.config.liveblocksSecretKey) {
      return {
        token: `dev-liveblocks-token:${input.roomId}:${input.userId}:${input.permission}`,
        roomId: input.roomId,
        simulated: true,
      };
    }

    const session = this.getLiveblocks().prepareSession(input.userId, {
      userInfo: {
        name: input.userInfo?.name ?? input.userId,
        email: input.userInfo?.email,
      },
    });
    const permissions =
      input.permission === 'viewer' ? session.READ_ACCESS : session.FULL_ACCESS;
    const authResponse = await session
      .allow(input.roomId, permissions)
      .authorize();

    if (authResponse.status !== 200) {
      throw new DomainError(
        'LIVEBLOCKS_TOKEN_FAILED',
        authResponse.error?.message ?? authResponse.body,
        authResponse.status >= 400 && authResponse.status < 600
          ? authResponse.status
          : 503,
      );
    }

    return {
      token: this.extractToken(authResponse.body),
      roomId: input.roomId,
      simulated: false,
    };
  }

  async replaceStorage(roomId: string, canvasState: Record<string, unknown>) {
    if (!this.config.liveblocksSecretKey) {
      return { restored: true, simulated: true };
    }
    try {
      await this.getLiveblocks().deleteStorageDocument(roomId);
      await this.getLiveblocks().initializeStorageDocument(roomId, {
        liveblocksType: 'LiveObject',
        data: canvasState,
      } as PlainLsonObject);
      return { restored: true, simulated: false };
    } catch (error) {
      throw new DomainError(
        'LIVEBLOCKS_STORAGE_RESTORE_FAILED',
        this.formatLiveblocksError(error, 'No se pudo restaurar el canvas.'),
        503,
      );
    }
  }

  async activeUsers(roomId: string) {
    if (!this.config.liveblocksSecretKey) return [];
    const result = await this.getLiveblocks().getActiveUsers(roomId);
    return result.data;
  }

  private getLiveblocks() {
    if (!this.liveblocks) {
      const secret = this.config.liveblocksSecretKey;

      if (!secret) {
        throw new DomainError(
          'LIVEBLOCKS_TOKEN_FAILED',
          'LIVEBLOCKS_SECRET_KEY no esta configurado.',
          503,
        );
      }

      this.liveblocks = new Liveblocks({ secret });
    }

    return this.liveblocks;
  }

  private extractToken(body: string) {
    try {
      const parsed = JSON.parse(body) as { token?: string };

      if (typeof parsed.token === 'string') {
        return parsed.token;
      }
    } catch {
      return body;
    }

    return body;
  }

  private formatLiveblocksError(error: unknown, fallback: string) {
    if (error instanceof LiveblocksError) {
      return `${fallback} Liveblocks HTTP ${error.status}.`;
    }

    return error instanceof Error ? error.message : fallback;
  }
}
