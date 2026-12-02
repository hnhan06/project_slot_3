# RoomBook MVP (Supabase Cloud + Vercel) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng cấp RoomBook từ React + Vite starter tĩnh thành ứng dụng MVP chạy thật với Supabase Cloud (Auth, PostgreSQL, RLS, RPC) và host trên Vercel, giữ nguyên thiết kế UI hiện tại.

**Architecture:** Frontend React 19 + TypeScript + Vite hiện tại (`src/App.tsx`, `src/App.css`) giao tiếp trực tiếp với Supabase Cloud qua `@supabase/supabase-js`. Xác thực dùng Supabase Auth; dữ liệu phòng và lịch lưu trên PostgreSQL; chống trùng `[start_hour, end_hour)` đồng thời được bảo vệ ở tầng DB bằng `btree_gist` exclusion constraint + Postgres RPC `create_booking`; quyền hủy của chủ lịch được bảo vệ bởi RLS + RPC `cancel_booking`. Không dùng `localStorage` hay dữ liệu mẫu tĩnh để giả lập persistence.

**Tech Stack:** React 19, TypeScript, Vite 8, GSAP, `@supabase/supabase-js`, Supabase Cloud (PostgreSQL + Auth + RLS + PL/pgSQL RPC), Vitest + `@testing-library/react`, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-02-roombook-mvp-design.md` *(Lưu ý: Spec ban đầu ghi Node.js API + PostgreSQL; kế hoạch này chuyển tầng backend sang **Supabase Cloud** và hosting sang **Vercel** theo chỉ đạo mới của khách hàng).*

---

## Global Constraints

- **UI Preservation:** Giữ nguyên cấu trúc 3 view (`overview`, `schedule`, `learning`), palette, typography và GSAP ScrollTrigger trong `src/App.tsx` và `src/App.css`. Các thành phần mới (Auth modal, bộ chọn ngày, Booking modal, bảng "Lịch của tôi") phải tái sử dụng token CSS hiện có.
- **No Fake Persistence:** Tuyệt đối không dùng `localStorage`, `sessionStorage`, hoặc mảng tĩnh trong `src/data.ts` để thay thế database thật cho danh sách phòng và lịch đặt.
- **Timezone:** Mọi kiểm tra ngày/giờ quá khứ và hiển thị ngày mặc định dùng múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`).
- **Time Rules:** Giờ mở cửa `07:00–21:00`, bước 1 giờ (`start_hour` nguyên `7..20`, `end_hour` nguyên `8..21`), thời lượng `1..4` giờ, khoảng nửa mở `[start_hour, end_hour)` (hai lịch liền kề được phép).
- **Data Integrity:** Mọi thao tác bị từ chối (`400`, `401`, `403`, `409` / lỗi RPC tương ứng) không được làm thay đổi dữ liệu trong PostgreSQL.
- **No Code / No GitHub Issues Yet:** Tài liệu này chỉ là kế hoạch để review; chưa viết code sản phẩm và chưa tạo issue/PR trên GitHub.

## Review Focus

- **Midnight / Timezone boundary (`Asia/Ho_Chi_Minh` vs UTC):** User ở `23:30` ngày `02/12` giờ VN (tức `16:30 UTC`) đặt lịch cho `03/12` hoặc `02/12` — nếu DB so sánh theo `CURRENT_DATE` UTC sẽ sai ngày. RPC phải tính `(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')`.
- **Rebooking after soft-cancel:** Sau khi chủ lịch hủy (`status = 'cancelled'`), exclusion constraint trong Postgres chỉ được áp dụng `WHERE (status = 'active')`, nếu không sẽ chặn đặt lại khung giờ đã hủy.
- **Concurrent double-submit / two users same slot:** Hai request `create_booking` bắn song song cho cùng phòng/ngày/khung giờ giao nhau phải cho kết quả chính xác 1 thành công (`201`/row) và 1 lỗi xung đột (`23P01` / `CONFLICT_BOOKING`).
- **Unauthenticated & Non-owner cancel:** User chưa đăng nhập hoặc user B gọi trực tiếp Supabase client để `UPDATE bookings SET status = 'cancelled'` hoặc gọi RPC `cancel_booking` lên lịch của user A phải bị từ chối và giữ nguyên `status = 'active'`.
- **Supabase `signUp` email confirmation:** Nếu Supabase bật Confirm Email, user mới đăng ký sẽ chưa có `session` để đặt phòng ngay; cần xử lý rõ trạng thái UI hoặc tắt Confirm Email trên Supabase Dashboard cho MVP.

---

## Quyền dịch vụ ngoài & Quyết định còn thiếu

### 1. Quyền dịch vụ ngoài cần có khi thực thi
- **Supabase Cloud:** Quyền truy cập Project Supabase, chạy SQL migration (`btree_gist`, tables, RLS, RPC), quản lý Auth settings (tắt/bật Email Confirmation, seed user `sv1`, `sv2`), lấy `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, và `SUPABASE_SERVICE_ROLE_KEY` (chỉ dùng cho script test/seed ở local/CI, tuyệt đối không đưa vào code frontend).
- **Vercel:** Quyền kết nối Git repo hoặc Vercel CLI, cấu hình Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) và deploy production.

### 2. Những quyết định còn thiếu cần chốt khi review plan
1. **Tắt "Confirm Email" trên Supabase Auth?** *(Đề xuất: Tắt trong giai đoạn MVP để `Sign Up` xong có session đặt phòng ngay, không cần hộp thư thật).*
2. **Email cho tài khoản seed (`sv1`, `sv2`):** Dùng domain nội bộ như `sv1@roombook.local` hay email thật?
3. **Đồng bộ lại Design Spec:** Có cần cập nhật lại mục 4 & 5 trong `docs/superpowers/specs/2026-12-02-roombook-mvp-design.md` từ "Node.js API" sang "Supabase Cloud + Vercel" sau khi duyệt plan không?

---

## Bảng tổng hợp Tasks & Phụ thuộc

| Task | Tên ngắn | AC ID | Phụ thuộc |
|---|---|---|---|
| Task 1 | Schema DB, `btree_gist`, RLS & Seed | AC-02, AC-04, AC-06 | Không (cần Supabase project) |
| Task 2 | RPC `create_booking` & `cancel_booking` + Test DB | AC-03, AC-04, AC-06 | Task 1 |
| Task 3 | Supabase Client, Auth Service & `AuthModal` | AC-01 | Task 1 |
| Task 4 | `bookings` Service & Xem lịch thật (`07:00–21:00`) | AC-02 | Task 1, Task 3 |
| Task 5 | `BookingModal` & Xử lý lỗi Validation / Trùng giờ | AC-03, AC-04 | Task 2, Task 4 |
| Task 6 | `MyBookingsPanel` & Luồng Hủy + Quyền sở hữu | AC-05, AC-06 | Task 2, Task 4 |
| Task 7 | Kiểm thử E2E Nghiệm thu & Deploy Vercel | AC-01..AC-07 | Task 3, 4, 5, 6 |

---

### Task 1: Thiết lập Schema PostgreSQL, Exclusion Constraint (`btree_gist`), RLS và Seed dữ liệu

- **Mục tiêu:** Tạo bảng `rooms` và `bookings` trên Supabase Cloud, bật ràng buộc chống trùng ở tầng DB cho lịch `active`, thiết lập Row-Level Security (RLS) chặn sửa/hủy trái phép, và seed 3 phòng + tài khoản demo.
- **AC ID:** AC-02, AC-04, AC-06
- **Input:** Kết nối Supabase project (SQL Editor hoặc Supabase CLI).
- **Output:** Migration SQL chạy thành công; bảng `rooms` có 3 phòng (`a`, `b`, `c`), bảng `bookings` có `EXCLUDE USING gist` chỉ cho `status = 'active'`, RLS bật trên cả 2 bảng.
- **Files:**
  - Create: `supabase/migrations/001_init_schema.sql`
  - Create: `supabase/seed.sql`
- **Phụ thuộc:** Không (cần quyền Supabase Cloud project).
- **Interfaces:**
  - Produces: Tables `public.rooms(id text PK, name text, capacity int, location text)`, `public.bookings(id uuid PK, room_id text FK, user_id uuid FK, booking_date date, start_hour int, end_hour int, title text, color text, status text, created_at timestamptz, cancelled_at timestamptz)`.
  - Produces: Exclusion constraint `bookings_no_overlap_active` trên `(room_id WITH =, booking_date WITH =, int4range(start_hour, end_hour, '[)') WITH &&) WHERE (status = 'active')`.

- [ ] **Step 1: Viết migration `supabase/migrations/001_init_schema.sql`**
  - Bật `CREATE EXTENSION IF NOT EXISTS btree_gist;`
  - Tạo `rooms` và `bookings` với check constraints: `7 <= start_hour < end_hour <= 21`, `end_hour - start_hour BETWEEN 1 AND 4`, `status IN ('active', 'cancelled')`, `length(trim(title)) > 0`.
  - Tạo `EXCLUDE USING gist` cho `WHERE (status = 'active')`.
  - Bật RLS: `rooms` cho phép `SELECT` công khai (`anon`, `authenticated`); `bookings` cho phép `SELECT` các dòng `status = 'active'` hoặc `auth.uid() = user_id`; **không** cấp quyền `INSERT/UPDATE/DELETE` trực tiếp cho client trên `bookings` (ép đi qua RPC ở Task 2 để đảm bảo validation giờ `Asia/Ho_Chi_Minh` và ownership).
- [ ] **Step 2: Viết `supabase/seed.sql`**
  - Insert 3 phòng `Phòng A` (6 chỗ, Tầng 2), `Phòng B` (10 chỗ, Tầng 2), `Phòng C` (4 chỗ, Tầng 3) dùng `ON CONFLICT (id) DO NOTHING`.
- [ ] **Step 3: Áp dụng migration & seed lên Supabase**
  - Run SQL qua Supabase CLI (`supabase db push`) hoặc SQL Editor.
- [ ] **Step 4: Kiểm tra ràng buộc DB**
  - Truy vấn `SELECT id, name FROM public.rooms;` và kiểm tra `pg_indexes` / `pg_constraint` có `bookings_no_overlap_active`.

- **Cách kiểm tra & Bằng chứng:** Ảnh chụp/log SQL output hiển thị 3 dòng `rooms`, constraint `bookings_no_overlap_active` tồn tại, và RLS enabled (`relrowsecurity = true`).
- **Điều kiện chuyển nghiệm thu:** Bảng `rooms` trả về đủ 3 phòng qua REST API của Supabase với `anon` key, và client không thể `DELETE` hay `UPDATE` trực tiếp bảng `bookings`.

---

### Task 2: Xây dựng Postgres RPC `create_booking` và `cancel_booking` + Test DB

- **Mục tiêu:** Đóng gói nghiệp vụ đặt phòng và hủy phòng vào 2 hàm PL/pgSQL (`SECURITY DEFINER` hoặc `SECURITY INVOKER` kiểm tra `auth.uid()`) để xử lý múi giờ `Asia/Ho_Chi_Minh`, chống trùng đồng thời, và kiểm tra quyền sở hữu.
- **AC ID:** AC-03, AC-04, AC-06
- **Input:** Tham số `(p_room_id, p_booking_date, p_start_hour, p_end_hour, p_title)` cho `create_booking`; `(p_booking_id)` cho `cancel_booking`.
- **Output:** Trả về bản ghi `bookings` vừa tạo/hủy; ném mã lỗi chuẩn hóa (`UNAUTHORIZED`, `INVALID_INPUT`, `PAST_TIME`, `CONFLICT_BOOKING`, `FORBIDDEN`, `NOT_FOUND`, `ALREADY_CANCELLED`).
- **Files:**
  - Create: `supabase/migrations/002_rpc_booking.sql`
  - Test: `tests/db/booking-rpc.test.ts`
- **Phụ thuộc:** Task 1.
- **Interfaces:**
  - Consumes: `public.bookings`, `auth.uid()` từ Task 1.
  - Produces:
    - `public.create_booking(p_room_id text, p_booking_date date, p_start_hour int, p_end_hour int, p_title text) -> public.bookings`
    - `public.cancel_booking(p_booking_id uuid) -> public.bookings`

- [ ] **Step 1: Viết failing integration test `tests/db/booking-rpc.test.ts`**
  - Test `test_create_booking_rejects_past_time_vn`: đặt khung giờ quá khứ theo `Asia/Ho_Chi_Minh` bị từ chối (`PAST_TIME`).
  - Test `test_create_booking_allows_adjacent_slots`: `[9, 11)` và `[11, 12)` cùng phòng/ngày đều thành công.
  - Test `test_create_booking_concurrent_conflict`: dùng `Promise.all` gửi 2 `create_booking` trùng giờ cùng lúc -> đúng 1 thành công, 1 trả lỗi `CONFLICT_BOOKING` (`23P01`), DB chỉ có 1 dòng `active`.
  - Test `test_cancel_booking_owner_vs_non_owner`: `sv1` tạo, `sv2` hủy -> trả lỗi `FORBIDDEN` và `status` vẫn `'active'`; `sv1` hủy -> `status = 'cancelled'`, sau đó `sv2` đặt lại đúng khung giờ đó thành công.
- [ ] **Step 2: Chạy test để xác nhận fail**
  - Run: `npx vitest run tests/db/booking-rpc.test.ts`
  - Expected: FAIL vì chưa có RPC `create_booking` / `cancel_booking`.
- [ ] **Step 3: Viết `supabase/migrations/002_rpc_booking.sql` và chạy lên Supabase**
  - `create_booking`: kiểm tra `auth.uid() IS NOT NULL`; kiểm tra `p_start_hour >= 7`, `p_end_hour <= 21`, `p_end_hour > p_start_hour`, `p_end_hour - p_start_hour <= 4`, `length(trim(p_title)) > 0`; tính `v_now_vn := now() AT TIME ZONE 'Asia/Ho_Chi_Minh'` và chặn nếu `(p_booking_date < v_now_vn::date) OR (p_booking_date = v_now_vn::date AND p_start_hour <= EXTRACT(HOUR FROM v_now_vn))`; `INSERT` vào `bookings` và bắt `unique_violation` / `exclusion_violation` (`23P01`) ném message `CONFLICT_BOOKING`.
  - `cancel_booking`: kiểm tra `auth.uid() IS NOT NULL`; `SELECT * FROM bookings WHERE id = p_booking_id FOR UPDATE`; nếu không thấy -> `NOT_FOUND`; nếu `user_id <> auth.uid()` -> `FORBIDDEN`; nếu `status = 'cancelled'` -> `ALREADY_CANCELLED`; `UPDATE SET status = 'cancelled', cancelled_at = now()`.
- [ ] **Step 4: Chạy lại `tests/db/booking-rpc.test.ts`**
  - Run: `npx vitest run tests/db/booking-rpc.test.ts`
  - Expected: PASS toàn bộ.

- **Cách kiểm tra & Bằng chứng:** Kết quả chạy `npx vitest run tests/db/booking-rpc.test.ts` PASS 100% với log của 4 test case (bao gồm concurrent `Promise.all`).
- **Điều kiện chuyển nghiệm thu:** Mọi lỗi nghiệp vụ (`PAST_TIME`, `CONFLICT_BOOKING`, `FORBIDDEN`) đều giữ nguyên số dòng và trạng thái trong bảng `bookings`.

---

### Task 3: Tích hợp Supabase Client, Auth Service & `AuthModal` (Sign Up / Login)

- **Mục tiêu:** Cài `@supabase/supabase-js`, cấu hình biến môi trường, viết service Auth (đăng ký, đăng nhập, đăng xuất, theo dõi session) và `AuthModal` giữ đúng phong cách CSS của RoomBook.
- **AC ID:** AC-01
- **Input:** Email + Mật khẩu từ người dùng qua `AuthModal`.
- **Output:** Session Supabase hợp lệ lưu bởi SDK, hiển thị trạng thái user đang đăng nhập trên header trong `src/App.tsx`.
- **Files:**
  - Modify: `package.json` (thêm `@supabase/supabase-js`, và devDeps `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`)
  - Create: `.env.example`
  - Create: `src/lib/supabase.ts`
  - Create: `src/types/booking.ts`
  - Create: `src/services/auth.ts`
  - Create: `src/components/AuthModal.tsx`
  - Modify: `src/App.tsx`, `src/App.css`
  - Test: `tests/services/auth.test.ts`
- **Phụ thuộc:** Task 1.
- **Interfaces:**
  - Produces: `supabase` client in `src/lib/supabase.ts`
  - Produces: `AuthUser { id: string; email: string }`, `signUpWithEmail(email: string, password: string): Promise<AuthUser>`, `signInWithEmail(email: string, password: string): Promise<AuthUser>`, `signOut(): Promise<void>`, `getCurrentUser(): Promise<AuthUser | null>` in `src/services/auth.ts`
  - Produces: `<AuthModal isOpen={boolean} onClose={() => void} onSuccess={(user: AuthUser) => void} />`

- [ ] **Step 1: Viết failing test `tests/services/auth.test.ts`**
  - Test `signUpWithEmail` validate mật khẩu `< 6` ký tự trả lỗi tiếng Việt rõ ràng trước khi gọi network.
  - Test `signInWithEmail` map lỗi `Invalid login credentials` sang thông báo thân thiện và trả về `AuthUser`.
- [ ] **Step 2: Chạy test để xác nhận fail**
  - Run: `npx vitest run tests/services/auth.test.ts`
  - Expected: FAIL (`Cannot find module src/services/auth`).
- [ ] **Step 3: Tạo `.env.example`, `src/lib/supabase.ts`, `src/types/booking.ts`, `src/services/auth.ts`, `src/components/AuthModal.tsx` và gắn nút Đăng nhập/Đăng xuất lên header trong `src/App.tsx`**
  - Tái sử dụng class `.rb-btn`, `.rb-btn-navy` trong `src/App.css` cho modal và nút trên header.
- [ ] **Step 4: Chạy test & build kiểm tra**
  - Run: `npx vitest run tests/services/auth.test.ts` && `npm run build`
  - Expected: PASS và build 0 lỗi.

- **Cách kiểm tra & Bằng chứng:** Output `vitest` PASS + `npm run build` thành công; ảnh/log đăng ký & đăng nhập thành công trên UI với session thật từ Supabase.
- **Điều kiện chuyển nghiệm thu:** Reload trang vẫn giữ trạng thái đã đăng nhập từ Supabase session (không dùng mock user).

---

### Task 4: Booking Service & Xem lịch thật (`07:00–21:00`, Bộ chọn ngày, Bỏ mock `src/data.ts`)

- **Mục tiêu:** Thay thế dữ liệu mẫu `bookings` và `rooms` trong `src/data.ts` bằng dữ liệu thật từ Supabase; mở rộng bảng lưới trong `src/App.tsx` thành `07:00–21:00`, thêm bộ chọn ngày mặc định hôm nay (`Asia/Ho_Chi_Minh`) và hiển thị các lịch nhiều giờ liên tiếp.
- **AC ID:** AC-02
- **Input:** `selectedDate` (`YYYY-MM-DD`), `roomFilter` (`all` | `a` | `b` | `c`).
- **Output:** Danh sách `Room[]` và `Booking[]` (`status = 'active'`) render lên `.rb-table` trong `src/App.tsx`.
- **Files:**
  - Create: `src/services/bookings.ts`
  - Modify: `src/App.tsx`, `src/App.css`
  - Modify: `src/data.ts` (chỉ giữ `features` và `prompts` cho view `overview`/`learning`, xóa hoặc đánh dấu deprecated mảng `bookings` mẫu)
  - Test: `tests/services/bookings.test.ts`
- **Phụ thuộc:** Task 1, Task 3.
- **Interfaces:**
  - Consumes: `supabase` từ Task 3, tables `rooms`, `bookings` từ Task 1.
  - Produces:
    - `getTodayVnDate(): string` (`YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`)
    - `fetchRooms(): Promise<Room[]>`
    - `fetchBookingsByDate(date: string, roomId?: string): Promise<Booking[]>`
    - `mapRpcErrorToMessage(error: { message?: string; code?: string }): string`

- [ ] **Step 1: Viết failing test `tests/services/bookings.test.ts`**
  - Test `getTodayVnDate()` trả đúng `YYYY-MM-DD` theo múi giờ `Asia/Ho_Chi_Minh` (test với mốc UTC `2026-12-02T18:00:00Z` -> phải là `2026-12-03`).
  - Test `mapRpcErrorToMessage` ánh xạ đúng `CONFLICT_BOOKING`, `PAST_TIME`, `FORBIDDEN`, `INVALID_INPUT`.
- [ ] **Step 2: Chạy test để xác nhận fail**
  - Run: `npx vitest run tests/services/bookings.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/services/bookings.ts` và cập nhật view `schedule` trong `src/App.tsx`**
  - Thay tiêu đề `"Lịch phòng mẫu"` thành `"Lịch phòng học"`; thay chữ ngày tĩnh thành `<input type="date" value={selectedDate} ... />`.
  - Mở rộng mảng giờ từ `[8, 9, 10, 11, 12]` thành `[7..20]` (hiển thị `07:00` đến `20:00`, đại diện khung `[h, h+1)` tới `21:00`), giữ style `.rb-table-card` và `.rb-slot`.
  - Ô có lịch hiển thị `booking.title` và khoảng giờ `startHour:00–endHour:00` nếu `booking.start_hour <= hour && hour < booking.end_hour`.
- [ ] **Step 4: Chạy test & build**
  - Run: `npx vitest run tests/services/bookings.test.ts` && `npm run build`
  - Expected: PASS.

- **Cách kiểm tra & Bằng chứng:** Kết quả `vitest` PASS; kiểm tra Network tab chỉ gọi Supabase API (không còn đọc `bookings` từ `src/data.ts`), reload trang vẫn thấy dữ liệu từ DB.
- **Điều kiện chuyển nghiệm thu:** Chọn ngày quá khứ xem được lịch cũ; chọn phòng lọc đúng; không có `localStorage` fallback.

---

### Task 5: `BookingModal` & Luồng Đặt phòng + Chống trùng trên UI

- **Mục tiêu:** Cho phép người dùng đã đăng nhập mở `BookingModal` từ nút trên toolbar hoặc click ô trống trên bảng `.rb-table`, chọn phòng/ngày/giờ bắt đầu/giờ kết thúc/mục đích, gọi RPC `create_booking`, xử lý lỗi `400` / `409` rõ ràng và cập nhật lại bảng lịch.
- **AC ID:** AC-03, AC-04
- **Input:** `roomId`, `date`, `startHour`, `endHour`, `title` từ form.
- **Output:** Gọi `createBooking(...)` -> thành công thì đóng modal, hiện `.rb-notice` xác nhận và reload lịch; nếu chưa đăng nhập thì mở `AuthModal`; nếu trùng giờ (`CONFLICT_BOOKING`) hoặc quá khứ (`PAST_TIME`) thì hiện lỗi ngay trong modal và không đổi dữ liệu.
- **Files:**
  - Create: `src/components/BookingModal.tsx`
  - Modify: `src/services/bookings.ts` (thêm `createBooking(input: CreateBookingInput): Promise<Booking>`)
  - Modify: `src/App.tsx`, `src/App.css`
  - Test: `tests/ui/booking-flow.test.tsx`
- **Phụ thuộc:** Task 2, Task 4.
- **Interfaces:**
  - Consumes: `create_booking` RPC (Task 2), `Booking` type & `mapRpcErrorToMessage` (Task 4), `AuthUser` (Task 3).
  - Produces: `createBooking(input: CreateBookingInput): Promise<Booking>`, `<BookingModal ... />`

- [ ] **Step 1: Viết failing UI test `tests/ui/booking-flow.test.tsx`**
  - Test `test_booking_modal_validates_duration_and_order`: chọn `startHour = 10, endHour = 9` hoặc `endHour - startHour > 4` -> nút submit báo lỗi validation, không gọi RPC.
  - Test `test_booking_modal_displays_conflict_error`: mock `createBooking` ném lỗi `CONFLICT_BOOKING` -> modal giữ nguyên form và hiển thị thông báo trùng lịch.
- [ ] **Step 2: Chạy test để xác nhận fail**
  - Run: `npx vitest run tests/ui/booking-flow.test.tsx`
  - Expected: FAIL.
- [ ] **Step 3: Implement `createBooking` trong `src/services/bookings.ts`, tạo `src/components/BookingModal.tsx` và nối vào nút `"Đặt phòng"` + ô trống `.rb-empty-slot` trong `src/App.tsx`**
- [ ] **Step 4: Chạy test & build**
  - Run: `npx vitest run tests/ui/booking-flow.test.tsx` && `npm run build`
  - Expected: PASS.

- **Cách kiểm tra & Bằng chứng:** `vitest` PASS; thử đặt lịch trên UI -> reload trang -> lịch vẫn hiển thị đúng; thử đặt đè lên khung giờ vừa đặt -> nhận thông báo lỗi trùng giờ và bảng lịch không đổi.
- **Điều kiện chuyển nghiệm thu:** Thao tác đặt trùng hoặc sai dữ liệu bị chặn cả client lẫn server RPC, không phát sinh dòng rác trong Supabase.

---

### Task 6: `MyBookingsPanel` & Luồng Hủy lịch + Quyền sở hữu

- **Mục tiêu:** Thêm khu vực **"Lịch của tôi"** tích hợp gọn trong trang `schedule` của `src/App.tsx` khi đã đăng nhập, hiển thị lịch `active` và `cancelled` của chính user, cho phép bấm **Hủy** gọi RPC `cancel_booking`, và xử lý lỗi `403` nếu thao tác không hợp lệ.
- **AC ID:** AC-05, AC-06
- **Input:** User session hiện tại + thao tác bấm nút "Hủy lịch" trên một booking `active`.
- **Output:** Gọi `fetchMyBookings()` và `cancelBooking(id)` -> trạng thái chuyển sang `cancelled`, bảng lịch chính tự động giải phóng ô giờ đó để có thể đặt lại.
- **Files:**
  - Create: `src/components/MyBookingsPanel.tsx`
  - Modify: `src/services/bookings.ts` (thêm `fetchMyBookings(): Promise<Booking[]>` và `cancelBooking(bookingId: string): Promise<Booking>`)
  - Modify: `src/App.tsx`, `src/App.css`
  - Test: `tests/ui/my-bookings.test.tsx`
- **Phụ thuộc:** Task 2, Task 4.
- **Interfaces:**
  - Consumes: `cancel_booking` RPC (Task 2), `Booking` type (Task 4).
  - Produces: `fetchMyBookings()`, `cancelBooking(bookingId: string)`, `<MyBookingsPanel bookings={Booking[]} onCancel={(id: string) => Promise<void>} />`

- [ ] **Step 1: Viết failing UI test `tests/ui/my-bookings.test.tsx`**
  - Test `test_my_bookings_shows_cancel_only_for_active`: lịch `active` có nút "Hủy", lịch `cancelled` hiện badge "Đã hủy" và không có nút hủy.
  - Test `test_cancel_triggers_callback_and_shows_forbidden_error`: khi `onCancel` trả lỗi `FORBIDDEN`, UI hiển thị thông báo không có quyền hủy.
- [ ] **Step 2: Chạy test để xác nhận fail**
  - Run: `npx vitest run tests/ui/my-bookings.test.tsx`
  - Expected: FAIL.
- [ ] **Step 3: Implement `fetchMyBookings`, `cancelBooking`, `MyBookingsPanel.tsx` và gắn vào `view === "schedule"` trong `src/App.tsx`**
- [ ] **Step 4: Chạy test & build**
  - Run: `npx vitest run tests/ui/my-bookings.test.tsx` && `npm run build`
  - Expected: PASS.

- **Cách kiểm tra & Bằng chứng:** `vitest` PASS; user A đặt rồi hủy -> lịch chuyển `Đã hủy` trong "Lịch của tôi", biến mất khỏi bảng lưới và đặt lại được đúng khung giờ đó; user B không thấy lịch của user A trong "Lịch của tôi" và nếu gọi API hủy lịch user A sẽ bị chặn `FORBIDDEN`.
- **Điều kiện chuyển nghiệm thu:** Chủ lịch hủy được, khung giờ được giải phóng; người khác hủy bị từ chối và DB không đổi.

---

### Task 7: Kiểm thử E2E Nghiệm thu & Cấu hình Deploy Vercel

- **Mục tiêu:** Chạy bộ test nghiệm thu tổng hợp toàn bộ AC-01..AC-06 đối chiếu với Supabase Cloud thật, kiểm tra `npm run lint` + `npm run build`, cấu hình `vercel.json` cho SPA và deploy lên Vercel.
- **AC ID:** AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07
- **Input:** Supabase Cloud project đã chạy migration + seed; tài khoản Vercel.
- **Output:** Toàn bộ test suite PASS, `npm run build` PASS, ứng dụng chạy live trên URL Vercel kết nối Supabase Cloud thật.
- **Files:**
  - Create: `vercel.json`
  - Create: `tests/e2e/acceptance.test.ts`
  - Modify: `package.json` (thêm script `"test": "vitest run"`)
- **Phụ thuộc:** Task 3, Task 4, Task 5, Task 6.
- **Interfaces:**
  - Consumes: Tất cả RPC và services từ Task 1–6.
  - Produces: Production deployment trên Vercel + báo cáo bằng chứng nghiệm thu.

- [ ] **Step 1: Tạo `vercel.json` cấu hình rewrite SPA và tạo `tests/e2e/acceptance.test.ts`**
  - `tests/e2e/acceptance.test.ts` chạy tuần tự kịch bản đầy đủ trên Supabase thật: đăng nhập `sv1`, tạo lịch, kiểm tra tồn tại khi query lại, `sv2` đặt trùng -> `CONFLICT_BOOKING`, `sv2` đặt liền kề -> thành công, `sv2` hủy lịch `sv1` -> `FORBIDDEN`, `sv1` tự hủy -> `cancelled`, `sv2` đặt lại khung giờ vừa hủy -> thành công.
- [ ] **Step 2: Chạy toàn bộ test, lint và build**
  - Run: `npm test` && `npm run lint` && `npm run build`
  - Expected: Tất cả test PASS, 0 lỗi lint, build thành công thư mục `dist/`.
- [ ] **Step 3: Deploy lên Vercel & Smoke test trên URL production**
  - Cấu hình `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` trên Vercel Environment Variables, deploy và kiểm tra luồng tạo -> reload -> hủy trên trình duyệt thật.

- **Cách kiểm tra & Bằng chứng:** Terminal log `npm test`, `npm run lint`, `npm run build` PASS 100%; URL Vercel hoạt động thật, reload trình duyệt không mất dữ liệu.
- **Điều kiện chuyển nghiệm thu:** Tất cả 7 AC đạt 100% có bằng chứng log/URL thực tế, không còn dữ liệu mẫu thay thế persistence.
