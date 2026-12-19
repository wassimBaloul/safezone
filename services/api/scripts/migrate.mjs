// Minimal forward-only SQL migration runner (Prisma's migrate engine needs a binary
// download that is not available in every environment). Applies prisma/migrations/*/migration.sql in order.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'prisma', 'migrations');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(`CREATE TABLE IF NOT EXISTS _sql_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
const done = new Set((await client.query('SELECT name FROM _sql_migrations')).rows.map((r) => r.name));
for (const name of readdirSync(dir).filter((d) => /^\d+_/.test(d)).sort()) {
  if (done.has(name)) continue;
  console.log('applying', name);
  await client.query('BEGIN');
  try {
    await client.query(readFileSync(join(dir, name, 'migration.sql'), 'utf8'));
    await client.query('INSERT INTO _sql_migrations(name) VALUES ($1)', [name]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; }
}
await client.end();
console.log('migrations up to date');
