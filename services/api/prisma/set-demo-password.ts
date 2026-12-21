import * as argon2 from 'argon2';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Local development helper: sets ONE password for every user of the demo organization and clears lockouts / sessions.
 * Refuses to run in production.
 */
(async () => {
  if (process.env.NODE_ENV === 'production') { console.error('Refusing to run in production.'); process.exit(1); }
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password) { console.error('Set SEED_DEMO_PASSWORD in services/api/.env first.'); process.exit(1); }
  const prisma = new PrismaService();
  const org = await prisma.organization.findUnique({ where: { slug: 'plant-north' } });
  if (!org) { console.error('Demo organization not found. Run: npm run db:seed'); process.exit(1); }
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const users = await prisma.user.updateMany({ where: { organizationId: org.id }, data: { passwordHash, failedLogins: 0, lockedUntil: null, isActive: true } });
  await prisma.refreshToken.updateMany({ where: { user: { organizationId: org.id }, revokedAt: null }, data: { revokedAt: new Date() } });
  console.log(`Password updated for ${users.count} demo users; lockouts cleared; old sessions signed out.`);
  await prisma.$disconnect();
})();
