# Status

## Working and tested (29 e2e tests, real PostgreSQL)
- Full DB schema (26 tables) with composite FKs for location integrity, partial indexes, CHECKs.
- Auth: login (email or employee code), lockout, refresh rotation + reuse detection, logout, password reset flow, argon2id.
- Global guards: throttling → JWT (+DB reload) → permission check; all routes private unless `@Public()`.
- RBAC permission matrix seeded; employee list / activate / deactivate with org isolation and session revocation.
- Locations API: scoped tree, QR resolve/rotate, manager CRUD with safe-delete rules, IDOR-safe.
- Incidents API: create with idempotency + server-side location validation, severity suggestion/override, role/building/org read scoping, acknowledge / assign / notes / status with enforced transitions and history.
- Recipient planning (tests A–D): LOW→admins, HIGH→admins+safety managers, CRITICAL→emergency event + snapshot of all active users of the building, persisted notifications and delivery rows (`PENDING` per device, explicit `NO_DEVICE`), outbox row — all in one transaction.
- Resolving an incident leaves the emergency untouched (tested).
- Seed: demo org "Plant North" (3 buildings, 6 floors, 8 departments, 13 zones with QR tokens, 9 users, 4 response teams).

## Not implemented yet
Attachments/storage, **outbox worker + actual push sending** (emergencies stay in state `CREATED` until it exists), emergency acknowledge / update / all-clear endpoints and `GET /emergencies/active`, WebSockets, analytics, **the entire mobile app**, offline queue, Docker image for the API, CI.

## Known limitations
- Password-reset email/SMS: no provider.
- Push, vibration, iOS Critical Alerts: cannot be verified without physical devices.
- `prisma migrate` unusable in the build sandbox, so SQL migrations are hand-written.
