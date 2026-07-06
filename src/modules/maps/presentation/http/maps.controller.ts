import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../../common/auth/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { SupabaseJwtGuard } from '../../../../common/auth/supabase-jwt.guard';
import { MapsService } from '../../application/services/maps.service';
import {
  CreateMapDto,
  MapMemberDto,
  UpdateMapDto,
  UpdateMapMemberDto,
} from '../../../../common/dto/api-inputs.dto';

@Controller('maps')
@UseGuards(SupabaseJwtGuard)
export class MapsController {
  constructor(private readonly maps: MapsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.maps.listForUser(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateMapDto) {
    return this.maps.createMap(user.id, body);
  }

  @Patch(':mapId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: UpdateMapDto,
  ) {
    return this.maps.updateMap(user.id, mapId, body);
  }

  @Get(':mapId/members')
  members(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
  ) {
    return this.maps.listMembers(user.id, mapId);
  }

  @Post(':mapId/members')
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: MapMemberDto,
  ) {
    return this.maps.upsertMember(user.id, mapId, body.userId, body.permission);
  }

  @Patch(':mapId/members/:userId')
  updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Param('userId') target: string,
    @Body() body: UpdateMapMemberDto,
  ) {
    return this.maps.upsertMember(user.id, mapId, target, body.permission);
  }

  @Delete(':mapId/members/:userId')
  removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Param('userId') target: string,
  ) {
    return this.maps.removeMember(user.id, mapId, target);
  }

  @Get(':mapId')
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
  ) {
    return this.maps.getMap(user.id, mapId);
  }

  @Delete(':mapId')
  archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
  ) {
    return this.maps.archiveMap(user.id, mapId);
  }

  @Post(':mapId/collaboration-token')
  collaborationToken(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
  ) {
    return this.maps.issueCollaborationToken(user, mapId);
  }
}
