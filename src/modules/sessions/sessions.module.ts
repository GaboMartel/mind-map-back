import { Module } from '@nestjs/common';
import { SessionsService } from './application/services/sessions.service';
import { SessionsController } from './presentation/http/sessions.controller';

@Module({
  controllers: [SessionsController],
  providers: [SessionsService],
  exports: [SessionsService],
})
export class SessionsModule {}
