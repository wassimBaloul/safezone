# SafeZone

Industrial safety, incident reporting and emergency broadcast platform (Expo/React Native + NestJS + PostgreSQL).

> **Status: backend complete for core flows; mobile app has auth, worker flows, offline reporting and the emergency alert; admin management screens still to come.** See `docs/STATUS.md` for exactly what works and what does not, and `docs/DEPLOYMENT.md` to deploy.

## Layout
```
apps/mobile        Expo app (see apps/mobile/README.md)
services/api       NestJS API, Prisma schema, SQL migrations, tests
packages/shared    shared types (not started yet)
docs/              architecture, API, notifications, design reference
```

## Run the API locally
```bash
cp .env.example .env            # then edit the CHANGE_ME values
docker compose up -d db         # PostgreSQL 16 (set POSTGRES_PASSWORD first)
cd services/api
npm install
export DATABASE_URL=...         # same as in .env
npm run prisma:generate
npm run db:migrate              # applies prisma/migrations/*/migration.sql
npm run db:seed                 # demo org; prints a one-time demo password
npm run start:dev               # http://localhost:3000/api/v1/health
```

## Tests
```bash
cd services/api
# needs a PostgreSQL where the user can CREATE DATABASE (tests create their own databases)
TEST_ADMIN_DATABASE_URL=postgresql://user:pass@localhost:5432/postgres npm test
```

## Security notes
No secrets are committed. All credentials come from environment variables (`.env.example` lists them). Demo users get a password generated at seed time (or `SEED_DEMO_PASSWORD`).
