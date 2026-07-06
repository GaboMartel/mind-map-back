import { Global, Module } from '@nestjs/common';
import { CollaborationService } from './application/services/collaboration.service';

@Global()
@Module({
  providers: [CollaborationService],
  exports: [CollaborationService],
})
export class CollaborationModule {}
