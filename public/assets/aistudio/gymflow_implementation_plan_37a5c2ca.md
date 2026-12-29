# GymFlow Portal Selection Popup & Role-Locked Login

Add a crisp portal-destination popup to the login experience so users choose **Member**, **Trainer**, or **Admin** before signing in, then strictly verify that choice against their registered account role after authentication. If a registered member tries to enter the Trainer or Admin portal—either through the popup, direct URL navigation, or session replay—access is blocked with a clear error message and a direct action to open their assigned portal.

## User Review & Critical Decisions

> [!IMPORTANT]
> Your Phase 1 answers are confirmed below. Two questions were skipped, so recommended safe defaults are listed for your review before we build.

- **Confirmed — Dual-Gate Portal Selection**: A portal selection popup appears **before login** (to choose Member, Trainer, or Admin) and is **re-verified after sign-in** against the user's registered account role.
- **Confirmed — Block Unauthorized Portal Attempts**: If a registered member selects Trainer or Admin in the popup, sign-in into that portal is **blocked** with a clear access error message explaining which portal their account is registered for (with a button to switch to their authorized portal).
- **Recommended Default — Existing & Google Sign-In Accounts**: Each account is bound to a single registered portal (`member`, `trainer`, or `admin`). Existing password/phone accounts lock to their current portal role. Your owner account (`axmed.aadem123@gmail.com`) defaults to `admin` if not already set, while new Google sign-ins default to `member` unless provisioned otherwise by an administrator.
- **Recommended Default — Server-Side Role Guard (`HTTP 403`)**: Because you skipped the backend enforcement question, this plan includes **mandatory server-side portal verification** on login, session verification, and wrong-portal redirects so a member cannot bypass the UI popup to reach Trainer or Admin data.

## 1. Overview & Core Concept

- **What It Does**: Replaces ambiguous login switching with an intentional, two-step destination check. Users open a clean **Select Portal** popup to pick **Member**, **Trainer**, or **Admin**, authenticate on that portal's sign-in view, and pass a server-backed verification check confirming their credentials belong to the chosen portal.
- **Target Audience / Persona**:
  - **Members** signing in to book classes, view workout plans, manage membership billing, and track health waiver / onboarding status.
  - **Trainers / Coaches** signing in to manage client rosters, class schedules, training programs, attendance check-ins, and session notes.
  - **Gym Administrators** signing in to review membership & waiver queues, manage facilities/equipment, oversee staff, and inspect audit logs.
- **Key Value**: Eliminates accidental logins to the wrong portal while guaranteeing that registered members always enter the Member Portal and can never gain entry into Trainer or Admin workspaces.

## 2. User Experience & Visual Design

### Key User Flows

1. **Before Login (Portal Selection Popup)**
   - Visiting `/` or any portal login screen presents a clean **"Choose portal"** trigger (and, when arriving at `/`, opens the centered **Select Portal** modal immediately after clicking **Sign In** or via the clean portal selector card so no abrupt arrival clutter blocks orientation).
   - The popup displays three equal, single-elevation cards inside one crisp dialog:
     - **Member Portal** — Class bookings, workout logs, membership billing, and waiver status.
     - **Trainer Portal** — Client rosters, class schedules, training plans, and session check-ins.
     - **Admin Portal** — Member onboarding/waiver queue, facility management, and audit logs.
   - Selecting a card updates the active destination route (`/member/login`, `/trainer/login`, or `/admin/login`), highlights the chosen portal name cleanly in the login header, and closes the modal. Users can reopen the popup anytime via a quiet **"Change portal"** link beside the login title.

2. **During & After Sign-In (Role Verification Gate)**
   - **Matching credentials** (e.g., Member account → Member Portal): Server validates credentials and confirms the user's registered portal matches `member`, issuing a session and routing straight into `/member` (or the Member onboarding/waiver screen if their health waiver or membership verification is still pending approval).
   - **Mismatched credentials** (e.g., Member account → Trainer or Admin Portal): Server rejects the portal entry with `HTTP 403` and **does not grant a workspace session**. The login screen displays a calm, high-contrast inline alert:
     - *"Access restricted: This account is registered as a Member and cannot sign in to the Trainer Portal."*
     - Action button: **Continue to Member Portal** (navigates to `/member/login` with email/phone preserved so they don't retype it) or **Choose another account**.
   - **Google Sign-In mismatch**: After the Google popup completes, the server checks the verified account's registered portal before issuing portal access. If it does not match the selected portal, the session is cleared immediately for that portal, the same inline access error appears, and the user sees the option to enter their registered portal instead.
   - **Post-login verification popup (confirmation state)**: On accounts that already have a valid session or arrive from a shared login flow, a brief verification step confirms their resolved portal identity (displaying *"Verified as Member — Member Portal"*) and blocks any manual URL jump to `/trainer/*` or `/admin/*` with a clear access-restricted screen and button back to their own portal.

### Visual Identity & Theme

- **Aesthetic Direction**: Modern athletic clarity — clean, focused, and energetic without visual clutter, matching a split studio/gym login layout.
- **Color Palette & Mood**:
  - Neutral canvas: `bg-slate-50` (60%) with crisp `bg-white` modal and form surfaces (30%).
  - Accent: Deep charcoal-navy `#1B365D` (hover `#142847`) reserved for the primary action button, active portal border/icon highlight, and selected indicator (10%).
  - Semantic error state: Soft crimson tint (`bg-red-50`, `border-red-200`, `text-red-800`) paired with an explicit icon and plain-language explanation—never hue alone.
- **Typography & Hierarchy**: Preserves the app's configured **Bricolage Grotesque** display headings, **Public Sans** body copy, and **IBM Plex Mono** with `tabular-nums` for member IDs, class capacities, and audit codes. Portal cards use unboxed, quiet supporting text (zero pill badges or uppercase micro-labels).
- **Component Styling & Layout**: Single-elevation modal (`border border-slate-200`, `rounded-lg`, soft backdrop scrim `bg-slate-900/45`) with three balanced rows/columns that stack cleanly on mobile. All action buttons stay single-line (`whitespace-nowrap shrink-0`) with generous touch height ($\ge 44\text{px}$).
- **Interactive Feedback & Motion**: Modal entrance and card hover transitions settle within `160ms` using compositor-only `opacity`/`transform`. Disabled loading states prevent double-clicks during credential and Google verification, and ESC key / backdrop click dismiss the pre-login popup cleanly.

## 3. Key Product Decisions & Trade-Offs

- **Locked `portalRole` Column vs. Mutable `activePortal`**
  - *Chosen Approach*: Add a persistent `portal_role` column on the user record representing the account's true registered portal (`member` | `trainer` | `admin`). Treat it as immutable for normal users during login and stop allowing self-service portal switching.
  - *Why*: Right now, `activePortal` can be changed by the browser during login, which would allow a registered member to enter Trainer or Admin simply by clicking another portal. A dedicated `portal_role` column closes that gap permanently.
  - *Alternatives Considered*: Keeping client-side routing checks only. Rejected because client checks can be bypassed via direct URL or API calls.

- **Rejecting Mismatched Logins Without Issuing a Cross-Portal Session**
  - *Chosen Approach*: Send the user's chosen `targetPortal` to the server on email/phone login and Google verification. If `user.portalRole !== targetPortal`, return `HTTP 403` with a structured error (`REGISTERED_PORTAL_MISMATCH` and `registeredPortal`) instead of issuing a session for the wrong portal.
  - *Why*: Matches your requirement to block sign-in and show an access error rather than silently redirecting or logging them into an unauthorized view.
  - *Alternatives Considered*: Auto-redirecting after login. Rejected based on your Phase 1 answer.

- **Unified Portal-Selection Popup Across All Login Entry Points**
  - *Chosen Approach*: Build one shared **Portal Selector Modal** component reused by `/`, `/member/login`, `/trainer/login`, and `/admin/login`, keeping the three portal directories completely independent of each other.
  - *Why*: Preserves the strict zero cross-portal import architecture while guaranteeing identical UX and keyboard/mobile accessibility everywhere.

- **Keeping Member Onboarding & Waiver Rules Intact**
  - *Chosen Approach*: Registration through the Member portal continues to enforce the 3-step Profile, Health/Liability Waiver, and Emergency Contact onboarding flow. Any newly registered member is permanently tagged `portal_role = 'member'` and lands on the Member Portal onboarding gate until approved/completed.
  - *Why*: Zero regression to existing safety, liability, and membership protections.

## 4. Technical Architecture & Data Strategy

### System & Verification Flow Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                           Browser Client                             │
│                                                                      │
│   / (Entry)  ──►  ┌──────────────────────────────┐                   │
│                   │   Portal Selector Popup      │                   │
│                   │  [Member] [Trainer] [Admin]  │                   │
│                   └──────────────┬───────────────┘                   │
│                                  │ navigates to chosen portal login  │
│                                  ▼                                   │
│      /member/login        /trainer/login        /admin/login         │
│       (targetPortal)      (targetPortal)       (targetPortal)        │
│              │                  │                     │              │
│              └──────────────────┼─────────────────────┘              │
│                                 │ credentials / Google ID token      │
└─────────────────────────────────┼────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                   Express Backend (Single API)                       │
│                                                                      │
│   1. Verify password hash OR Firebase Google ID token                │
│   2. Look up authoritative user.portal_role in PostgreSQL            │
│   3. Compare user.portal_role === targetPortal                       │
│      ├─ MISMATCH ─► Return 403 { error, registeredPortal }           │
│      │              (No wrong-portal session granted; logged)        │
│      └─ MATCH    ─► Issue opaque Bearer session & return profile     │
│   4. Route Guard on protected endpoints & client route wrappers      │
│      (Enforce role match; block direct /trainer or /admin access)    │
└─────────────────────────────────┬────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    Cloud SQL (PostgreSQL)                            │
│   users.portal_role ('member' | 'trainer' | 'admin')                 │
│   audit_logs (records login success & blocked mismatch attempts)     │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **User Record Extension**: Add a non-null `portal_role` column (`'member' | 'trainer' | 'admin'`, default `'member'`) to the users table, backfilled from each existing user's current `active_portal` so existing accounts keep working seamlessly (and ensuring members stay `'member'`). Keep `active_portal` synchronized with `portal_role`.
- **Shared Auth State**: Extend the client auth context to expose `portalRole`, `portalMismatchError` (containing the attempted portal, registered portal, and preserved email/phone hint), and `verifyPortalAccess(targetPortal)` so both credential and Google sign-in reuse the exact same verification gate.
- **Audit Log Entries**: Record both successful portal sign-ins and blocked cross-portal attempts (`PORTAL_ACCESS_DENIED`) with who attempted, which portal was requested, and which portal they are registered for.

### Interactive Component & State Mapping

- **Portal Selector Popup** (shared UI):
  - Opens on clicking **"Choose portal"** / **"Change portal"** on any login screen, or from the landing gateway when unauthenticated.
  - Clicking one of the three portal cards highlights it, closes the popup, and routes to that portal's login screen while clearing stale errors.
  - Supports keyboard focus trapping, `Escape` to close, and backdrop dismiss.
- **Portal Login Pages** (Member, Trainer, Admin):
  - Show the selected portal header plus a subtle **"Change portal"** button that reopens the popup.
  - Submitting email/phone + password sends `targetPortal` with the login request. On `403` mismatch, keeps the form in place, displays the inline access-denied alert, and provides a one-click **"Go to [Registered Portal] Sign In"** button that switches route and prefills the identifier.
  - Clicking **Continue with Google** authenticates via Firebase popup, then calls a dedicated server verification endpoint with `targetPortal`. On mismatch, signs out the unapproved portal session cleanly and displays the same inline access-denied alert with a switch action.
- **Protected Workspace Route Guards**:
  - Each portal's workspace wrapper checks that the authenticated user's verified `portalRole` matches that portal.
  - A signed-in Member navigating manually to `/trainer` or `/admin` sees a dedicated **Access Restricted** screen (never the Trainer or Admin layout or data) with a button returning them to `/member`.
- **Backend Endpoint Protections**:
  - Remove unrestricted self-service portal switching so clients can no longer change their own role via profile patch calls.
  - Require `targetPortal` validation inside sign-in and a new server verification route for Google sign-in; enforce matching `portalRole` on protected portal routes with `HTTP 403`.

### Security Safeguards

- **Authoritative Server Verification**: Portal access is always decided on the backend from the stored `portal_role` column—never trusted from client URLs or local state.
- **No Unapproved Session Leakage**: Mismatched login attempts return `HTTP 403` without issuing a session token, and mismatched Google attempts clear client auth state for that portal before rendering any workspace UI.
- **Auditability & Parameterized Queries**: Every cross-portal denial is written to the audit trail using parameterized database queries, while session tokens remain strictly in memory with no browser storage persistence.