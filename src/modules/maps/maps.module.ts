import { Module } from '@nestjs/common';
import { MapsService } from './application/services/maps.service';
import { MapsController } from './presentation/http/maps.controller';

@Module({
  controllers: [MapsController],
  providers: [MapsService],
  exports: [MapsService],
})
export class MapsModule {}
