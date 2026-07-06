import { Module } from '@nestjs/common';
import { IdentityService } from './application/services/identity.service';
import { MeController } from './presentation/http/me.controller';

@Module({
  controllers: [MeController],
  providers: [IdentityService],
  exports: [IdentityService],
})
export class IdentityModule {}
