# Ahununu Logistics — Mobile App Architecture

This document defines the architecture, package choices, project structure, navigation/RBAC flows, visual design system, and backend API integration for the **Ahununu Logistics Meeting Management Portal** mobile application built with **React Native + Expo SDK 58**.

---

## 1. System Context & Goals

The mobile client mirrors the web portal (`../frontend`) and integrates directly with the Express + Prisma REST backend (`../backend`), supporting the full corporate governance lifecycle:

**Meeting -> Agenda -> Discussion -> Minutes -> Decision -> Action Item -> Responsible Person -> Deadline -> Follow-up -> Digital Signatures -> Formal Approval**

### Core Architectural Principles
1. **Zero Backend Mutation Required:** Consumes the existing `/api/*` REST contract, JWT Bearer tokens (`8h` lifetime), and 73-permission RBAC catalog 1:1.
2. **Expo Managed Workflow (`src/app/`):** Uses Expo Router file-based routing, Continuous Native Generation (`app.config.ts` / `app.json`), and SDK 58–aligned native modules.
3. **Hardware-Backed Security:** JWT tokens and biometric opt-in flags are stored exclusively in `expo-secure-store` (Keychain / Android Keystore) — never in unencrypted `AsyncStorage`.
4. **Offline-Resilient Caching:** `@tanstack/react-query` manages server state, pull-to-refresh, optimistic RSVP/status mutations, and `AppState` foreground refetching, paired with `@react-native-community/netinfo` connectivity awareness.

---

## 2. Technology Stack & Package Decisions

| Concern | Package(s) | Architectural Rationale |
|---|---|---|
| **Runtime & Routing** | `expo` (`~58.0.26`), `expo-router`, `react-native-safe-area-context`, `react-native-screens` | File-based navigation inside `src/app/` with deep links (`ahununu://meetings/[id]?tab=minutes`, `ahununu://reset-password?token=...`). |
| **Server & Client State** | `@tanstack/react-query`, `zustand` | Separates server cache/invalidation (`meetings`, `dashboard`, `actionItems`, `notifications`) from lightweight UI/session state. |
| **Forms & Validation** | `react-hook-form`, `@hookform/resolvers`, `zod` | Mirrors backend `zod` validation rules (`core.controller.ts`, `auth.controller.ts`, `users.controller.ts`, `roles.controller.ts`). |
| **Security & Auth** | `expo-secure-store`, `expo-local-authentication`, `expo-auth-session`, `expo-crypto`, `expo-web-browser` | Keychain/Keystore JWT persistence, FaceID/Fingerprint unlock gate, and Google OIDC ID-token authentication compatible with `POST /api/auth/google`. |
| **Brand Typography & Icons** | `lucide-react-native`, `@expo-google-fonts/roboto`, `@expo-google-fonts/ibm-plex-mono`, `expo-font` | Matches the web portal's `Roboto` UI typography, `IBM Plex Mono` manifest tracking codes (`MTG-*`, `ACT-*`, `DEC-*`), and Lucide icon set. |
| **Analytics & Charts** | `react-native-gifted-charts`, `react-native-svg`, `expo-linear-gradient` | Renders the 4 dashboard visualizations (Monthly Meetings Bar+Line, Action Item Status Donut, Department Performance Horizontal Bars, Meeting Completion Ring). |
| **Digital Signatures & Rich Text** | `react-native-svg`, `react-native-gesture-handler`, `react-native-view-shot`, `react-native-webview` | Native 60fps SVG ink pad + typed signature preview captured as PNG `data:image/png;base64,...` for `/participant-sign` and `/approve`; clean HTML minutes viewer & WebView WYSIWYG editor matching `RichTextEditor`. |
| **Documents, Exports & Local Alerts** | `expo-document-picker`, `expo-image-picker`, `expo-file-system`, `expo-sharing`, `expo-print`, `xlsx`, `expo-notifications` | Multipart file upload (50MB max, allowed extensions checked client-side), authenticated download/preview, native PDF (`expo-print`) and `.xlsx` export sharing, and local notifications during active 30s polling. |

---

## 3. Layered Architecture

```
+-------------------------------------------------------------------+
|  Presentation Layer (src/app/ routes & src/components/)           |
|  - PermissionGate, Bottom Tabs, Modals, Signature Pad, Charts     |
+-------------------------------------------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  State & Orchestration Layer (src/context/ & src/hooks/queries/)  |
|  - AuthContext (JWT, /auth/me, hasPermission, Biometric lock)     |
|  - NotificationContext (30s foreground polling, badge counts)     |
|  - TanStack Query hooks (cache keys, optimistic mutations)        |
+-------------------------------------------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  Domain & API Layer (src/api/, src/types/, src/utils/)            |
|  - api/client.ts (fetch wrapper, Bearer token, FormData, 401)     |
|  - Typed domain APIs (auth, dashboard, meetings, actionItems...)  |
|  - Ownership/Lock guards (isLockedMeeting, canEditMeeting)        |
+-------------------------------------------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  Platform Bridge Layer (src/lib/)                                 |
|  - SecureStore, LocalAuthentication, Google AuthSession,          |
|    DocumentPicker, FileSystem, Print/Share, Notifications         |
+-------------------------------------------------------------------+
```

---

## 4. Full Project Structure

```text
mobile/
├── ARCHITECTURE.md
├── README.md
├── .env.example
├── .gitignore
├── app.json
├── jest.config.js
├── package.json
├── tsconfig.json
├── assets/
│   ├── logo.png
│   ├── icon.png
│   └── splash-icon.png
└── src/
    ├── app/                              # Expo Router screens ONLY
    │   ├── _layout.tsx                   # Root providers, font loader, splash screen
    │   ├── index.tsx                     # Entry auth & DashboardGate redirector
    │   ├── (auth)/
    │   │   ├── _layout.tsx               # Unauthenticated stack
    │   │   ├── login.tsx                 # Sign In / Sign Up / Google / Forgot Password / Pending Modal
    │   │   ├── reset-password.tsx        # Deep-link & manual token reset
    │   │   └── biometric-lock.tsx        # Optional biometric cold-start gate
    │   └── (app)/
    │       ├── _layout.tsx               # Protected wrapper + AppState polling + Offline banner
    │       ├── (tabs)/
    │       │   ├── _layout.tsx           # Permission-gated 5-tab bar
    │       │   ├── index.tsx             # Executive Dashboard
    │       │   ├── meetings.tsx          # Meetings Directory
    │       │   ├── action-items.tsx      # Action & Accountability Hub
    │       │   ├── calendar.tsx          # Month Calendar & Day Agenda
    │       │   └── more.tsx              # Role-filtered Module Directory & Sign Out
    │       ├── meetings/
    │       │   ├── [id].tsx              # 7-Tab Meeting Detail + Workflow + Signatures
    │       │   └── create.tsx            # Create / Edit Meeting form screen
    │       ├── action-items/
    │       │   └── [id].tsx              # Action Item Detail & Progress Slider
    │       ├── agenda.tsx                # Upcoming Agenda Overview
    │       ├── minutes.tsx               # Recent Minutes Overview & Export
    │       ├── decisions.tsx             # Decisions Registry
    │       ├── documents.tsx             # Documents Archive & Preview
    │       ├── notifications.tsx         # Notifications Inbox
    │       ├── reports.tsx               # Reports & Department Performance Export
    │       ├── profile.tsx               # Profile Details, Avatar Color, Security & Permissions
    │       ├── settings.tsx              # Email Delivery Diagnostics & App Config
    │       └── admin/
    │           ├── departments.tsx       # Departments CRUD & Head Assignment
    │           ├── users.tsx             # Users Directory & Status Control
    │           ├── user-approvals.tsx    # Pending Registrations & Admin Audit Trail
    │           └── roles.tsx             # Dynamic Roles & Permission Matrix
    ├── __tests__/                        # Jest & React Native Testing Library unit/component suites
    ├── api/                              # Typed HTTP client & module endpoints
    ├── components/                       # Reusable UI, Auth, Dashboard, Meeting widgets
    ├── context/                          # AuthContext & NotificationContext
    ├── lib/                              # Expo native service bridges
    ├── theme/                            # Brand colors, typography, spacing tokens
    ├── types/                            # Shared TypeScript models & PERMISSIONS catalog
    └── utils/                            # RBAC ownership guards, formatters, PDF/XLSX export
```

---

## 5. Authentication, RBAC & Navigation Flow

### Authentication & Registration Lifecycle
1. On launch, `AuthContext` reads `ahununu_token` from `expo-secure-store`.
2. If biometric lock is enabled by the user, `(auth)/biometric-lock` challenges via `expo-local-authentication` before hydrating `GET /api/auth/me`.
3. **Sign In:** `POST /api/auth/login` accepts work email or username + password. Suspended/Deactivated (`403`) and Pending (`403 ACCOUNT_PENDING_APPROVAL`) states surface exact administrative guidance.
4. **Sign Up:** `POST /api/auth/register` creates a `PENDING` user with `UNASSIGNED` role and notifies approvers; mobile shows the **Account Awaiting Administrative Approval** dialog.
5. **Google Auth:** `GET /api/auth/google/config` checks server Google readiness. `POST /api/auth/google` sends an ID token with `mode: "signin" | "signup"`. If a user doesn't exist during sign-in (`404 suggestSignUp`), the UI prompts switching to Sign Up.
6. **Session Expiration (`401`):** Since JWT expiry is `8h` with no refresh endpoint, any `401` clears SecureStore and routes cleanly to `(auth)/login`.

### RBAC Permission Gating (`hasPermission`)
Mirrors `frontend/src/context/AuthContext.tsx` and `backend/src/middleware/auth.ts`:
- `ADMIN_OVERRIDE` grants universal access (and unlocks locked meetings).
- Base permission checks (e.g., `meetings:view`) match if any scoped tier (`:all`, `:dept`, `:own`) is present in `user.role.permissions`.
- `DashboardGate` routes users lacking `dashboard:view` directly to their highest-priority permitted screen (`Meetings` -> `Action Items` -> `Agenda` -> `Profile`).

---

## 6. Design System Tokens

Aligned 1:1 with `frontend/tailwind.config.js` and `frontend/src/index.css`:
- **Brand Primary:** `#0B7A6B` (`brandDark`: `#085E52`, `brandLight`: `#0D9A87`)
- **Accent:** `#AED580` (`accentDark`: `#7DAA50`, `accentLight`: `#C5E8A0`)
- **Neutrals:** Canvas `#F6F7F9`, Surface `#FFFFFF`, Subtle `#EEF1F4`, Border `#E4E7EC`, Ink `#16202A`, Muted `#5B6B7A`
- **Semantic:** Success `#1F9D63`, Warning `#D97706`, Danger `#D64545`
- **Visual Identity:** Left-aligned editorial hierarchy, `1px` structural borders, `Roboto` UI typography, and `IBM Plex Mono` manifest tracking chips (`MTG-2026-0148`).

---

## 7. Backend API Integration Matrix

| Module | Endpoints Integrated |
|---|---|
| **Auth** | `GET /auth/google/config`, `GET /auth/departments`, `POST /auth/google`, `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/profile`, `PUT /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| **Dashboard** | `GET /dashboard/stats` |
| **Meetings Core** | `GET /meetings`, `POST /meetings`, `GET /meetings/:id`, `PUT /meetings/:id`, `DELETE /meetings/:id`, `POST /meetings/:id/complete` |
| **Participants & Attendance** | `POST /meetings/:id/participants`, `DELETE /meetings/:id/participants/:participantId`, `PATCH /meetings/:id/invitation`, `PATCH /meetings/:id/participants/:participantId/invitation`, `PATCH /meetings/:id/participants/:participantId/attendance`, `POST /meetings/:id/attendance/finalize`, `POST /meetings/:id/attendance/reopen` |
| **Workflow & Signatures** | `POST /meetings/:id/request-signatures`, `POST /meetings/:id/participant-sign`, `GET /meetings/:id/signatures`, `POST /meetings/:id/approve`, `POST /meetings/:id/unlock` |
| **Agenda, Minutes, Decisions** | `GET /meetings/agenda-overview/upcoming`, `POST /meetings/:id/agenda`, `PUT/DELETE /meetings/agenda/:agendaId`, `GET /meetings/minutes-overview/recent`, `PUT /meetings/:id/minutes/summary`, `PUT/DELETE /meetings/:id/minutes/attendee/:userId`, `GET /meetings/decisions-overview/all`, `POST /meetings/:id/decisions`, `PUT/DELETE /meetings/decisions/:decisionId` |
| **Documents** | `GET /meetings/documents-overview/all`, `POST /meetings/:id/documents` (multipart `file`), `GET /meetings/:id/documents/:documentId/view`, `GET /meetings/:id/documents/:documentId/download`, `DELETE /meetings/:id/documents/:documentId` |
| **Action Items** | `GET /action-items`, `POST /action-items`, `POST /action-items/batch`, `GET /action-items/:id`, `PUT /action-items/:id`, `DELETE /action-items/:id` |
| **Users, Roles, Depts** | `GET/POST/PUT/DELETE /users`, `PATCH /users/:id/status`, `GET /users/approvals(/count)`, `POST /users/:id/approve`, `POST /users/:id/reject`, `GET /roles/permissions`, `GET/POST/PUT/DELETE /roles`, `GET/POST/PUT/DELETE /departments`, `PATCH /departments/:id/toggle-active` |
| **Notifications & Email** | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`, `DELETE /notifications`, `DELETE /notifications/:id`, `GET /notifications/admin-notifications`, `DELETE /notifications/admin-notifications(/clear-processed\|:id)`, `GET /notifications/email-status`, `POST /notifications/test-email` |
