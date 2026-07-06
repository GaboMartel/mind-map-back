import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../../common/auth/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { SupabaseJwtGuard } from '../../../../common/auth/supabase-jwt.guard';
import { SnapshotsService } from '../../application/services/snapshots.service';
import { CreateSnapshotDto } from '../../../../common/dto/api-inputs.dto';

@Controller('maps/:mapId/snapshots')
@UseGuards(SupabaseJwtGuard)
export class SnapshotsController {
  constructor(private readonly snapshots: SnapshotsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Param('mapId') mapId: string) {
    return this.snapshots.list(user.id, mapId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: CreateSnapshotDto,
  ) {
    return this.snapshots.create(user.id, mapId, body);
  }

  @Get(':snapshotId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Param('snapshotId') id: string,
  ) {
    return this.snapshots.get(user.id, mapId, id);
  }

  @Post(':snapshotId/restore')
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Param('snapshotId') id: string,
  ) {
    return this.snapshots.restore(user.id, mapId, id);
  }
}
