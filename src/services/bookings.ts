import { isSupabaseConfigured, supabase } from "../lib/supabase";
import type { Booking, CreateBookingInput, Room } from "../types/booking";

const CONFIG_ERROR_MESSAGE =
  "Chưa cấu hình Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).";

const VN_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const VN_HOUR_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  hourCycle: "h23",
});

function ensureConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(CONFIG_ERROR_MESSAGE);
  }
}

/**
 * Returns the current date (or given Date) formatted as YYYY-MM-DD in Asia/Ho_Chi_Minh.
 */
export function getTodayVnDate(now: Date = new Date()): string {
  return VN_DATE_FORMATTER.format(now);
}

const RPC_ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Vui lòng đăng nhập để thực hiện thao tác này.",
  INVALID_INPUT: "Thông tin đặt phòng không hợp lệ. Vui lòng kiểm tra lại.",
  PAST_TIME: "Không thể đặt phòng cho thời gian đã qua.",
  CONFLICT_BOOKING:
    "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.",
  FORBIDDEN: "Bạn không có quyền thao tác trên lịch đặt này.",
  NOT_FOUND: "Không tìm thấy lịch đặt phòng.",
  ALREADY_CANCELLED: "Lịch đặt phòng này đã được hủy trước đó.",
};

/**
 * Maps Supabase RPC / PostgREST error codes or messages to clear Vietnamese UI messages.
 */
export function mapRpcErrorToMessage(
  error: { message?: string; code?: string } | null | undefined,
): string {
  if (!error) {
    return "Đã có lỗi xảy ra. Vui lòng thử lại.";
  }

  if (error.code === "23P01") {
    return RPC_ERROR_MESSAGES.CONFLICT_BOOKING;
  }

  const rawMessage = error.message?.trim() ?? "";
  for (const [key, mapped] of Object.entries(RPC_ERROR_MESSAGES)) {
    if (rawMessage.includes(key)) {
      return mapped;
    }
  }

  return rawMessage || "Đã có lỗi xảy ra. Vui lòng thử lại.";
}

/**
 * Fetches all study rooms ordered by id.
 */
export async function fetchRooms(): Promise<Room[]> {
  ensureConfigured();

  const { data, error } = await supabase
    .from("rooms")
    .select("id, name, capacity, location")
    .order("id");

  if (error) {
    throw new Error(mapRpcErrorToMessage(error));
  }

  return (data ?? []) as Room[];
}

/**
 * Fetches active bookings for a given YYYY-MM-DD date, optionally filtered by roomId.
 */
export async function fetchBookingsByDate(
  date: string,
  roomId?: string,
): Promise<Booking[]> {
  ensureConfigured();

  let query = supabase
    .from("bookings")
    .select("*")
    .eq("booking_date", date)
    .eq("status", "active")
    .order("start_hour");

  if (roomId && roomId !== "all") {
    query = query.eq("room_id", roomId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(mapRpcErrorToMessage(error));
  }

  return (data ?? []) as Booking[];
}

/**
 * Validates booking input rules (room, date, hours, duration 1..4h, non-empty title, not in past).
 * Returns a Vietnamese error message if invalid, or null if valid.
 */
export function validateBookingInput(
  input: CreateBookingInput,
  now: Date = new Date(),
): string | null {
  if (!input.roomId.trim()) {
    return "Vui lòng chọn phòng học.";
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return "Vui lòng chọn ngày đặt phòng hợp lệ.";
  }

  if (
    !Number.isInteger(input.startHour) ||
    !Number.isInteger(input.endHour) ||
    input.startHour < 7 ||
    input.endHour > 21
  ) {
    return "Khung giờ đặt phòng phải nằm trong khoảng 07:00 – 21:00.";
  }

  if (input.endHour <= input.startHour) {
    return "Giờ kết thúc phải lớn hơn giờ bắt đầu.";
  }

  if (input.endHour - input.startHour > 4) {
    return "Mỗi lượt đặt phòng tối đa 4 giờ.";
  }

  if (!input.title.trim()) {
    return "Vui lòng nhập mục đích đặt phòng.";
  }

  const todayVn = getTodayVnDate(now);
  const currentHourVn = Number(VN_HOUR_FORMATTER.format(now)) % 24;
  if (
    input.date < todayVn ||
    (input.date === todayVn && input.startHour <= currentHourVn)
  ) {
    return RPC_ERROR_MESSAGES.PAST_TIME;
  }

  return null;
}

function extractBookingRow(data: unknown): Booking {
  const booking = Array.isArray(data) ? data[0] : data;
  if (!booking) {
    throw new Error("Không nhận được dữ liệu lịch đặt phòng.");
  }
  return booking as Booking;
}

/**
 * Creates a booking via the create_booking Supabase RPC after client-side validation.
 */
export async function createBooking(
  input: CreateBookingInput,
): Promise<Booking> {
  ensureConfigured();

  const validationError = validateBookingInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const { data, error } = await supabase.rpc("create_booking", {
    p_room_id: input.roomId,
    p_booking_date: input.date,
    p_start_hour: input.startHour,
    p_end_hour: input.endHour,
    p_title: input.title.trim(),
  });

  if (error) {
    throw new Error(mapRpcErrorToMessage(error));
  }

  return extractBookingRow(data);
}

/**
 * Fetches all bookings (active and cancelled) owned by the given user,
 * ordered by newest booking_date first and earliest start_hour within a day.
 */
export async function fetchMyBookings(userId: string): Promise<Booking[]> {
  ensureConfigured();

  if (!userId.trim()) {
    return [];
  }

  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("user_id", userId)
    .order("booking_date", { ascending: false })
    .order("start_hour", { ascending: true });

  if (error) {
    throw new Error(mapRpcErrorToMessage(error));
  }

  return (data ?? []) as Booking[];
}

/**
 * Cancels an existing active booking owned by the current user via cancel_booking RPC.
 */
export async function cancelBooking(bookingId: string): Promise<Booking> {
  ensureConfigured();

  const { data, error } = await supabase.rpc("cancel_booking", {
    p_booking_id: bookingId,
  });

  if (error) {
    throw new Error(mapRpcErrorToMessage(error));
  }

  return extractBookingRow(data);
}
