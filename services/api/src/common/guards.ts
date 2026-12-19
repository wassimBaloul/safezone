import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './auth-user';
import { IS_PUBLIC, PERMISSIONS } from './decorators';

/**
 * Verifies the access JWT, then RE-LOADS the user from the database so that
 * role changes, deactivation and building reassignment take effect immediately.
 * Nothing in the token other than `sub` is trusted.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private jwt: JwtService, private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers['authorization'];
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException();
    req.user = await this.authenticate(header.slice(7));
    return true;
  }

  async authenticate(token: string): Promise<AuthUser> {
    let sub: string;
    try {
      ({ sub } = await this.jwt.verifyAsync<{ sub: string }>(token, { algorithms: ['HS256'] }));
    } catch {
      throw new UnauthorizedException();
    }
    const u = await this.prisma.user.findUnique({
      where: { id: sub },
      include: { role: { include: { permissions: { include: { permission: true } } } }, assignments: true },
    });
    if (!u || !u.isActive) throw new UnauthorizedException();
    return {
      id: u.id,
      organizationId: u.organizationId,
      role: u.role.key,
      permissions: new Set(u.role.permissions.map((p) => p.permission.key)),
      buildingIds: u.assignments.map((a) => a.buildingId),
      allBuildings: u.allBuildings,
    };
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS, [ctx.getHandler(), ctx.getClass()]);
    if (!required?.length) return true;
    const user: AuthUser | undefined = ctx.switchToHttp().getRequest().user;
    if (!user || !required.every((p) => user.permissions.has(p))) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
