import { Module } from '@nestjs/common';
import { SnapshotsService } from './application/services/snapshots.service';
import { SnapshotsController } from './presentation/http/snapshots.controller';

@Module({
  controllers: [SnapshotsController],
  providers: [SnapshotsService],
  exports: [SnapshotsService],
})
export class SnapshotsModule {}
