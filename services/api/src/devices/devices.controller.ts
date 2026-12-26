import { Body, Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/** Same shape the push provider accepts; rejecting junk at registration keeps dead tokens out of emergency fan-out. */
const EXPO_TOKEN = /^(Exponent|Expo)PushToken\[[^\]\s]+\]$/;
const token = z.string().max(300).regex(EXPO_TOKEN, 'Not a valid Expo push token');
const reg = z.object({ token, platform: z.enum(['ios', 'android']) });
const unreg = z.object({ token });

@Controller('devices')
export class DevicesController {
  constructor(private prisma: PrismaService, private notifications: NotificationsService, private audit: AuditService) {}

  /** A device token belongs to exactly one user; re-registering on a shared device moves it to the current user. */
  @Post() @HttpCode(204)
  async register(@CurrentUser() u: AuthUser, @Body(new ZodPipe(reg)) b: z.infer<typeof reg>) {
    await this.prisma.deviceToken.upsert({
      where: { token: b.token },
      create: { token: b.token, platform: b.platform, userId: u.id },
      update: { userId: u.id, platform: b.platform, revokedAt: null, lastSeenAt: new Date() },
    });
  }

  @Delete() @HttpCode(204)
  async unregister(@CurrentUser() u: AuthUser, @Body(new ZodPipe(unreg)) b: z.infer<typeof unreg>) {
    await this.prisma.deviceToken.updateMany({ where: { token: b.token, userId: u.id, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  /**
   * Sends a real notification to the CALLER's own registered devices through the normal pipeline
   * (notification row -> delivery rows -> outbox -> worker -> push provider). Lets a user verify push end to end.
   */
  @Post('test') @HttpCode(202) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async test(@CurrentUser() u: AuthUser) {
    const devices = await this.prisma.deviceToken.count({ where: { userId: u.id, revokedAt: null } });
    if (devices === 0) return { queued: false, devices: 0, message: 'No push device is registered for your account.' };
    await this.prisma.$transaction(async (tx) => {
      await this.notifications.createFor(tx, {
        organizationId: u.organizationId, userIds: [u.id], type: 'ADMIN_MESSAGE', title: 'SafeZone test notification',
        body: 'If you can read this, push notifications work on this device.', data: { test: true },
      });
      await tx.outboxEvent.create({ data: { organizationId: u.organizationId, type: 'notifications.dispatch', payload: { incidentId: null, emergencyEventId: null } } });
      await this.audit.record({ organizationId: u.organizationId, actorId: u.id, action: 'device.test_notification' }, tx);
    });
    return { queued: true, devices, message: 'Test notification queued.' };
  }
}
