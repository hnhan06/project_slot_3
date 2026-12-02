# RoomBook MVP — Design Specification

**Date:** 2026-12-02
**Status:** Ready for customer approval

## 1. Intent & Why

RoomBook is a group-study room booking web app for students. Today it is a frontend-only React + Vite + GSAP starter (`src/App.tsx`, `src/data.ts`) with hardcoded rooms, hardcoded sample bookings for `02/12/2026`, and no authentication, backend API, or database.

The goal of this MVP is to turn RoomBook into a working end-to-end application (`UI -> API -> Database`) that preserves the existing Stitch + GSAP UI design while delivering real booking, conflict prevention, ownership-protected cancellation, automated acceptance verification, and deployment readiness.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Auth:** Real server-verified registration (`Sign Up`) and login with Email/Username + Password (hashed in DB, JWT/Session), plus seeded demo student accounts for quick testing.
- **View Schedule (Xem lịch):** Real rooms and bookings loaded from API/DB, filterable by room and date (`Asia/Ho_Chi_Minh`), rendered in the existing hourly grid (`07:00–21:00`). Persistence across page reloads.
- **Create Booking (Đặt phòng):** Book a room by selecting room, date, integer start/end hours (1h step, 1–4h duration), and purpose. Reject invalid inputs and past date/time (`400 Bad Request`).
- **Conflict Prevention (Chống trùng):** Enforce half-open interval `[start, end)` overlap checks inside a DB transaction so concurrent requests cannot double-book. Adjacent bookings (`09:00–11:00` and `11:00–12:00`) are allowed. Conflicts return `409 Conflict` without mutating DB state.
- **My Bookings (Lịch của tôi):** View bookings created by the currently logged-in user (showing `active` and `cancelled` status) integrated cleanly into the existing Schedule view.
- **Cancel & Ownership (Hủy & Quyền sở hữu):** Soft-cancel (`status = 'cancelled'`) frees the room slot for rebooking. Only the booking owner can cancel; unauthorized cancel attempts return `403 Forbidden` without mutating DB state.
- **Acceptance & Deploy (Nghiệm thu & Deploy):** Automated tests covering all core flows and error codes (`201`, `400`, `403`, `409`, concurrent requests), plus production build and deployment configuration (Node.js + PostgreSQL).

### Non-Goals (Out of Scope for MVP)
- Payment or billing integration
- Recurring/repeating bookings
- Email or SMS notifications
- Multi-level approval workflows
- Admin CRUD UI for managing rooms/users

### Anti-Goals
- **Breaking the existing UI aesthetic:** Replacing or redesigning the current Stitch + GSAP overview/schedule/learning layout is unacceptable.
- **Fake client-side persistence:** Storing bookings in `localStorage` or in-memory React state without real server/DB enforcement of `409` and `403` does not meet MVP requirements.

## 3. Constraints

- **UI Preservation:** Keep the existing 3-view structure (`overview`, `schedule`, `learning`) and visual design in `src/App.tsx` and `src/App.css`. New UI elements (login button/modal, date picker, booking modal, "Lịch của tôi" section/tab) must match existing CSS tokens and components.
- **Timezone:** All date/time validation and display use `Asia/Ho_Chi_Minh` (`UTC+7`).
- **Data Integrity:** Rejected operations (`400`, `401`, `403`, `409`) must leave database state completely unchanged.

## 4. Approaches Considered

### Approach 1 (Selected): Node.js/TypeScript REST API + PostgreSQL
- **How it works:** Add a Node.js/TypeScript backend in the repository exposing REST endpoints (`/api/auth/*`, `/api/rooms`, `/api/bookings/*`), backed by a single SQL dialect: PostgreSQL (via `DATABASE_URL`, e.g., local/Docker Postgres for dev/test and Neon Postgres for production). Overlap checks run inside a PostgreSQL transaction (`SERIALIZABLE` with retry on `40001` or `SELECT ... FOR UPDATE` / exclusion constraint). Supports unified deployment (Node serving API + built Vite assets) or split deployment (Vercel + Render) with CORS/auth configured.
- **Trade-offs:** Requires a PostgreSQL instance (local or managed like Neon) for dev/deploy, but eliminates dialect drift and ensures durable data across ephemeral free-tier restarts while giving full control over HTTP status codes (`201`, `400`, `401`, `403`, `409`) and automated acceptance testing.
- **Why selected:** Best fit for durable public deployment, strict acceptance testing (including concurrent `409` and ownership `403` tests), and clean `UI -> API -> DB` architecture.

### Approach 2 (Rejected): Frontend React + Supabase (Auth + Postgres + RLS/RPC)
- **Trade-offs:** Fast static frontend deployment on Vercel, but ties logic to external Supabase project configuration, SQL policies/RPCs, and makes standalone offline automated testing harder.

### Approach 3 (Rejected): Frontend React + Firebase (Auth + Firestore)
- **Trade-offs:** Quick Firebase ecosystem setup, but Firestore NoSQL makes interval `[start, end)` overlap queries and standard REST `409`/`403` semantics awkward compared to SQL transactions.

## 5. Decided Design by Module

### 5.1 Auth
- **Sign Up (`POST /api/auth/register`):** Allows new users to register with Email/Username + Password (validate non-empty format and minimum password length, e.g. >= 6 chars; duplicate email/username returns `409 Conflict`).
- **Login (`POST /api/auth/login`):** Login via Email/Username + Password; passwords stored using secure one-way hash (e.g. bcrypt/argon2/scrypt).
- Server issues signed JWT or HTTP-only session cookie; protected endpoints (`POST /api/bookings`, `GET /api/bookings/mine`, `PATCH/POST /api/bookings/:id/cancel`) require valid authentication (`401` if unauthenticated).
- Auth modal on the frontend provides both Login and Sign Up tabs.
- Seed at least 2–3 demo student accounts (e.g., `sv1`, `sv2`) in DB setup so ownership and `403` can be tested immediately.

### 5.2 View Schedule (`Xem lịch`)
- Load rooms (`Phòng A`, `Phòng B`, `Phòng C` seeded into DB) from `GET /api/rooms`.
- Load active bookings for a selected date (default: today in `Asia/Ho_Chi_Minh`) and optional room filter from `GET /api/bookings?date=YYYY-MM-DD&roomId=...`.
- Existing hourly table in `src/App.tsx` expands from `08:00–12:00` to `07:00–21:00` (hourly columns) and renders multi-hour bookings across their `[startHour, endHour)` slots. Past dates are viewable (read-only).

### 5.3 Create Booking (`Đặt phòng`)
- Triggered from the existing toolbar CTA button or clicking an empty slot on the schedule grid.
- Inputs: `roomId`, `date` (`YYYY-MM-DD`), `startHour` (integer `7..20`), `endHour` (integer `8..21`), `title` (purpose, non-empty).
- Validation rules (enforced on server, mirrored on client):
  - `7 <= startHour < endHour <= 21`
  - Duration `endHour - startHour` between `1` and `4` hours
  - Booking start time must not be in the past relative to current time in `Asia/Ho_Chi_Minh`
  - Invalid input returns `400 Bad Request`.

### 5.4 Conflict Prevention (`Chống trùng`)
- Overlap condition for same `roomId` and `date` among `status = 'active'` bookings:
  `existing.startHour < new.endHour AND existing.endHour > new.startHour`
- Adjacent bookings (`existing.endHour === new.startHour` or `new.endHour === existing.startHour`) do NOT overlap and are allowed.
- Executed inside a PostgreSQL transaction (`SERIALIZABLE` with `40001` retry, or `SELECT ... FOR UPDATE` on the room row / Postgres exclusion constraint) so two simultaneous requests for the same overlapping slot result in one `201 Created` and one `409 Conflict`.

### 5.5 My Bookings (`Lịch của tôi`)
- Integrated inside the Schedule view (e.g., a "Lịch của tôi" tab/panel) when logged in.
- Lists bookings owned by the authenticated user (`GET /api/bookings/mine`), displaying room, date, time range, purpose, and status (`active` / `cancelled`).

### 5.6 Cancel & Ownership (`Hủy & Quyền sở hữu`)
- Cancel action updates `status` from `'active'` to `'cancelled'` (`cancelledAt` timestamp optional).
- Cancelled bookings no longer block the room/time slot (`GET /api/bookings` and overlap check ignore `cancelled` rows), allowing that slot to be booked again.
- Server checks `booking.userId === currentUser.id`:
  - If not owner -> `403 Forbidden` (no DB change).
  - If already cancelled -> `400` or `409` (no DB change).

### 5.7 Acceptance & Deploy
- Automated test suite covering:
  1. Register new account (`201`), duplicate register rejected (`409`), login success (`200`), and unauthorized access (`401`)
  2. Create booking (`201`) + reload/re-fetch persistence
  3. Invalid input / past time (`400`)
  4. Overlap rejection (`409`) + DB unchanged
  5. Adjacent booking allowed (`201`)
  6. Concurrent booking requests: exactly 1 succeeds (`201`), 1 fails (`409`)
  7. Owner cancel (`200`) + slot becomes bookable again (`201`)
  8. Non-owner cancel rejected (`403`) + DB unchanged
- Production build (`npm run build`) and deployment config using PostgreSQL (`DATABASE_URL`) and `PORT` env vars (supporting unified Node service serving API + built Vite assets, or split Vercel + Render/Neon with CORS configured).

## 6. Left to the Builder

- Choice of Node.js HTTP framework (Express or Fastify) and PostgreSQL library/ORM (e.g., `pg`, Drizzle, or Prisma), provided PostgreSQL transaction isolation handles concurrent overlap checks reliably.
- Exact JWT vs HTTP-only cookie implementation details.
- Exact modal/panel component split and CSS class naming inside `src/` as long as existing `src/App.css` visual tokens and layout are preserved.
- Exact test runner choice (e.g., Vitest / Node `test` runner + `supertest`).
