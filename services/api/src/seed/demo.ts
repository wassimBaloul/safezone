import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { RoleKey } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { seedReference } from './reference';

export const qrToken = () => 'szqr_' + randomBytes(18).toString('base64url');

/** Demo organization mirroring the Stitch designs (Plant North). Idempotent per slug. */
export async function seedDemo(prisma: PrismaService, password: string, slug = 'plant-north') {
  await seedReference(prisma);
  const existing = await prisma.organization.findUnique({ where: { slug } });
  if (existing) return { org: existing, created: false };

  const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.key, r.id])) as Record<RoleKey, string>;
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const org = await prisma.organization.create({
    data: { name: 'Plant North', slug, emergencyOfflineProcedure: 'No connection: sound the local alarm, evacuate to Assembly Point North and call the Safety Office on the site radio, channel 1.' },
  });

  const layout = [
    { code: 'A', name: 'Main Assembly', floors: [
      { level: 1, name: 'Ground Level', depts: { Logistics: ['West Intake'] } },
      { level: 2, name: 'Upper Production', depts: { Production: ['West Intake', 'Conveyor Line 3', 'Press Station', 'Gas Manifold'], Packaging: ['Pack Line 1'], 'Maintenance Bay': ['Tool Crib'] } },
      { level: 3, name: 'Mezzanine', depts: { Offices: ['Control Room'] } },
    ] },
    { code: 'B', name: 'Chemical Storage', floors: [
      { level: 1, name: 'Ground Level', depts: { Storage: ['Drum Bay 1', 'Drum Bay 2'] } },
      { level: 2, name: 'Upper Level', depts: { Storage: ['Mixing Room'] } },
    ] },
    { code: 'C', name: 'Warehouse & Dock', floors: [{ level: 1, name: 'Ground Level', depts: { Logistics: ['Loading Dock', 'Bay 4'] } }] },
  ];
  const buildings: Record<string, string> = {};
  const departmentByKey: Record<string, string> = {};
  for (const b of layout) {
    const building = await prisma.building.create({ data: { organizationId: org.id, name: `Building ${b.code} — ${b.name}`, code: b.code } });
    buildings[b.code] = building.id;
    for (const f of b.floors) {
      const floor = await prisma.floor.create({ data: { organizationId: org.id, buildingId: building.id, level: f.level, name: `Floor ${f.level} — ${f.name}` } });
      for (const [dname, zones] of Object.entries(f.depts)) {
        const dept = await prisma.department.create({ data: { organizationId: org.id, buildingId: building.id, floorId: floor.id, name: dname } });
        departmentByKey[`${b.code}${f.level}${dname}`] = dept.id;
        let n = 1;
        for (const zname of zones) {
          const nn = String(n++).padStart(2, '0');
          await prisma.zone.create({
            data: { organizationId: org.id, buildingId: building.id, floorId: floor.id, departmentId: dept.id, name: `Zone ${nn} — ${zname}`, code: `SZ-B${b.code}-F${f.level}-${dname.slice(0, 3).toUpperCase()}-Z${nn}`, qrToken: qrToken() },
          });
        }
      }
    }
  }

  const people: { code: string; name: string; email: string; role: RoleKey; buildings: string[]; all?: boolean; dept?: string }[] = [
    { code: 'EMP-4092', name: 'Marcus Vance', email: 'm.vance@plantnorth.com', role: 'WORKER', buildings: ['A'], dept: 'A2Production' },
    { code: 'EMP-4093', name: 'Lena Fischer', email: 'l.fischer@plantnorth.com', role: 'WORKER', buildings: ['A'], dept: 'A2Production' },
    { code: 'EMP-4094', name: 'Tomas Novak', email: 't.novak@plantnorth.com', role: 'WORKER', buildings: ['A'], dept: 'A2Packaging' },
    { code: 'EMP-3101', name: 'S. Patel', email: 's.patel@plantnorth.com', role: 'WORKER', buildings: ['C'], dept: 'C1Logistics' },
    { code: 'EMP-3102', name: 'Ines Duarte', email: 'i.duarte@plantnorth.com', role: 'WORKER', buildings: ['B'], dept: 'B1Storage' },
    { code: 'EMP-2180', name: 'David Morales', email: 'd.morales@plantnorth.com', role: 'SUPERVISOR', buildings: ['B'], dept: 'B1Storage' },
    { code: 'EMP-2181', name: 'Priya Raman', email: 'p.raman@plantnorth.com', role: 'SUPERVISOR', buildings: ['A'], dept: 'A2Production' },
    { code: 'EMP-1024', name: 'Elena Rostova', email: 'e.rostova@plantnorth.com', role: 'SAFETY_MANAGER', buildings: ['A', 'B', 'C'], all: true },
    { code: 'EMP-1001', name: 'Site Owner', email: 'owner@plantnorth.com', role: 'ADMIN', buildings: ['A', 'B', 'C'], all: true },
  ];
  for (const p of people) {
    await prisma.user.create({
      data: {
        organizationId: org.id, roleId: roles[p.role], employeeCode: p.code, email: p.email, fullName: p.name, passwordHash,
        allBuildings: !!p.all, departmentId: p.dept ? departmentByKey[p.dept] : null,
        assignments: { create: p.buildings.map((c) => ({ buildingId: buildings[c] })) },
      },
    });
  }
  for (const name of ['Maint. Team A', 'Maint. Team B', 'Hazmat Response', 'Electrical Crew']) {
    await prisma.responseTeam.create({ data: { organizationId: org.id, name } });
  }
  return { org, created: true };
}
