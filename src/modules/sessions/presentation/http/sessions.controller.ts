import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../../common/auth/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { SupabaseJwtGuard } from '../../../../common/auth/supabase-jwt.guard';
import { SessionsService } from '../../application/services/sessions.service';
import {
  CreateInviteDto,
  CreateSessionDto,
  EndSessionDto,
  JoinByCodeDto,
} from '../../../../common/dto/api-inputs.dto';

@Controller()
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @UseGuards(SupabaseJwtGuard)
  @Post('maps/:mapId/sessions')
  createSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: CreateSessionDto,
  ) {
    return this.sessions.createSession(user.id, mapId, body);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post('maps/:mapId/invites')
  createInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: CreateInviteDto,
  ) {
    return this.sessions.createInvite(user.id, mapId, body);
  }

  @Post('invites/:token/resolve')
  resolveInvite(@Param('token') token: string) {
    return this.sessions.resolveInvite(token);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post('invites/:token/accept')
  acceptInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('token') token: string,
  ) {
    return this.sessions.acceptInvite(user, token);
  }

  @UseGuards(SupabaseJwtGuard)
  @Get('maps/:mapId/sessions')
  list(@CurrentUser() user: AuthenticatedUser, @Param('mapId') mapId: string) {
    return this.sessions.listSessions(user.id, mapId);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post('sessions/:sessionId/start')
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') id: string,
  ) {
    return this.sessions.startSession(user.id, id);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post('sessions/:sessionId/end')
  end(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') id: string,
    @Body() body: EndSessionDto,
  ) {
    return this.sessions.endSession(user.id, id, body);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post('sessions/join-by-code')
  joinByCode(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: JoinByCodeDto,
  ) {
    return this.sessions.joinByCode(user, body.code);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post('sessions/:sessionId/heartbeat')
  heartbeat(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') id: string,
  ) {
    return this.sessions.heartbeat(user.id, id);
  }

  @UseGuards(SupabaseJwtGuard)
  @Get('sessions/:sessionId/metrics')
  metrics(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') id: string,
  ) {
    return this.sessions.sessionMetrics(user.id, id);
  }

  @UseGuards(SupabaseJwtGuard)
  @Delete('invites/:inviteId')
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('inviteId') id: string,
  ) {
    return this.sessions.revokeInvite(user.id, id);
  }
}
