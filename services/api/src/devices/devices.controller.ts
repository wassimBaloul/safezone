import { Body, Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

const reg = z.object({ token: z.string().min(10).max(300), platform: z.enum(['ios', 'android']) });
const unreg = z.object({ token: z.string().min(10).max(300) });

@Controller('devices')
export class DevicesController {
  constructor(private prisma: PrismaService) {}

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
}
