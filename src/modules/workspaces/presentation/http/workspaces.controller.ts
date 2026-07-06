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
import { WorkspacesService } from '../../application/services/workspaces.service';
import {
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  UpdateWorkspaceMemberDto,
  WorkspaceMemberDto,
} from '../../../../common/dto/api-inputs.dto';

@Controller('workspaces')
@UseGuards(SupabaseJwtGuard)
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaces.listForUser(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateWorkspaceDto,
  ) {
    return this.workspaces.createPersonal(user.id, body);
  }

  @Get(':workspaceId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') id: string,
  ) {
    return this.workspaces.get(user.id, id);
  }

  @Patch(':workspaceId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') id: string,
    @Body() body: UpdateWorkspaceDto,
  ) {
    return this.workspaces.update(user.id, id, body);
  }

  @Get(':workspaceId/members')
  members(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') id: string,
  ) {
    return this.workspaces.listMembers(user.id, id);
  }

  @Post(':workspaceId/members')
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') id: string,
    @Body() body: WorkspaceMemberDto,
  ) {
    return this.workspaces.upsertMember(user.id, id, body.userId, body.role);
  }

  @Patch(':workspaceId/members/:userId')
  updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') id: string,
    @Param('userId') target: string,
    @Body() body: UpdateWorkspaceMemberDto,
  ) {
    return this.workspaces.upsertMember(user.id, id, target, body.role);
  }

  @Delete(':workspaceId/members/:userId')
  removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') id: string,
    @Param('userId') target: string,
  ) {
    return this.workspaces.removeMember(user.id, id, target);
  }

  @Delete(':workspaceId')
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.workspaces.deleteWorkspace(user.id, workspaceId);
  }
}
