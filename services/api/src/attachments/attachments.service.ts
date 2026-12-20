import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { AuditService } from '../common/audit.service';
import { AuthUser, canAccessBuilding } from '../common/auth-user';
import { IncidentsService } from '../incidents/incidents.service';
import { PrismaService } from '../prisma/prisma.service';
import { OBJECT_STORAGE, ObjectStorage } from '../storage/object-storage';
import { detectMedia } from './media-type';

const MAX_PER_INCIDENT = 8;

@Injectable()
export class AttachmentsService {
  constructor(private prisma: PrismaService, private incidents: IncidentsService, private audit: AuditService, @Inject(OBJECT_STORAGE) private storage: ObjectStorage) {}

  async upload(user: AuthUser, incidentId: string, file: { buffer: Buffer; originalname?: string } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('A non-empty "file" field is required');
    const inc = await this.prisma.incident.findFirst({ where: { id: incidentId, organizationId: user.organizationId } });
    if (!inc) throw new NotFoundException();
    const isReporter = inc.reporterId === user.id;
    const isManager = user.permissions.has('incident:note') && (user.permissions.has('incident:read:all') || (user.permissions.has('incident:read:building') && canAccessBuilding(user, inc.buildingId)));
    if (!isReporter && !isManager) throw new NotFoundException();
    if (inc.status === 'RESOLVED' || inc.status === 'REJECTED') throw new ConflictException('Attachments cannot be added to a closed incident');

    const media = detectMedia(file.buffer);
    if (!media) throw new BadRequestException('Unsupported file type. Only photos (JPEG, PNG, WebP, HEIC) and videos (MP4, MOV) are accepted.');
    if (file.buffer.length > media.maxBytes) throw new PayloadTooLargeException(`File too large (max ${media.maxBytes / 1024 / 1024} MB for ${media.kind.toLowerCase()}s)`);
    if ((await this.prisma.incidentAttachment.count({ where: { incidentId } })) >= MAX_PER_INCIDENT) throw new ConflictException(`An incident can have at most ${MAX_PER_INCIDENT} attachments`);

    const storageKey = `org/${user.organizationId}/incidents/${incidentId}/${randomUUID()}.${media.ext}`;
    await this.storage.put(storageKey, file.buffer, media.mime);
    try {
      const row = await this.prisma.incidentAttachment.create({
        data: {
          incidentId, uploadedBy: user.id, kind: media.kind, storageKey, mimeType: media.mime, sizeBytes: file.buffer.length,
          sha256: createHash('sha256').update(file.buffer).digest('hex'), originalName: sanitizeName(file.originalname),
        },
        select: { id: true, kind: true, mimeType: true, sizeBytes: true, originalName: true, createdAt: true },
      });
      await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'incident.attachment_added', entityType: 'incident', entityId: incidentId, metadata: { attachmentId: row.id, kind: media.kind } });
      return { ...row, sizeBytes: Number(row.sizeBytes) };
    } catch (e) { await this.storage.delete(storageKey).catch(() => undefined); throw e; } // no orphaned objects
  }

  /** Same visibility rule as reading the incident itself; anything else is a 404. */
  async open(user: AuthUser, attachmentId: string) {
    const a = await this.prisma.incidentAttachment.findUnique({ where: { id: attachmentId }, include: { incident: { select: { id: true, organizationId: true } } } });
    if (!a || a.incident.organizationId !== user.organizationId || !(await this.incidents.canRead(user, a.incidentId))) throw new NotFoundException();
    const stream = await this.storage.get(a.storageKey).catch(() => { throw new NotFoundException(); });
    return { stream, mimeType: a.mimeType, size: Number(a.sizeBytes), name: a.originalName ?? `attachment.${a.mimeType.split('/')[1]}` };
  }
}

function sanitizeName(n?: string): string | null {
  if (!n) return null;
  const base = n.split(/[\\/]/).pop()!.replace(/[^\w.\- ]+/g, '_').slice(0, 100);
  return base || null;
}
