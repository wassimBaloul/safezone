# SafeZone mobile (Expo / React Native)

Expo SDK 58, Expo Router, TypeScript. Design tokens come from `docs/design-reference/safezone_design_system.md`.

## Run
```bash
cd apps/mobile
npm install
# API address (public value, never a secret). Android emulator -> http://10.0.2.2:3000 ; physical phone -> your computer's LAN IP or the deployed URL
echo 'EXPO_PUBLIC_API_URL=http://<host>:3000' > .env
npm start
```
- **Expo Go** is enough to try login, reporting, QR scan and the screens.
- **Push notifications, the Android emergency channel and vibration need a development build on a physical device** (`eas build --profile development`); they do not work in Expo Go. iOS needs an Apple Developer account; Critical Alerts additionally need Apple's entitlement approval (see `docs/NOTIFICATIONS.md`).
- Step-by-step push setup (Expo project, Firebase, Apple, checklist): `docs/PUSH_SETUP.md`.
- Change `ios.bundleIdentifier` / `android.package` in `app.json` (currently `com.example.safezone`) before building.

## Checks
```bash
npm run typecheck && npm test        # 113 tests
npm run bundle:check                 # Metro bundles the Android app to Hermes bytecode
```

## Layout
```
app/          Expo Router routes only: (auth) (worker) (admin) report/ emergency/ incident/
src/api       API client (single-flight token refresh), SecureStore session, types
src/auth      AuthProvider (roles, permissions for UI gating; the server enforces)
src/offline   persisted report queue (idempotent), provider (auto-sync on reconnect/foreground)
src/report    persisted draft, location tree cache, attachments
src/components  design-system components (Button, Input, Card, SeverityBadge, states, ...)
src/theme     design tokens
__tests__/    logic, API client, offline queue, icon-name guard, screen render tests
```
