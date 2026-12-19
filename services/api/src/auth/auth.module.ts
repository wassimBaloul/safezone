import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { env } from '../config/env';
import { JwtAuthGuard } from '../common/guards';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { Mailer } from './mailer';

@Module({
  imports: [JwtModule.registerAsync({ useFactory: () => ({ secret: env().JWT_ACCESS_SECRET }) })],
  controllers: [AuthController],
  providers: [AuthService, Mailer, JwtAuthGuard],
  exports: [JwtModule, JwtAuthGuard],
})
export class AuthModule {}
