import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import { Mailer } from './mailer';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const newOpaque = () => randomBytes(48).toString('base64url');

export interface Tokens { accessToken: string; refreshToken: string; expiresIn: string }

@Injectable()
export class AuthService {
  // Verified against when the account doesn't exist, to flatten timing differences.
  private dummyHash = argon2.hash('safezone-dummy', { type: argon2.argon2id });

  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService, private mailer: Mailer) {}

  async login(identifier: string, password: string, ip?: string): Promise<{ tokens: Tokens; user: unknown }> {
    const id = identifier.trim();
    const candidates = await this.prisma.user.findMany({
      where: id.includes('@') ? { email: id.toLowerCase() } : { employeeCode: id },
      include: { role: { include: { permissions: { include: { permission: true } } } }, assignments: { include: { building: true } }, department: { include: { floor: true, building: true } }, organization: true },
      take: 2,
    });
    // An employee code that exists in several organizations is ambiguous: refuse rather than guess.
    const user = candidates.length === 1 ? candidates[0] : undefined;

    const fail = async (reason: string) => {
      await this.audit.record({ organizationId: user?.organizationId, actorId: user?.id, action: 'auth.login_failed', metadata: { reason }, ip });
      throw new UnauthorizedException('Invalid credentials');
    };

    if (!user) { await argon2.verify(await this.dummyHash, password).catch(() => false); return fail('unknown_user'); }
    if (user.lockedUntil && user.lockedUntil > new Date()) return fail('locked');
    const ok = await argon2.verify(user.passwordHash, password).catch(() => false);
    if (!ok) {
      const failed = user.failedLogins + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
      });
      return fail('bad_password');
    }
    if (!user.isActive) return fail('inactive');

    await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    const tokens = await this.issue(user.id, randomUUID());
    await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'auth.login', ip });
    return { tokens, user: this.publicUser(user) };
  }

  /** Refresh-token rotation with reuse detection: replaying a rotated token revokes the whole family. */
  async refresh(refreshToken: string): Promise<Tokens> {
    const hash = sha256(refreshToken);
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash }, include: { user: true } });
    if (!row) throw new UnauthorizedException();
    if (row.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.record({ organizationId: row.user.organizationId, actorId: row.userId, action: 'auth.refresh_reuse_detected' });
      throw new UnauthorizedException();
    }
    if (row.expiresAt < new Date() || !row.user.isActive) throw new UnauthorizedException();

    // Atomic claim: only one concurrent request can revoke this exact token.
    const claimed = await this.prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (claimed.count !== 1) throw new UnauthorizedException();
    const next = await this.issue(row.userId, row.familyId);
    await this.prisma.refreshToken.update({ where: { id: row.id }, data: { replacedBy: (await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(next.refreshToken) } }))!.id } });
    return next;
  }

  async logout(refreshToken: string) {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: true } });
    if (!row) return;
    await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.record({ organizationId: row.user.organizationId, actorId: row.userId, action: 'auth.logout' });
  }

  /** Always resolves the same way so account existence is not revealed. */
  async forgotPassword(identifier: string) {
    const id = identifier.trim();
    const matches = await this.prisma.user.findMany({ where: id.includes('@') ? { email: id.toLowerCase() } : { employeeCode: id }, take: 2 });
    if (matches.length !== 1 || !matches[0].isActive) return;
    const user = matches[0];
    const token = newOpaque();
    await this.prisma.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000) } });
    await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'auth.password_reset_requested' });
    await this.mailer.sendPasswordReset(user.email, token);
  }

  async resetPassword(token: string, newPassword: string) {
    const row = await this.prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw new BadRequestException('Invalid or expired reset token');
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction([
      this.prisma.passwordReset.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash, failedLogins: 0, lockedUntil: null } }),
      this.prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.record({ organizationId: row.user.organizationId, actorId: row.userId, action: 'auth.password_reset' });
  }

  async me(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { role: { include: { permissions: { include: { permission: true } } } }, assignments: { include: { building: true } }, department: { include: { floor: true, building: true } }, organization: true },
    });
    return this.publicUser(u);
  }

  private async issue(userId: string, familyId: string): Promise<Tokens> {
    const refreshToken = newOpaque();
    await this.prisma.refreshToken.create({
      data: { userId, familyId, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + env().JWT_REFRESH_TTL_DAYS * 86_400_000) },
    });
    const accessToken = await this.jwt.signAsync({ sub: userId }, { expiresIn: env().JWT_ACCESS_TTL as any, algorithm: 'HS256' });
    return { accessToken, refreshToken, expiresIn: env().JWT_ACCESS_TTL };
  }

  private publicUser(u: any) {
    return {
      id: u.id, organizationId: u.organizationId, employeeCode: u.employeeCode, email: u.email, fullName: u.fullName,
      role: u.role.key, allBuildings: u.allBuildings, locale: u.locale,
      // For UI gating only. The server re-checks every permission on every request.
      permissions: u.role.permissions.map((p: any) => p.permission.key).sort(),
      buildingIds: u.assignments.map((a: any) => a.buildingId),
      buildings: u.assignments.map((a: any) => ({ id: a.building.id, name: a.building.name, code: a.building.code })),
      organization: { id: u.organization.id, name: u.organization.name, emergencyOfflineProcedure: u.organization.emergencyOfflineProcedure },
      department: u.department ? { id: u.department.id, name: u.department.name, floorName: u.department.floor.name, buildingName: u.department.building.name } : null,
    };
  }
}
