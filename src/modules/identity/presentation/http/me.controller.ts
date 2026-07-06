import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../../common/auth/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { SupabaseJwtGuard } from '../../../../common/auth/supabase-jwt.guard';
import { IdentityService } from '../../application/services/identity.service';
import { UpdateProfileDto } from '../../../../common/dto/api-inputs.dto';

@Controller('me')
@UseGuards(SupabaseJwtGuard)
export class MeController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.identity.resolveOrCreateProfile(user);
  }

  @Patch()
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateProfileDto,
  ) {
    return this.identity.updateProfile(user, body);
  }
}
