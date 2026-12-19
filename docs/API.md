# API (prefix `/api/v1`)

Legend: ✅ implemented and tested · 🔜 planned (next phases)

## Auth
| | Method & path | Notes |
|---|---|---|
| ✅ | `POST /auth/login` | `{identifier, password}` → tokens + user. 10/min throttle, lockout after 5 failures (15 min) |
| ✅ | `POST /auth/refresh` | rotation, reuse detection revokes family |
| ✅ | `POST /auth/logout` | revokes token family |
| ✅ | `POST /auth/forgot-password` | always 202; **no email/SMS provider yet** (token logged in dev only) |
| ✅ | `POST /auth/reset-password` | revokes all sessions |
| ✅ | `GET /auth/me` | |

## Employees
| | | |
|---|---|---|
| ✅ | `GET /users` | `user:manage`, org-scoped |
| ✅ | `PATCH /users/:id/active` | deactivate revokes sessions, audited |
| 🔜 | `POST /users`, `PATCH /users/:id`, `PUT /users/:id/assignments` | |

## Locations (🔜)
`GET /locations/tree`, CRUD for `buildings|floors|departments|zones`, `GET /zones/:id/qr`, `POST /locations/resolve-qr` (`{token}` → full hierarchy, org-scoped).

## Incidents (🔜)
`POST /incidents` (Idempotency-Key), `GET /incidents` (filters), `GET /incidents/mine`, `GET /incidents/:id`, `POST /incidents/:id/attachments`, `GET /attachments/:id` (signed, authorized), `POST /incidents/:id/{acknowledge,assign,notes,status}`, `GET /severity/suggest?category=`.

## Emergencies (🔜)
`GET /emergencies/active`, `GET /emergencies/:id` (acknowledgment stats), `POST /emergencies/:id/{ack,instructions,all-clear}`.

## Notifications & devices (🔜)
`GET /notifications`, `POST /notifications/:id/read`, `POST /devices` (register push token), `DELETE /devices/:token`.

## Realtime (🔜)
Socket.IO namespace `/realtime`, JWT in handshake auth, server-side room joins (`org:`, `building:`, `user:`) derived from the DB, never from client-supplied ids.

## Analytics (🔜)
`GET /analytics/summary?period=`.
