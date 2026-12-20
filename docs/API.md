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

## Locations
| | | |
|---|---|---|
| ✅ | `GET /locations/tree` | buildings the caller may access, full hierarchy, **no QR tokens** |
| ✅ | `POST /locations/resolve-qr` | `{token}` or `safezone://zone/<token>` → hierarchy. 404 unknown/foreign org, 403 other building |
| ✅ | `POST /locations/buildings`, `PATCH/DELETE /locations/buildings/:id` | `location:manage`. Delete blocked (409) with incident history or assigned staff |
| ✅ | `POST /locations/buildings/:id/floors`, `PATCH/DELETE /locations/floors/:id` | |
| ✅ | `POST /locations/floors/:id/departments`, `PATCH/DELETE /locations/departments/:id` | |
| ✅ | `POST /locations/departments/:id/zones`, `PATCH/DELETE /locations/zones/:id` | |
| ✅ | `GET /locations/zones/:id/qr`, `POST /locations/zones/:id/qr/rotate` | payload to render as QR; rotate kills printed codes |

## Incidents
| | | |
|---|---|---|
| ✅ | `GET /incidents/severity-suggestion?category=` | suggestion only |
| ✅ | `POST /incidents` | header `Idempotency-Key` required. 201 created / 200 replay. Description optional only for CRITICAL |
| ✅ | `GET /incidents/mine`, `GET /incidents`, `GET /incidents/:id` | filters: severity, status, buildingId, search, page, pageSize. Scoped by role/building/org; out-of-scope = 404 |
| ✅ | `POST /incidents/:id/acknowledge` · `/status` · `/assign` · `/notes` | transition table enforced, history recorded, resolve does not touch the emergency |
| 🔜 | `POST /incidents/:id/attachments`, `GET /attachments/:id` | needs object storage |

## Emergencies
| | | |
|---|---|---|
| ✅ | `GET /emergencies/active` | **recovery endpoint**: open emergencies the user was targeted by (or supervises). Includes `acknowledgedByMe` |
| ✅ | `GET /emergencies/recent-resolved` | last 24 h, so the "all clear" screen survives an app restart |
| ✅ | `GET /emergencies/:id` | managers (`emergency:view` + building access) also get `tracking`: targeted / acknowledged / delivery breakdown / per-person list |
| ✅ | `POST /emergencies/:id/ack` | idempotent; original acknowledgment time is kept |
| ✅ | `POST /emergencies/:id/instructions` | `emergency:update`; bumps `version`, state `UPDATED`, notifies all recipients |
| ✅ | `POST /emergencies/:id/all-clear` | `emergency:all_clear`; the only way to reach `RESOLVED`; 409 if already cleared |

## Notifications & devices
| | | |
|---|---|---|
| ✅ | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` | own only |
| ✅ | `POST /devices`, `DELETE /devices` | register / revoke push token (a token belongs to one user) |

## Realtime (🔜)
Socket.IO namespace `/realtime`, JWT in handshake auth, server-side room joins (`org:`, `building:`, `user:`) derived from the DB, never from client-supplied ids.

## Analytics (🔜)
`GET /analytics/summary?period=`.
