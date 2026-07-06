import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private prismaClient?: PrismaClient;

  get client() {
    if (!this.prismaClient) {
      throw new Error(
        'Prisma client is not available. Run npm install and prisma generate.',
      );
    }

    return this.prismaClient;
  }

  async onModuleInit() {
    try {
      this.prismaClient = new PrismaClient();
      await this.prismaClient.$connect();
    } catch {
      this.logger.warn(
        'Prisma client not installed/generated yet. Database endpoints will be unavailable.',
      );
    }
  }

  async onModuleDestroy() {
    await this.prismaClient?.$disconnect();
  }
}
