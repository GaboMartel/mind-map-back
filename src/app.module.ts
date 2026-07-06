import './config/load-env';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { AppConfigModule } from './config/app-config.module';
import { AiModule } from './modules/ai/ai.module';
import { AuditModule } from './modules/audit/audit.module';
import { CollaborationModule } from './modules/collaboration/collaboration.module';
import { CoursesModule } from './modules/courses/courses.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';
import { MapsModule } from './modules/maps/maps.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { SnapshotsModule } from './modules/snapshots/snapshots.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { AccessControlModule } from './common/access/access-control.module';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    AccessControlModule,
    AuditModule,
    HealthModule,
    IdentityModule,
    WorkspacesModule,
    CoursesModule,
    CollaborationModule,
    MapsModule,
    SessionsModule,
    SnapshotsModule,
    AiModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
