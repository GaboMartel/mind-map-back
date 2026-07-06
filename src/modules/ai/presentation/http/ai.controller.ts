import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../../common/auth/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { SupabaseJwtGuard } from '../../../../common/auth/supabase-jwt.guard';
import { AiService } from '../../application/services/ai.service';
import {
  AskQuestionDto,
  SuggestionDecisionDto,
  SuggestNodesDto,
  SummarizeMapDto,
} from '../../../../common/dto/api-inputs.dto';

@Controller('maps/:mapId/ai')
@UseGuards(SupabaseJwtGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('suggestions')
  suggestions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: SuggestNodesDto,
  ) {
    return this.ai.suggestNodes(user.id, mapId, body);
  }

  @Post('questions')
  questions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: AskQuestionDto,
  ) {
    return this.ai.askQuestion(user.id, mapId, body);
  }

  @Post('suggestions/:suggestionId/decision')
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Param('suggestionId') id: string,
    @Body() body: SuggestionDecisionDto,
  ) {
    return this.ai.decideSuggestion(user.id, mapId, id, body.decision);
  }

  @Post('summary')
  summary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Body() body: SummarizeMapDto,
  ) {
    return this.ai.summarizeMap(user.id, mapId, body);
  }

  @Get('conversations')
  conversations(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
  ) {
    return this.ai.listConversations(user.id, mapId);
  }

  @Get('conversations/:conversationId')
  conversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('mapId') mapId: string,
    @Param('conversationId') id: string,
  ) {
    return this.ai.getConversation(user.id, mapId, id);
  }
}
