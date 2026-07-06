import { Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class IdentityService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveOrCreateProfile(user: AuthenticatedUser) {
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

  async updateProfile(
    user: AuthenticatedUser,
    input: { displayName?: string; avatarUrl?: string; locale?: string },
  ) {
    await this.resolveOrCreateProfile(user);
    return this.prisma.client.profile.update({
      where: { id: user.id },
      data: input,
    });
  }
}
