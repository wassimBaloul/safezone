# Notification & emergency architecture

## Routing rules
| Severity | Recipients | Emergency event |
|---|---|---|
| LOW | Administrators | no |
| HIGH | Administrators + Safety Managers | no |
| CRITICAL | All active users assigned to the incident's building (+ all-building users) as an **emergency**; admins/safety managers also get the incident notification | yes, created immediately, **no approval step** |

## Critical flow (single DB transaction, then async delivery)
1. `POST /incidents` validates user, location, input and idempotency key.
2. In ONE transaction: insert incident + history row + `emergency_events` (state `CREATED`) + `emergency_recipients` snapshot + one `notifications` row per recipient + `notification_deliveries` (PUSH, `PENDING`, one per active device token, or `NO_DEVICE`) + `outbox_events` row + audit log.
3. Commit. Only now does the API answer `201`. If anything fails, nothing exists and the client keeps the report queued.
4. The **outbox worker** claims pending events (`FOR UPDATE SKIP LOCKED`), moves the emergency to `DISPATCHING`, sends pushes in batches, records provider tickets, and sets `ACTIVE`. Failed sends are retried with exponential backoff (`next_attempt_at`); the worker is safe to run in several instances.
5. WebSocket events (`emergency.created`, `.updated`, `.ack`, `.resolved`) are published to rooms `org:{id}` / `building:{id}` after commit. Clients that missed them recover via `GET /emergencies/active`.

## What "delivered" means
- `SENT` = provider accepted the push. `DELIVERED` = provider receipt confirmed. **Neither means the human saw it.**
- **Acknowledgment is tracked separately** (`emergency_acknowledgments`, unique per user + event, with timestamp). The admin console shows *targeted / delivered / acknowledged* as three different numbers, and the UI never says "everyone was alerted" from a 2xx response.
- Users with no device token, revoked permission, or offline devices stay visible as not-delivered / not-acknowledged so a supervisor can follow up out-of-band.

## Emergency lifecycle
`CREATED → DISPATCHING → ACTIVE → ACKNOWLEDGED_BY_USERS → UPDATED → RESOLVED`
- Resolving the *incident* never touches the emergency. Only `POST /emergencies/:id/all-clear` (permission `emergency:all_clear`) sets `RESOLVED`, writes an all-clear notification to every recipient, and audits it.
- Updated instructions bump `version` and fan out `EMERGENCY_UPDATE` notifications.

## Platform behavior (to verify on real devices — not testable in CI)
- **Android:** dedicated high-importance channel `emergency` with a vibration pattern and alarm-style sound; channel settings can be changed by the user in system settings.
- **iOS:** use `interruptionLevel: 'timeSensitive'` (needs the Time Sensitive Notifications capability). An ordinary app **cannot** bypass silent mode / Focus. **Critical Alerts** require a special entitlement requested from Apple (`com.apple.developer.usernotifications.critical-alerts`) with a justification for a life-safety use case; approval is at Apple's discretion and is not assumed here.
- Push delivery cannot be guaranteed offline or with notifications disabled, hence the persistent state, retry and acknowledgment design above.

## Offline reporting
Reports are stored locally with a client-generated `Idempotency-Key` and sent when connectivity returns; the server's unique `(reporter_id, idempotency_key)` makes retries safe. A report is shown as "submitted" only after the server confirms persistence. If a CRITICAL report cannot be sent, the app shows the organization's configured `emergency_offline_procedure`.
