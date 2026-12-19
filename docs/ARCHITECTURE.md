# SafeZone — Architecture

```mermaid
flowchart LR
  subgraph Mobile[Expo / React Native app]
    UI[Expo Router screens] --> Q[Offline queue + drafts]
    UI --> WS[Socket client]
    UI --> PN[Expo Notifications]
  end
  Q -->|REST + Idempotency-Key| API
  WS <-->|authenticated WebSocket| GW
  subgraph API[NestJS service]
    REST[Controllers + Guards] --> SVC[Domain services]
    GW[Realtime gateway] --- SVC
    SVC --> DB[(PostgreSQL)]
    W[Outbox worker] --> DB
  end
  W --> PUSH[Expo Push -> FCM / APNs]
  PN <-- push --- PUSH
  SVC --> S3[(Private object storage)]
```

## Principles
1. **PostgreSQL is the source of truth.** WebSockets and push are delivery mechanisms only. A reopened app re-fetches active emergencies from the API.
2. **Authorization is server-side.** The JWT only carries `sub`. On every request the guard reloads the user (active flag, role, permissions, building assignments) so deactivation and role changes apply immediately.
3. **Tenant isolation.** Every query is scoped by `organization_id` taken from the authenticated user, never from client input. Foreign resources return 404, not 403, to prevent enumeration.
4. **Location integrity at the DB level.** `zones → departments → floors → buildings` carry composite foreign keys, and `incidents` references `zones(id, department_id, floor_id, building_id)`. An incident with a mismatched hierarchy cannot be stored, whatever the service code does. Services additionally validate and return a friendly 400.
5. **Reliable critical broadcast** = transactional outbox (see `NOTIFICATIONS.md`).

## Decisions that go beyond the spec (please review)
- **Scope of CRITICAL recipients.** Emergency broadcast targets every *active* user with an `employee_assignments` row for the building, plus users with `all_buildings = true` (e.g. the Safety Manager in the designs, "All Buildings"). Admin / Safety Manager users additionally get the normal incident notification. Users assigned only to other buildings are never targeted (Test D).
- **Employee-code login** is accepted only when the code is unique across organizations; otherwise login is refused as ambiguous. Email always works.
- **Refresh tokens** are opaque random strings stored hashed (SHA-256) with rotation and family revocation on reuse. `JWT_REFRESH_SECRET` is reserved and currently unused.
- **Incident reference** (`INC-2026-0419`) is derived from `ref_year` + an identity column; it is not stored as text.
- **Migrations** are plain SQL (`prisma/migrations/*/migration.sql`) applied by `scripts/migrate.mjs`, because Prisma's migrate engine binary could not be downloaded in the build sandbox. `schema.prisma` is kept in sync by hand. On a normal machine you can adopt `prisma migrate` if preferred.

## Design coverage
See `DESIGN_MAPPING.md`.
