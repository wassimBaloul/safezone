# Push notifications: what is built, and what only you can set up

## Built and unit-tested (no device needed)
- API: stores device tokens (validated Expo tokens), sends through a transactional outbox with retry/backoff, records every attempt, upgrades `SENT` to `DELIVERED` from provider receipts, revokes dead tokens.
- App: asks for permission, creates the Android **`emergency`** channel (max importance, repeating vibration pattern, lock-screen visible, Do-Not-Disturb bypass *requested*), registers the Expo push token, opens the right screen when a notification is tapped (also from a cold start, or after signing in), unregisters the phone on sign-out.
- Profile screen shows the real push status and has a **Send test notification** button that goes through the whole real pipeline.

## NOT verified by me: needs a physical phone and your accounts
Nothing below could be run in my environment. Treat real delivery, vibration and sound as **untested** until you have done the checklist at the end.

### 1. Expo project (free)
```bash
npm i -g eas-cli && eas login
cd apps/mobile
eas init          # writes extra.eas.projectId into app.json: commit it. Without it the app reports "not linked to an Expo project"
```
Change `ios.bundleIdentifier` and `android.package` in `app.json` (now `com.example.safezone`) to an identifier you own, **before** the first build.

### 2. Android (FCM)
1. Firebase console -> create a project -> add an Android app with your package name -> download `google-services.json` into `apps/mobile/` and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`.
2. Firebase -> Project settings -> Service accounts -> *Generate new private key* (FCM V1). Run `eas credentials`, choose Android, and upload that key to Expo. Keep the key out of git.
3. `eas build --profile development --platform android`, install the APK on the phone, then `npx expo start --dev-client`.

### 3. iOS (APNs)
Requires a paid Apple Developer Program membership. `eas build --profile development --platform ios` offers to create and store the APNs key for you; register test phones with `eas device:create`. The **Time Sensitive** capability is already requested in `app.json`. It lets an alert break through most Focus modes **but not the silent switch**.

### 4. Server
Optional but recommended: create an Expo access token and set `EXPO_ACCESS_TOKEN` on the API. The API must be reachable from the phone: a deployed HTTPS URL, or an HTTPS tunnel to your PC. Plain `http://<LAN-IP>` can be blocked by the phone OS in some builds; if the app says it cannot reach the server only in a dev build, use a tunnel.
Set `EXPO_PUBLIC_API_URL` in `eas.json` profiles (placeholders there now).

### 5. iOS Critical Alerts (the only way to ring through silent mode)
An ordinary app cannot do this. Apple must approve an entitlement request for a life-safety use. Until then the app uses *time-sensitive* notifications. After approval you would: add `com.apple.developer.usernotifications.critical-alerts` to `ios.entitlements`, pass `allowCriticalAlerts: true` when requesting permission, and make the API send `interruptionLevel: "critical"`. **None of that is done**, deliberately, because it fails or is ignored without the entitlement.

### Android limits to know
- Channel settings belong to the user after first creation. If someone mutes "Emergency alerts" in system settings, alerts are quiet. The app cannot override that. Check it during training.
- "Bypass Do Not Disturb" only works if the user also grants *Do Not Disturb access* to SafeZone.
- Battery savers on some phones kill background delivery.

## Verification checklist (please run and tell me the results)
1. Profile -> Push Notifications shows **Enabled on this device** (otherwise the screen tells you why).
2. **Send test notification**: arrives within seconds, app open and app closed.
3. Report a CRITICAL incident as worker A; with worker B's phone **locked and the app swiped away**, the alert arrives, vibrates, and tapping it opens the full-screen alert.
4. Android: Settings -> Apps -> SafeZone -> Notifications -> "Emergency alerts" shows importance *Urgent*.
5. Turn on airplane mode for B, send the alert, turn it off: the alert still arrives (retries) and `GET /emergencies/active` shows it when the app opens.
6. On the manager's console: B shows *Sent/Confirmed delivered* and later *acknowledged* after tapping Acknowledge.
7. Sign out on B's phone, report another critical incident: B's phone must **not** receive it.
