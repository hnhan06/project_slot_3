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
import type { Booking, Room } from "../../src/types/booking";

const { mockCreateBooking } = vi.hoisted(() => ({
  mockCreateBooking: vi.fn(),
}));

vi.mock("../../src/services/bookings", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/services/bookings")>();
  return {
    ...actual,
    createBooking: mockCreateBooking,
  };
});

import { BookingModal } from "../../src/components/BookingModal";

const SAMPLE_ROOMS: Room[] = [
  { id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2" },
  { id: "b", name: "Phòng B", capacity: 10, location: "Tầng 2" },
];

describe("BookingModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("test_booking_modal_validates_duration_and_order", async () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();

    render(
      <BookingModal
        isOpen={true}
        rooms={SAMPLE_ROOMS}
        initialRoomId="a"
        initialDate="2099-12-31"
        initialStartHour={10}
        onClose={onClose}
        onCreated={onCreated}
      />,
    );

    const startSelect = screen.getByLabelText("Giờ bắt đầu");
    const endSelect = screen.getByLabelText("Giờ kết thúc");
    const titleInput = screen.getByLabelText("Mục đích sử dụng");
    const submitBtn = screen.getByRole("button", { name: "Xác nhận đặt phòng" });

    fireEvent.change(titleInput, { target: { value: "Học nhóm React" } });

    // Case 1: startHour = 10, endHour = 9 (end <= start)
    fireEvent.change(startSelect, { target: { value: "10" } });
    fireEvent.change(endSelect, { target: { value: "9" } });
    fireEvent.click(submitBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Giờ kết thúc phải lớn hơn giờ bắt đầu/i,
    );
    expect(mockCreateBooking).not.toHaveBeenCalled();

    // Case 2: endHour - startHour > 4 (e.g. 10 -> 15)
    fireEvent.change(startSelect, { target: { value: "10" } });
    fireEvent.change(endSelect, { target: { value: "15" } });
    fireEvent.click(submitBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /tối đa 4 giờ/i,
    );
    expect(mockCreateBooking).not.toHaveBeenCalled();
  });

  it("test_booking_modal_displays_conflict_error", async () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();
    const conflictMessage =
      "Khung giờ này đã có lịch đặt trước. Vui lòng chọn giờ khác.";
    mockCreateBooking.mockRejectedValueOnce(new Error(conflictMessage));

    render(
      <BookingModal
        isOpen={true}
        rooms={SAMPLE_ROOMS}
        initialRoomId="a"
        initialDate="2099-12-31"
        initialStartHour={9}
        onClose={onClose}
        onCreated={onCreated}
      />,
    );

    fireEvent.change(screen.getByLabelText("Mục đích sử dụng"), {
      target: { value: "Ôn thi giữa kỳ" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Xác nhận đặt phòng" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(conflictMessage);
    expect(mockCreateBooking).toHaveBeenCalledTimes(1);
    expect(onCreated).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("submits valid booking and calls onCreated", async () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();
    const createdBooking: Booking = {
      id: "bk-new",
      room_id: "b",
      user_id: "user-1",
      booking_date: "2099-12-31",
      start_hour: 13,
      end_hour: 15,
      title: "Thảo luận đồ án",
      color: "mint",
      status: "active",
      created_at: "2026-12-02T00:00:00Z",
      cancelled_at: null,
    };
    mockCreateBooking.mockResolvedValueOnce(createdBooking);

    render(
      <BookingModal
        isOpen={true}
        rooms={SAMPLE_ROOMS}
        initialRoomId="b"
        initialDate="2099-12-31"
        initialStartHour={13}
        onClose={onClose}
        onCreated={onCreated}
      />,
    );

    fireEvent.change(screen.getByLabelText("Giờ kết thúc"), {
      target: { value: "15" },
    });
    fireEvent.change(screen.getByLabelText("Mục đích sử dụng"), {
      target: { value: "  Thảo luận đồ án  " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Xác nhận đặt phòng" }),
    );

    await waitFor(() => {
      expect(mockCreateBooking).toHaveBeenCalledWith({
        roomId: "b",
        date: "2099-12-31",
        startHour: 13,
        endHour: 15,
        title: "  Thảo luận đồ án  ",
      });
      expect(onCreated).toHaveBeenCalledWith(createdBooking);
    });
  });
});
