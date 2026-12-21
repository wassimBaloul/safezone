import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';

(async () => {
  const prisma = new PrismaService();
  // An empty value (e.g. `SEED_DEMO_PASSWORD=` copied from .env.example) counts as "not set".
  const generated = !process.env.SEED_DEMO_PASSWORD;
  const password = process.env.SEED_DEMO_PASSWORD || randomBytes(12).toString('base64url');
  const { org, created } = await seedDemo(prisma, password);
  console.log(created ? `Seeded organization "${org.name}".` : `Organization "${org.name}" already exists; nothing changed.`);
  if (created && generated) console.log(`Demo password for ALL demo users (shown once, not stored): ${password}`);
  if (!created) console.log('Passwords were NOT changed. To set a new demo password run: npm run db:demo-password');
  await prisma.$disconnect();
})();
