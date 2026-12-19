import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { ZodPipe } from '../common/zod.pipe';
import { AuthService } from './auth.service';

const login = z.object({ identifier: z.string().min(1).max(254), password: z.string().min(1).max(256) });
const refresh = z.object({ refreshToken: z.string().min(20).max(200) });
const forgot = z.object({ identifier: z.string().min(1).max(254) });
const reset = z.object({ token: z.string().min(20).max(200), newPassword: z.string().min(10).max(256) });

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('login') @HttpCode(200)
  login(@Body(new ZodPipe(login)) b: z.infer<typeof login>, @Req() req: any) {
    return this.auth.login(b.identifier, b.password, req.ip);
  }

  @Public() @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Post('refresh') @HttpCode(200)
  refresh(@Body(new ZodPipe(refresh)) b: z.infer<typeof refresh>) { return this.auth.refresh(b.refreshToken); }

  @Public() @Post('logout') @HttpCode(204)
  async logout(@Body(new ZodPipe(refresh)) b: z.infer<typeof refresh>) { await this.auth.logout(b.refreshToken); }

  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('forgot-password') @HttpCode(202)
  async forgot(@Body(new ZodPipe(forgot)) b: z.infer<typeof forgot>) {
    await this.auth.forgotPassword(b.identifier);
    return { message: 'If the account exists, recovery instructions have been sent.' };
  }

  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('reset-password') @HttpCode(204)
  async reset(@Body(new ZodPipe(reset)) b: z.infer<typeof reset>) { await this.auth.resetPassword(b.token, b.newPassword); }

  @Get('me')
  me(@CurrentUser() u: AuthUser) { return this.auth.me(u.id); }
}
