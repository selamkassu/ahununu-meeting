# Ahununu Logistics — Mobile App (React Native / Expo)

Mobile client for the **Ahununu Logistics Meeting Management Portal**, integrated with `../backend` and designed for feature parity with `../frontend`.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full technical blueprint, folder structure, RBAC rules, and API contract.

---

## Prerequisites

- **Node.js** 20+ (tested with Node 26 / npm 11)
- Running instance of `../backend` (default local port `4010`)
- **Expo Go** app on Android/iOS, or Android Studio Emulator / Xcode Simulator

---

## 1. Environment Configuration

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Set `EXPO_PUBLIC_API_URL` based on how you run the app:

| Target | `EXPO_PUBLIC_API_URL` |
|---|---|
| **Expo Web (`npm run web`)** | `http://localhost:4010/api` (note: `10.0.2.2` is automatically mapped to `localhost` on Web) |
| **Android Emulator** | `http://10.0.2.2:4010/api` |
| **iOS Simulator** | `http://localhost:4010/api` |
| **Physical Device (same Wi-Fi)** | `http://<YOUR_MACHINE_LAN_IP>:4010/api` |
| **Production / Staging API** | `https://your-backend-domain.com/api` |

> **Important:** Simulators and phones cannot reach `http://localhost:4010` on Android or physical devices — always use `10.0.2.2` (Android Emulator) or your computer's LAN IPv4 address.

---

## 2. Install & Start

```bash
cd mobile
npm install
npx expo start
```

Available scripts:
- `npm start` — Start Metro bundler (`npx expo start`)
- `npm run web` — Launch Expo Web in your browser (`http://localhost:8081`)
- `npm run android` — Launch on Android Emulator / connected device
- `npm run ios` — Launch on iOS Simulator (macOS)
- `npm run typecheck` — Run strict TypeScript checking (`tsc --noEmit`)
- `npm test` — Run Jest unit and component tests

---

## 3. Seeded Demo Accounts

All seeded users from `backend/prisma/seed.ts` share password **`Ahununu@123`**:

| Role | Email |
|---|---|
| System Admin | `dawit.bekele@ahununulogistics.com` |
| Management / Approver | `selamawit.tesfaye@ahununulogistics.com` |
| Department Head | `hana.alemu@ahununulogistics.com` |
| Meeting Secretary | `abenezer.solomon@ahununulogistics.com` |
| Participant | `samuel.wolde@ahununulogistics.com` |

---

## 4. Google OAuth Setup (Optional)

1. In Google Cloud Console, configure your Web / Android / iOS OAuth client IDs.
2. Add `EXPO_PUBLIC_GOOGLE_CLIENT_ID` (and optional `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`) in `mobile/.env`, or rely on `/api/auth/google/config` served by the backend.
3. In local `__DEV__` builds without a configured Google Client ID, the Google button includes an **Instant Developer Testing Mode** modal matching the web portal.

---

## 5. Deep Linking

Custom scheme `ahununu://` is registered in `app.json` for:
- `ahununu://meetings/<meetingId>?tab=minutes`
- `ahununu://action-items/<actionItemId>`
- `ahununu://reset-password?token=<jwt>`

---

## 6. Verification & Production Builds

```bash
npm run typecheck
npx expo-doctor
npm test
```

For standalone Android/iOS binaries, use EAS Build (`npx eas-cli@latest build --platform all`).
