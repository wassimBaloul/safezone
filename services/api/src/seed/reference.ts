import { RoleKey } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Db = Pick<PrismaService, 'role' | 'permission' | 'rolePermission'>;

export const PERMISSIONS: Record<string, string> = {
  'incident:create': 'Report an incident',
  'incident:read:own': 'Read incidents reported by self',
  'incident:read:building': 'Read incidents in assigned buildings',
  'incident:read:all': 'Read all incidents in the organization',
  'incident:acknowledge': 'Acknowledge incidents',
  'incident:assign': 'Assign response teams',
  'incident:update_status': 'Change incident status',
  'incident:note': 'Add investigation notes / corrective actions',
  'incident:resolve': 'Resolve or reject incidents',
  'emergency:acknowledge': 'Acknowledge an emergency alert',
  'emergency:view': 'View emergencies and acknowledgment status',
  'emergency:update': 'Update emergency instructions',
  'emergency:all_clear': 'Issue all-clear',
  'location:manage': 'Manage buildings, floors, departments, zones, QR codes',
  'user:manage': 'Manage employees and assignments',
  'analytics:view': 'View analytics and reports',
};

export const ROLE_PERMISSIONS: Record<RoleKey, string[]> = {
  WORKER: ['incident:create', 'incident:read:own', 'emergency:acknowledge'],
  SUPERVISOR: ['incident:create', 'incident:read:own', 'incident:read:building', 'incident:acknowledge', 'incident:note', 'emergency:acknowledge', 'emergency:view'],
  SAFETY_MANAGER: [
    'incident:create', 'incident:read:own', 'incident:read:all', 'incident:acknowledge', 'incident:assign', 'incident:update_status',
    'incident:note', 'incident:resolve', 'emergency:acknowledge', 'emergency:view', 'emergency:update', 'emergency:all_clear',
    'analytics:view', 'location:manage',
  ],
  ADMIN: Object.keys(PERMISSIONS),
};

const ROLE_NAMES: Record<RoleKey, string> = { WORKER: 'Worker', SUPERVISOR: 'Supervisor', SAFETY_MANAGER: 'Safety Manager', ADMIN: 'Administrator / Owner' };

/** Idempotent: safe to run on every deploy. */
export async function seedReference(db: Db) {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }
  for (const key of Object.keys(ROLE_PERMISSIONS) as RoleKey[]) {
    const role = await db.role.upsert({ where: { key }, update: { name: ROLE_NAMES[key] }, create: { key, name: ROLE_NAMES[key] } });
    const perms = await db.permission.findMany({ where: { key: { in: ROLE_PERMISSIONS[key] } } });
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({ data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })) });
  }
}
