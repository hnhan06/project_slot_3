// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MyBookingsPanel } from "../../src/components/MyBookingsPanel";
import type { Booking, Room } from "../../src/types/booking";

const SAMPLE_ROOMS: Room[] = [
  { id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2" },
  { id: "b", name: "Phòng B", capacity: 10, location: "Tầng 2" },
];

const ACTIVE_BOOKING: Booking = {
  id: "bk-active-1",
  room_id: "a",
  user_id: "user-1",
  booking_date: "2099-12-31",
  start_hour: 9,
  end_hour: 11,
  title: "Học nhóm React",
  color: "mint",
  status: "active",
  created_at: "2026-12-02T00:00:00Z",
  cancelled_at: null,
};

const CANCELLED_BOOKING: Booking = {
  id: "bk-cancelled-2",
  room_id: "b",
  user_id: "user-1",
  booking_date: "2099-12-30",
  start_hour: 14,
  end_hour: 16,
  title: "Ôn tập DSA",
  color: "blue",
  status: "cancelled",
  created_at: "2026-12-01T00:00:00Z",
  cancelled_at: "2026-12-01T10:00:00Z",
};

describe("MyBookingsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("test_my_bookings_shows_cancel_only_for_active", () => {
    const onCancel = vi.fn().mockResolvedValue(undefined);

    render(
      <MyBookingsPanel
        bookings={[ACTIVE_BOOKING, CANCELLED_BOOKING]}
        rooms={SAMPLE_ROOMS}
        loading={false}
        error=""
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText("Phòng A")).toBeInTheDocument();
    expect(screen.getByText("Phòng B")).toBeInTheDocument();
    expect(screen.getByText("Học nhóm React")).toBeInTheDocument();
    expect(screen.getByText("Ôn tập DSA")).toBeInTheDocument();
    expect(screen.getByText("Đang hoạt động")).toBeInTheDocument();
    expect(screen.getByText("Đã hủy")).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole("button", { name: "Hủy lịch" });
    expect(cancelButtons).toHaveLength(1);
  });

  it("test_cancel_triggers_callback_and_shows_forbidden_error", async () => {
    const forbiddenMessage =
      "Bạn không có quyền hủy lịch đặt của người khác.";
    const onCancel = vi
      .fn()
      .mockRejectedValueOnce(new Error(forbiddenMessage));

    render(
      <MyBookingsPanel
        bookings={[ACTIVE_BOOKING]}
        rooms={SAMPLE_ROOMS}
        loading={false}
        error=""
        onCancel={onCancel}
      />,
    );

    const cancelButton = screen.getByRole("button", { name: "Hủy lịch" });
    fireEvent.click(cancelButton);

    await waitFor(() => {
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
    expect(onCancel).toHaveBeenCalledWith("bk-active-1");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      forbiddenMessage,
    );
  });
});
