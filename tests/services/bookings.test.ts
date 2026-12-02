import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFrom, mockRpc } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("../../src/lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: mockFrom,
    rpc: mockRpc,
  },
}));

import {
  createBooking,
  fetchBookingsByDate,
  fetchRooms,
  getTodayVnDate,
  mapRpcErrorToMessage,
  validateBookingInput,
} from "../../src/services/bookings";

describe("bookings service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getTodayVnDate", () => {
    it("rolls over to next day at 18:00 UTC (01:00 UTC+7)", () => {
      expect(getTodayVnDate(new Date("2026-12-02T18:00:00Z"))).toBe(
        "2026-12-03",
      );
    });

    it("stays on same day at 16:59:59 UTC (23:59:59 UTC+7)", () => {
      expect(getTodayVnDate(new Date("2026-12-02T16:59:59Z"))).toBe(
        "2026-12-02",
      );
    });
  });

  describe("mapRpcErrorToMessage", () => {
    it("maps CONFLICT_BOOKING and 23P01 to conflict message", () => {
      expect(mapRpcErrorToMessage({ message: "CONFLICT_BOOKING" })).toBe(
        "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.",
      );
      expect(mapRpcErrorToMessage({ code: "23P01" })).toBe(
        "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.",
      );
    });

    it("maps PAST_TIME to past time message", () => {
      expect(mapRpcErrorToMessage({ message: "PAST_TIME" })).toBe(
        "Không thể đặt phòng cho thời gian đã qua.",
      );
    });

    it("maps FORBIDDEN to forbidden message", () => {
      expect(mapRpcErrorToMessage({ message: "FORBIDDEN" })).toBe(
        "Bạn không có quyền thao tác trên lịch đặt này.",
      );
    });

    it("maps INVALID_INPUT to invalid input message", () => {
      expect(mapRpcErrorToMessage({ message: "INVALID_INPUT" })).toBe(
        "Thông tin đặt phòng không hợp lệ. Vui lòng kiểm tra lại.",
      );
    });

    it("maps UNAUTHORIZED to unauthorized message", () => {
      expect(mapRpcErrorToMessage({ message: "UNAUTHORIZED" })).toBe(
        "Vui lòng đăng nhập để thực hiện thao tác này.",
      );
    });

    it("maps NOT_FOUND and ALREADY_CANCELLED to clear Vietnamese messages", () => {
      expect(mapRpcErrorToMessage({ message: "NOT_FOUND" })).toBe(
        "Không tìm thấy lịch đặt phòng.",
      );
      expect(mapRpcErrorToMessage({ message: "ALREADY_CANCELLED" })).toBe(
        "Lịch đặt phòng này đã được hủy trước đó.",
      );
    });

    it("falls back to generic message when error is null or unknown", () => {
      expect(mapRpcErrorToMessage(null)).toBe(
        "Đã có lỗi xảy ra. Vui lòng thử lại.",
      );
      expect(mapRpcErrorToMessage({ message: "SOME_OTHER_ERROR" })).toBe(
        "SOME_OTHER_ERROR",
      );
    });
  });

  describe("fetchRooms", () => {
    it("queries rooms ordered by id and returns Room[]", async () => {
      const roomsData = [
        { id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2" },
        { id: "b", name: "Phòng B", capacity: 10, location: "Tầng 2" },
      ];
      const orderMock = vi.fn().mockResolvedValue({ data: roomsData, error: null });
      const selectMock = vi.fn().mockReturnValue({ order: orderMock });
      mockFrom.mockReturnValue({ select: selectMock });

      const result = await fetchRooms();

      expect(mockFrom).toHaveBeenCalledWith("rooms");
      expect(selectMock).toHaveBeenCalledWith("id, name, capacity, location");
      expect(orderMock).toHaveBeenCalledWith("id");
      expect(result).toEqual(roomsData);
    });

    it("throws when supabase returns an error", async () => {
      const orderMock = vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: "DB error" } });
      const selectMock = vi.fn().mockReturnValue({ order: orderMock });
      mockFrom.mockReturnValue({ select: selectMock });

      await expect(fetchRooms()).rejects.toThrow("DB error");
    });
  });

  describe("fetchBookingsByDate", () => {
    it("queries active bookings for date ordered by start_hour when roomId is omitted or 'all'", async () => {
      const bookingsData = [
        {
          id: "bk-1",
          room_id: "a",
          user_id: "user-1",
          booking_date: "2026-12-02",
          start_hour: 9,
          end_hour: 11,
          title: "Học nhóm React",
          color: "mint",
          status: "active",
          created_at: "2026-12-01T00:00:00Z",
          cancelled_at: null,
        },
      ];
      const orderMock = vi
        .fn()
        .mockResolvedValue({ data: bookingsData, error: null });
      const eqStatusMock = vi.fn().mockReturnValue({ order: orderMock });
      const eqDateMock = vi.fn().mockReturnValue({ eq: eqStatusMock });
      const selectMock = vi.fn().mockReturnValue({ eq: eqDateMock });
      mockFrom.mockReturnValue({ select: selectMock });

      const result = await fetchBookingsByDate("2026-12-02", "all");

      expect(mockFrom).toHaveBeenCalledWith("bookings");
      expect(selectMock).toHaveBeenCalledWith("*");
      expect(eqDateMock).toHaveBeenCalledWith("booking_date", "2026-12-02");
      expect(eqStatusMock).toHaveBeenCalledWith("status", "active");
      expect(orderMock).toHaveBeenCalledWith("start_hour");
      expect(result).toEqual(bookingsData);
    });

    it("applies room_id filter when specific roomId is provided", async () => {
      const eqRoomMock = vi.fn().mockResolvedValue({ data: [], error: null });
      const orderMock = vi.fn().mockReturnValue({ eq: eqRoomMock });
      const eqStatusMock = vi.fn().mockReturnValue({ order: orderMock });
      const eqDateMock = vi.fn().mockReturnValue({ eq: eqStatusMock });
      const selectMock = vi.fn().mockReturnValue({ eq: eqDateMock });
      mockFrom.mockReturnValue({ select: selectMock });

      await fetchBookingsByDate("2026-12-02", "a");

      expect(eqRoomMock).toHaveBeenCalledWith("room_id", "a");
    });
  });

  describe("validateBookingInput", () => {
    const fixedNow = new Date("2026-12-02T02:30:00Z"); // 09:30 UTC+7

    it("returns null for valid future booking", () => {
      expect(
        validateBookingInput(
          {
            roomId: "a",
            date: "2026-12-02",
            startHour: 10,
            endHour: 12,
            title: "Học nhóm React",
          },
          fixedNow,
        ),
      ).toBeNull();
    });

    it("rejects empty roomId, invalid date, or blank title", () => {
      expect(
        validateBookingInput(
          { roomId: "", date: "2026-12-02", startHour: 10, endHour: 12, title: "OK" },
          fixedNow,
        ),
      ).toMatch(/chọn phòng/i);

      expect(
        validateBookingInput(
          { roomId: "a", date: "", startHour: 10, endHour: 12, title: "OK" },
          fixedNow,
        ),
      ).toMatch(/ngày/i);

      expect(
        validateBookingInput(
          { roomId: "a", date: "2026-12-02", startHour: 10, endHour: 12, title: "   " },
          fixedNow,
        ),
      ).toMatch(/mục đích/i);
    });

    it("rejects endHour <= startHour or duration > 4 hours", () => {
      expect(
        validateBookingInput(
          { roomId: "a", date: "2026-12-02", startHour: 10, endHour: 9, title: "OK" },
          fixedNow,
        ),
      ).toMatch(/Giờ kết thúc phải lớn hơn giờ bắt đầu/i);

      expect(
        validateBookingInput(
          { roomId: "a", date: "2026-12-02", startHour: 10, endHour: 15, title: "OK" },
          fixedNow,
        ),
      ).toMatch(/tối đa 4 giờ/i);
    });

    it("rejects past date or current/past hour in Asia/Ho_Chi_Minh", () => {
      expect(
        validateBookingInput(
          { roomId: "a", date: "2026-12-01", startHour: 10, endHour: 12, title: "OK" },
          fixedNow,
        ),
      ).toMatch(/thời gian đã qua/i);

      expect(
        validateBookingInput(
          { roomId: "a", date: "2026-12-02", startHour: 9, endHour: 11, title: "OK" },
          fixedNow,
        ),
      ).toMatch(/thời gian đã qua/i);
    });
  });

  describe("createBooking", () => {
    it("calls create_booking RPC with trimmed title and returns Booking", async () => {
      const created = {
        id: "bk-1",
        room_id: "a",
        user_id: "u-1",
        booking_date: "2099-12-31",
        start_hour: 10,
        end_hour: 12,
        title: "Học nhóm",
        color: "mint",
        status: "active",
        created_at: "2026-12-02T00:00:00Z",
        cancelled_at: null,
      };
      mockRpc.mockResolvedValueOnce({ data: created, error: null });

      const result = await createBooking({
        roomId: "a",
        date: "2099-12-31",
        startHour: 10,
        endHour: 12,
        title: "  Học nhóm  ",
      });

      expect(mockRpc).toHaveBeenCalledWith("create_booking", {
        p_room_id: "a",
        p_booking_date: "2099-12-31",
        p_start_hour: 10,
        p_end_hour: 12,
        p_title: "Học nhóm",
      });
      expect(result).toEqual(created);
    });

    it("maps RPC CONFLICT_BOOKING error to Vietnamese message", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { message: "CONFLICT_BOOKING" },
      });

      await expect(
        createBooking({
          roomId: "a",
          date: "2099-12-31",
          startHour: 10,
          endHour: 12,
          title: "Học nhóm",
        }),
      ).rejects.toThrow(
        "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.",
      );
    });
  });
});
