# Deployment (no VM to manage)

You need three managed pieces: **PostgreSQL**, **private file storage**, and **one always-on container** for the API.

## 1. Database — Supabase (or any PostgreSQL 14+)
1. Create a project; copy the **database** connection string (Project → Connect). Prefer the *direct* or *session-pooler* string. Do not use the transaction pooler until you have tested it with this app (not verified).
2. Run migrations once from your machine (the container also applies pending migrations at start):
   `DATABASE_URL='<string>' npm run db:migrate -w @safezone/api`
3. Seed demo data only on a throw-away/demo database: `DATABASE_URL='<string>' npm run db:seed -w @safezone/api` (prints a one-time demo password).
4. **Free Supabase projects are paused after inactivity.** Fine for development; use a paid plan if people rely on the system.

## 2. Attachments — private S3-compatible bucket
Supabase: Storage → create a **private** bucket (e.g. `safezone-private`) → Storage settings → *S3 connection* → copy the endpoint and region, create access keys. Set `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`. (Driver implemented, not yet tested against a real bucket.) Never make the bucket public: all reads go through the API's authorization.

## 3. API container — Render / Railway / Fly.io
`render.yaml` is included (Docker build from the repo root, `services/api/Dockerfile`). Set the secrets in the host's dashboard, never in git:

| Variable | Notes |
|---|---|
| `DATABASE_URL` | from step 1 |
| `JWT_ACCESS_SECRET` | ≥ 32 random chars: `openssl rand -base64 48` |
| `CORS_ORIGINS` | comma list; native apps do not need CORS |
| `STORAGE_DRIVER`, `S3_*` | from step 2 |
| `EXPO_ACCESS_TOKEN` | optional, recommended (Expo "enhanced push security") |
| `OUTBOX_WORKER_ENABLED` | default true |

**Requirements for an emergency system**
- **Always on.** Free web tiers that sleep when idle cannot retry or send alerts while asleep. Use an always-on plan.
- **One instance.** The push worker is multi-instance safe, but Socket.IO rooms live in process memory; scaling beyond 1 instance needs a Redis adapter (not built).
- Health check: `GET /api/v1/health`.

## 4. Mobile push credentials (need your accounts)
- Android: Firebase project → FCM credentials uploaded to Expo (EAS).
- iOS: Apple Developer Program membership → APNs key uploaded to EAS. For Critical Alerts (bypass silent/Focus) Apple must approve an entitlement request; until then the app uses *time-sensitive* notifications.
- Push does not work in Expo Go for remote notifications on current SDKs; use an EAS development build on a physical device.

## 5. Verified vs not verified
Verified here: production build boots against a fresh PostgreSQL, applies migrations, serves health + security headers, enforces auth, accepts socket handshakes. **Not verified here:** the Docker image build (no Docker in the sandbox), Supabase/S3/Render specifics, real push delivery.

## CI
`infrastructure/github-ci.yml` runs typecheck + all tests against a Postgres service. Move it to `.github/workflows/ci.yml` (your token needs the *Workflows* permission to push it, or add it in the GitHub UI).
