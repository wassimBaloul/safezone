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

## Run everything locally (Linux/macOS, Node >= 22)

**1. PostgreSQL** (Docker or Podman; user/password/db below match `services/api/.env.example`):
```bash
docker run -d --name safezone-db -e POSTGRES_USER=safezone -e POSTGRES_PASSWORD=devpass -e POSTGRES_DB=safezone -p 5432:5432 postgres:16
# Fedora with Podman: same command with `podman` instead of `docker`
```

**2. API**
```bash
cd services/api
cp .env.example .env            # then set JWT_ACCESS_SECRET (openssl rand -base64 48) and SEED_DEMO_PASSWORD
npm install
npm run setup                   # prisma generate + migrate + seed demo data
npm run start:dev               # http://localhost:3000/api/v1/health
```
Demo logins (password = your `SEED_DEMO_PASSWORD`): worker `EMP-4092`, supervisor `EMP-2181`, safety manager `EMP-1024`, admin `owner@plantnorth.com`.

**3. Mobile** (a phone on the same Wi-Fi with *Expo Go*, or an Android emulator / iOS simulator; the browser is not supported)
```bash
cd apps/mobile
npm install
echo 'EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:3000' > .env   # emulator: http://10.0.2.2:3000
npx expo start -c               # scan the QR code with Expo Go
```
**Cannot log in / "Invalid credentials"?** The seed runs only once, so changing `SEED_DEMO_PASSWORD` later has no effect by itself. Run `cd services/api && npm run db:demo-password` (sets the password for all demo users and clears lockouts: 5 wrong attempts lock an account for 15 minutes). Employee IDs are case-sensitive (`EMP-4092`).

If the phone cannot reach the API, allow the ports in your firewall (Fedora: `sudo firewall-cmd --add-port=3000/tcp --add-port=8081/tcp`).

## Tests
```bash
cd services/api
# needs a PostgreSQL where the user can CREATE DATABASE (tests create their own databases)
TEST_ADMIN_DATABASE_URL=postgresql://user:pass@localhost:5432/postgres npm test
```

## Security notes
No secrets are committed. All credentials come from environment variables (`.env.example` lists them). Demo users get a password generated at seed time (or `SEED_DEMO_PASSWORD`).
