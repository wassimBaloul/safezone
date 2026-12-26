# Status

## Backend: working and tested (60 tests: 55 e2e on real PostgreSQL/sockets + 5 provider unit tests)
*(Correction: an earlier status said 39/52 tests including 5 provider unit tests; those 5 were not being run because of a Jest file pattern. They run and pass now.)*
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


## Mobile app (apps/mobile) — 113 tests, typecheck clean, Android bundle builds with Metro
**Built and working against the real API (tested with mocked network in Jest; NOT yet run on a device or emulator):**
- Splash, Login (validation, server-driven role routing, show/hide password), Password recovery + reset-code screen.
- Role-based shells: Worker tabs (Home, Report, My Reports, Alerts, Profile) and an admin console (Dashboard, Incidents, More) with permission-gated data.
- Worker Home (assigned site, live "Safe/Emergency/Offline" chip, recent reports), My Reports with status filters, Notifications (with local preferences), Profile & logout.
- Report flow, all 4 steps from the designs: category -> severity (recommended pre-selected but changeable) -> location (building/floor/department/zone selects + QR scanner) -> details (description, camera/photo/video, notes) -> submitted.
- Offline: report is saved on the device FIRST, sent with an idempotency key, retried on reconnect/foreground/30 s; never shown as submitted until the server confirms; offline CRITICAL shows "NO ALERT HAS BEEN SENT" + the organization's emergency procedure; site list is cached so a report can be filled in offline; draft survives app restart.
- Emergency alert screen (design w09): real state (New / Ack'd / Updated / All-Clear), acknowledge with honest failure handling, vibration while unacknowledged, all-clear screen, recovery via `GET /emergencies/active`.
- Admin dashboard (real analytics, active emergency with targeted / delivered / acknowledged shown separately), incident list with filters.

**Added in round 2 (also tested with mocks, not on a device):**
- Emergency console (design a06): targeted / confirmed-delivered / sent / unreachable / acknowledged as separate numbers, list of people to contact by radio, push updated instructions, explicit confirmation dialog for the all-clear, view-only mode for supervisors.
- Incident management on the incident screen (design a03): acknowledge, assign team, update status, resolve (extra warning for CRITICAL that the emergency stays active), reject with reason, investigation notes / corrective actions, audit history with names, private photo thumbnails + viewer. Buttons are shown per permission; the server re-checks every call.
- Live updates: one authenticated Socket.IO connection; resyncs from REST on every connect, refreshes the token and reconnects when the server closes the socket, opens the full-screen alert when an emergency is created/updated (never while filing a report). Screens reload on events; 30 s polling stays as a fallback.

**Added in round 3 — push notifications (code complete, delivery NOT verified on a device; see docs/PUSH_SETUP.md):**
- Backend: Expo-token validation, `POST /devices/test` (self-test through the real outbox/worker path). 64 API tests.
- App: Android `emergency` channel, permission + token registration with a status for every failure mode (Expo Go, simulator, denied, no EAS project, error), tap-to-open incl. cold start and tap-before-sign-in, unregister on sign-out, push status + test button on the Profile screen, EAS profiles, `expo-dev-client`, iOS time-sensitive entitlement.
- Needs YOU: Expo/EAS project, Firebase (FCM V1) credentials, Apple Developer account (APNs), a physical phone. iOS Critical Alerts need Apple's approval and are not enabled.

**Not built yet (mobile):** building/floor/department/zone management + QR generation, employee management, analytics & reports screens, video playback, forgot-password email delivery, i18n, app icon/splash assets, EAS config, device-level (Detox) tests.

**Deviations from the Stitch designs (deliberate):**
- Login "Role Profile" selector only changes the button label; the account's real role decides the shell.
- Splash shows real connectivity (ONLINE/OFFLINE) instead of a static "SITE READY"; avatar photos replaced by initials.
- Worker home: the design's "Emergency demo" row and "Safety announcements" list are omitted (no server feature behind them yet).
- Submitted screen: "All 142 personnel are receiving full-screen alerts" is replaced by a count of people *targeted* plus a note that delivery is tracked and not guaranteed.
- The design's alert-state switcher is a read-only indicator of the real state; HTML selects are bottom-sheet pickers.
- Profile: only device-local preferences; Spanish/French are not offered until translations exist.
