import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { JwtAuthGuard, PermissionsGuard } from './common/guards';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { LocationsModule } from './locations/locations.module';
import { IncidentsModule } from './incidents/incidents.module';
import { NotificationsModule } from './notifications/notifications.module';
import { EmergenciesModule } from './emergencies/emergencies.module';
import { StorageModule } from './storage/storage.module';
import { AttachmentsModule } from './attachments/attachments.module';
import { RealtimeModule } from './realtime/realtime.module';
import { PushModule } from './push/push.module';
import { AnalyticsController } from './analytics/analytics.controller';
import { DevicesController } from './devices/devices.controller';

@Module({
  imports: [ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      // Test-only escape hatch; can never be active in production.
      skipIf: () => process.env.NODE_ENV !== 'production' && process.env.RATE_LIMIT_DISABLED === 'true',
    }), PrismaModule, CommonModule, AuthModule, UsersModule, LocationsModule, NotificationsModule, RealtimeModule, PushModule, StorageModule, IncidentsModule, AttachmentsModule, EmergenciesModule],
  controllers: [HealthController, DevicesController, AnalyticsController],
  providers: [
    // Order matters: throttle -> authenticate -> authorize. Every route is private unless @Public().
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
