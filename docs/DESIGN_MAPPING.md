# Stitch design → implementation mapping

Source files: `docs/design-reference/<screen>/code.html` + `safezone_design_system.md`.
Tokens (colors, Manrope/Inter/Source Code Pro scale, 10/12/16 radii, 4–24 spacing) are lifted verbatim from the Tailwind config embedded in every screen and will live in `apps/mobile/src/theme`.

| Design | Planned route |
|---|---|
| auth_splash, auth_login, auth_password_recovery | `(auth)/splash`, `login`, `recover` |
| w01 worker_home | `(worker)/home` |
| w02–w05 | `(worker)/report/{category,severity,location,details}` |
| w06 report_submitted | `(worker)/report/submitted` |
| w07 my_reports | `(worker)/reports` |
| w08 notifications | `(worker)/alerts` |
| w09 emergency_alert | `emergency/[id]` (full screen, modal) |
| w10 worker_profile | `(worker)/profile` |
| a01 dashboard / a02 incidents / a03 details | `(admin)/dashboard`, `incidents`, `incidents/[id]` |
| a04 buildings / a05 employees | `(admin)/buildings`, `employees` |
| a06 emergency_broadcast / a07 analytics / a08 settings | `(admin)/emergency/[id]`, `analytics`, `settings` |

## Screens required by the spec that have NO Stitch design (to be built in the same visual language)
QR scanner · alert-acknowledged and "emergency resolved" states · worker incident detail · incident filters sheet · assign-team sheet · investigation-notes/corrective-action form · floor / department / zone management · QR code generation/preview · emergency acknowledgment list · offline/sync indicators · empty / error / loading states · employee create/edit.

## Notes
- The login design has a "Role Profile" selector. Role must come from the server, so it will be shown as a UI hint only and the real role is always the one returned by `/auth/me`.
- The worker-home "Emergency demo" row is a preview of the alert screen; it will be kept behind a development flag, not shown in production builds.
- The design has a *Language* switcher (English/Español/Français); i18n is a later item.

## Implementation status per screen
See `docs/STATUS.md` (mobile section). Built: splash, login, recovery, w01-w10, a01 (dashboard) and a02 (incident list, read-only). Pending: a03 details actions, a04 buildings, a05 employees, a06 emergency broadcast management, a07 analytics, a08 settings extras.
