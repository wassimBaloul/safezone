import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Db = Pick<PrismaService, 'auditLog'> | Prisma.TransactionClient;

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  /** Pass a transaction client to make the audit record atomic with the change. */
  async record(
    e: { organizationId?: string | null; actorId?: string | null; action: string; entityType?: string; entityId?: string; metadata?: Record<string, unknown>; ip?: string },
    db: Db = this.prisma,
  ) {
    await db.auditLog.create({
      data: {
        organizationId: e.organizationId ?? null,
        actorId: e.actorId ?? null,
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        metadata: (e.metadata ?? {}) as Prisma.InputJsonValue,
        ip: e.ip,
      },
    });
  }
}
