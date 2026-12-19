# Status

## Working and tested (13 e2e tests, real PostgreSQL)
- Full DB schema (26 tables) with composite FKs for location integrity, partial indexes, CHECKs.
- Auth: login (email or employee code), lockout, refresh rotation + reuse detection, logout, password reset flow, argon2id.
- Global guards: throttling → JWT (+DB reload) → permission check; all routes private unless `@Public()`.
- RBAC permission matrix seeded; employee list / activate / deactivate with org isolation and session revocation.
- Seed: demo org "Plant North" (3 buildings, 6 floors, 8 departments, 13 zones with QR tokens, 9 users, 4 response teams).

## Not implemented yet
Locations API, incidents, severity suggestion, attachments/storage, emergency + outbox worker, push, WebSockets, analytics, **the entire mobile app**, offline queue, Docker image for the API, CI.

## Known limitations
- Password-reset email/SMS: no provider.
- Push, vibration, iOS Critical Alerts: cannot be verified without physical devices.
- `prisma migrate` unusable in the build sandbox, so SQL migrations are hand-written.
