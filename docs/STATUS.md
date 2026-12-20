# Status

## Working and tested (52 tests: 47 e2e on real PostgreSQL/sockets + 5 provider unit tests)
- Full DB schema (26 tables) with composite FKs for location integrity, partial indexes, CHECKs.
- Auth: login (email or employee code), lockout, refresh rotation + reuse detection, logout, password reset flow, argon2id.
- Global guards: throttling → JWT (+DB reload) → permission check; all routes private unless `@Public()`.
- RBAC permission matrix seeded; employee list / activate / deactivate with org isolation and session revocation.
- Locations API: scoped tree, QR resolve/rotate, manager CRUD with safe-delete rules, IDOR-safe.
- Incidents API: create with idempotency + server-side location validation, severity suggestion/override, role/building/org read scoping, acknowledge / assign / notes / status with enforced transitions and history.
- Recipient planning (tests A–D): LOW→admins, HIGH→admins+safety managers, CRITICAL→emergency event + snapshot of all active users of the building, persisted notifications and delivery rows (`PENDING` per device, explicit `NO_DEVICE`), outbox row — all in one transaction.
- Resolving an incident leaves the emergency untouched (tested).
- **Outbox worker** (in-process, `FOR UPDATE SKIP LOCKED` + lease, tested for no double-send): moves emergencies CREATED → DISPATCHING → ACTIVE, sends pushes, records every attempt, retries with exponential backoff (max 8), revokes dead device tokens, upgrades SENT → DELIVERED from provider receipts.
- Emergency API: active/recovery, acknowledge (idempotent), update instructions, all-clear, manager tracking view. Cross-building and cross-organization access returns 404.
- Expo push provider over plain HTTPS: emergency channel `emergency`, high priority, `time-sensitive` on iOS. Request/response handling is unit-tested with a mocked `fetch`.
- **WebSockets**: authenticated, server-derived rooms, signals-only payloads, socket closed on token expiry / deactivation. Tested with real socket clients incl. wrong-building, wrong-organization and no-private-data checks.
- **Attachments**: content-sniffed photo/video upload, private storage (local disk for dev, S3-compatible for production), authorized streaming download, orphan cleanup.
- Seed: demo org "Plant North" (3 buildings, 6 floors, 8 departments, 13 zones with QR tokens, 9 users, 4 response teams).

## Not implemented yet
 analytics, **the entire mobile app**, offline queue, (Dockerfile / render.yaml / CI template are written but not executed here — see DEPLOYMENT.md).

## Known limitations
- **Run ONE API instance** until a Redis adapter is added: Socket.IO rooms are per-process. (The outbox worker is already multi-instance safe.)
- The S3 storage driver (Supabase Storage) is implemented but untested against a real bucket; tests use local disk.
- Uploads are buffered in memory (≤40 MB each); fine at this scale, revisit for heavy video use.
- **The real Expo / FCM / APNs path has never been exercised.** It needs a real device + EAS build; the sandbox cannot reach Expo. Only the request shape is unit-tested.
- Instruction updates do not reset acknowledgments (acknowledgment is per emergency, not per version).
- Users assigned to a building *after* an emergency started are not added to that emergency's recipient snapshot.
- Password-reset email/SMS: no provider.
- Push, vibration, iOS Critical Alerts: cannot be verified without physical devices.
- `prisma migrate` unusable in the build sandbox, so SQL migrations are hand-written.
