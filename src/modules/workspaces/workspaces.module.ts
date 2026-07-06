import { Module } from '@nestjs/common';
import { WorkspacesService } from './application/services/workspaces.service';
import { WorkspacesController } from './presentation/http/workspaces.controller';

@Module({
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
