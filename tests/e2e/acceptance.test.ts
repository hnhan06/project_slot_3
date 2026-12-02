import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { afterAll, describe, expect, it } from "vitest";
import { isSupabaseConfigured } from "../../src/lib/supabase";
import {
  getCurrentUser,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from "../../src/services/auth";
import {
  cancelBooking,
  createBooking,
  fetchBookingsByDate,
  fetchMyBookings,
  fetchRooms,
  getTodayVnDate,
  mapRpcErrorToMessage,
  validateBookingInput,
} from "../../src/services/bookings";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });

const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const hasLiveSupabase = Boolean(
  supabaseUrl && supabaseAnonKey && serviceRoleKey && isSupabaseConfigured,
);

function getFutureVnDate(daysAhead: number): string {
  const todayVn = getTodayVnDate();
  const [year, month, day] = todayVn.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day + daysAhead));
  return utcDate.toISOString().slice(0, 10);
}

describe("Deployment & configuration readiness (AC-07)", () => {
  it("defines valid SPA rewrite to /index.html in vercel.json", () => {
    const vercelPath = resolve(process.cwd(), "vercel.json");
    expect(existsSync(vercelPath)).toBe(true);

    const parsed = JSON.parse(readFileSync(vercelPath, "utf8")) as {
      rewrites?: Array<{ source?: string; destination?: string }>;
    };

    expect(Array.isArray(parsed.rewrites)).toBe(true);
    expect(parsed.rewrites).toContainEqual({
      source: "/(.*)",
      destination: "/index.html",
    });
  });

  it("documents required Supabase client env vars in .env.example", () => {
    const envExamplePath = resolve(process.cwd(), ".env.example");
    expect(existsSync(envExamplePath)).toBe(true);

    const envExample = readFileSync(envExamplePath, "utf8");
    expect(envExample).toContain("VITE_SUPABASE_URL=");
    expect(envExample).toContain("VITE_SUPABASE_ANON_KEY=");
  });

  it("includes schema, RPC migrations, and seed data", () => {
    const schemaPath = resolve(
      process.cwd(),
      "supabase/migrations/001_init_schema.sql",
    );
    const rpcPath = resolve(
      process.cwd(),
      "supabase/migrations/002_rpc_booking.sql",
    );
    const seedPath = resolve(process.cwd(), "supabase/seed.sql");

    expect(existsSync(schemaPath)).toBe(true);
    expect(existsSync(rpcPath)).toBe(true);
    expect(existsSync(seedPath)).toBe(true);

    const schemaSql = readFileSync(schemaPath, "utf8");
    const rpcSql = readFileSync(rpcPath, "utf8");
    const seedSql = readFileSync(seedPath, "utf8");

    expect(schemaSql).toContain("bookings_no_overlap_active");
    expect(rpcSql).toContain("public.create_booking");
    expect(rpcSql).toContain("public.cancel_booking");
    expect(seedSql).toContain("('a',");
    expect(seedSql).toContain("('b',");
    expect(seedSql).toContain("('c',");
  });

  it("maps core acceptance error codes and validates future VN bookings", () => {
    expect(mapRpcErrorToMessage({ message: "CONFLICT_BOOKING" })).toBe(
      "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.",
    );
    expect(mapRpcErrorToMessage({ message: "FORBIDDEN" })).toBe(
      "Bạn không có quyền thao tác trên lịch đặt này.",
    );
    expect(
      validateBookingInput({
        roomId: "a",
        date: getFutureVnDate(20),
        startHour: 9,
        endHour: 11,
        title: "E2E Acceptance Study",
      }),
    ).toBeNull();
  });
});

describe.skipIf(!hasLiveSupabase)(
  "E2E Acceptance Suite against live Supabase (AC-01..AC-06)",
  () => {
    let sv1UserId = "";
    let sv2UserId = "";
    const createdBookingIds: string[] = [];

    afterAll(async () => {
      await signOut().catch(() => {});

      const adminClient = createClient(supabaseUrl!, serviceRoleKey!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      if (createdBookingIds.length > 0) {
        await adminClient
          .from("bookings")
          .delete()
          .in("id", createdBookingIds);
      }
      if (sv1UserId) {
        await adminClient.auth.admin.deleteUser(sv1UserId);
      }
      if (sv2UserId) {
        await adminClient.auth.admin.deleteUser(sv2UserId);
      }
    });

    it("completes the full booking lifecycle via auth & booking services: signUp/signIn -> rooms -> create -> refetch -> conflict -> adjacent -> forbidden cancel -> owner cancel -> rebook", async () => {
      const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const password = `AcceptPass!${suffix}`;
      const sv1Email = `e2e-sv1-${suffix}@roombook.local`;
      const sv2Email = `e2e-sv2-${suffix}@roombook.local`;
      const targetDate = getFutureVnDate(21);
      const targetRoomId = "a";

      // 1. AC-01: sv1 signs up, signs out, signs in, and verifies current session user
      const sv1SignedUp = await signUpWithEmail(sv1Email, password);
      expect(sv1SignedUp.id).toBeTruthy();
      expect(sv1SignedUp.email).toBe(sv1Email);
      sv1UserId = sv1SignedUp.id;

      await signOut();
      const sv1SignedIn = await signInWithEmail(sv1Email, password);
      expect(sv1SignedIn).toEqual({ id: sv1UserId, email: sv1Email });

      const currentSv1 = await getCurrentUser();
      expect(currentSv1).toEqual({ id: sv1UserId, email: sv1Email });

      // 2. AC-02: Fetch rooms via service layer
      const rooms = await fetchRooms();
      expect(rooms.map((room) => room.id)).toEqual(
        expect.arrayContaining(["a", "b", "c"]),
      );

      // 3. AC-03: sv1 creates booking 09:00-11:00 via createBooking service
      const sv1Booking = await createBooking({
        roomId: targetRoomId,
        date: targetDate,
        startHour: 9,
        endHour: 11,
        title: "E2E sv1 study session",
      });
      createdBookingIds.push(sv1Booking.id);
      expect(sv1Booking.status).toBe("active");
      expect(sv1Booking.user_id).toBe(sv1UserId);
      expect(sv1Booking.room_id).toBe(targetRoomId);
      expect(sv1Booking.start_hour).toBe(9);
      expect(sv1Booking.end_hour).toBe(11);

      // 4. AC-02 / AC-03: Re-fetch schedule by date & room (simulating reload persistence)
      const afterCreateSchedule = await fetchBookingsByDate(
        targetDate,
        targetRoomId,
      );
      expect(afterCreateSchedule.some((b) => b.id === sv1Booking.id)).toBe(
        true,
      );

      // 5. AC-01: Switch to sv2 via signOut -> signUpWithEmail -> signOut -> signInWithEmail -> getCurrentUser
      await signOut();
      const sv2SignedUp = await signUpWithEmail(sv2Email, password);
      expect(sv2SignedUp.id).toBeTruthy();
      expect(sv2SignedUp.email).toBe(sv2Email);
      sv2UserId = sv2SignedUp.id;

      await signOut();
      const sv2SignedIn = await signInWithEmail(sv2Email, password);
      expect(sv2SignedIn).toEqual({ id: sv2UserId, email: sv2Email });

      const currentSv2 = await getCurrentUser();
      expect(currentSv2).toEqual({ id: sv2UserId, email: sv2Email });

      // 6. AC-04: sv2 attempts overlapping booking 10:00-12:00 -> rejected with conflict message
      await expect(
        createBooking({
          roomId: targetRoomId,
          date: targetDate,
          startHour: 10,
          endHour: 12,
          title: "E2E sv2 overlapping attempt",
        }),
      ).rejects.toThrow(
        "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.",
      );

      // 7. AC-04: sv2 books adjacent slot 11:00-13:00 -> succeeds
      const sv2Adjacent = await createBooking({
        roomId: targetRoomId,
        date: targetDate,
        startHour: 11,
        endHour: 13,
        title: "E2E sv2 adjacent session",
      });
      createdBookingIds.push(sv2Adjacent.id);
      expect(sv2Adjacent.status).toBe("active");
      expect(sv2Adjacent.user_id).toBe(sv2UserId);

      // 8. AC-06: sv2 attempts to cancel sv1's booking -> rejected with forbidden message
      await expect(cancelBooking(sv1Booking.id)).rejects.toThrow(
        "Bạn không có quyền thao tác trên lịch đặt này.",
      );
      const scheduleAfterForbidden = await fetchBookingsByDate(
        targetDate,
        targetRoomId,
      );
      expect(
        scheduleAfterForbidden.some(
          (b) => b.id === sv1Booking.id && b.status === "active",
        ),
      ).toBe(true);

      // 9. AC-05: Switch back to sv1 and cancel own booking via cancelBooking service
      await signOut();
      const sv1Reauthenticated = await signInWithEmail(sv1Email, password);
      expect(sv1Reauthenticated).toEqual({ id: sv1UserId, email: sv1Email });

      const cancelledBooking = await cancelBooking(sv1Booking.id);
      expect(cancelledBooking.status).toBe("cancelled");
      expect(cancelledBooking.cancelled_at).not.toBeNull();

      // Verify cancelled booking disappears from active schedule but remains in sv1's own bookings
      const activeAfterCancel = await fetchBookingsByDate(
        targetDate,
        targetRoomId,
      );
      expect(activeAfterCancel.map((b) => b.id)).toEqual([sv2Adjacent.id]);

      const sv1MyBookings = await fetchMyBookings(sv1UserId);
      const sv1OwnRow = sv1MyBookings.find((b) => b.id === sv1Booking.id);
      expect(sv1OwnRow?.status).toBe("cancelled");

      // 10. AC-05: Switch back to sv2 and rebook the freed 09:00-11:00 slot -> succeeds
      await signOut();
      const sv2Reauthenticated = await signInWithEmail(sv2Email, password);
      expect(sv2Reauthenticated).toEqual({ id: sv2UserId, email: sv2Email });

      const rebooked = await createBooking({
        roomId: targetRoomId,
        date: targetDate,
        startHour: 9,
        endHour: 11,
        title: "E2E sv2 rebook freed slot",
      });
      createdBookingIds.push(rebooked.id);
      expect(rebooked.status).toBe("active");
      expect(rebooked.user_id).toBe(sv2UserId);

      const finalSchedule = await fetchBookingsByDate(
        targetDate,
        targetRoomId,
      );
      expect(finalSchedule.map((b) => b.id)).toEqual([
        rebooked.id,
        sv2Adjacent.id,
      ]);
    });
  },
);
