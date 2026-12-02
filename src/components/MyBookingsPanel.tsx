import { useState } from "react";
import type { Booking, Room } from "../types/booking";

export interface MyBookingsPanelProps {
  bookings: Booking[];
  rooms: Room[];
  loading: boolean;
  error: string;
  onCancel: (bookingId: string) => Promise<void>;
}

function formatHourRange(startHour: number, endHour: number): string {
  const start = String(startHour).padStart(2, "0");
  const end = String(endHour).padStart(2, "0");
  return `${start}:00–${end}:00`;
}

/**
 * Displays the signed-in user's bookings (active and cancelled) and allows
 * cancelling active bookings with per-row loading lock and inline error feedback.
 */
export function MyBookingsPanel({
  bookings,
  rooms,
  loading,
  error,
  onCancel,
}: MyBookingsPanelProps) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState("");

  const roomNameById = new Map(rooms.map((room) => [room.id, room.name]));
  const displayError = cancelError || error;

  async function handleCancelClick(bookingId: string) {
    if (cancellingId !== null) {
      return;
    }

    setCancelError("");
    setCancellingId(bookingId);

    try {
      await onCancel(bookingId);
    } catch (err) {
      setCancelError(
        err instanceof Error
          ? err.message
          : "Không thể hủy lịch đặt phòng. Vui lòng thử lại.",
      );
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="rb-my-bookings" aria-labelledby="rb-my-bookings-heading">
      <div className="rb-my-bookings-head">
        <div>
          <h2 id="rb-my-bookings-heading">Lịch của tôi</h2>
          <p>
            Quản lý các khung giờ bạn đã đặt và hủy lịch khi kế hoạch thay đổi.
          </p>
        </div>
        {loading && (
          <span className="rb-my-bookings-loading">Đang tải...</span>
        )}
      </div>

      {displayError && (
        <div className="rb-schedule-error" role="alert">
          {displayError}
        </div>
      )}

      {!loading && bookings.length === 0 ? (
        <p className="rb-my-bookings-empty">
          Bạn chưa có lịch đặt phòng nào.
        </p>
      ) : bookings.length > 0 ? (
        <ul className="rb-my-bookings-list">
          {bookings.map((booking) => {
            const roomName =
              roomNameById.get(booking.room_id) ?? `Phòng ${booking.room_id}`;
            const isActive = booking.status === "active";
            const isCancelling = cancellingId === booking.id;

            return (
              <li
                key={booking.id}
                className={`rb-my-booking-item ${isActive ? "is-active" : "is-cancelled"}`}
              >
                <div className="rb-my-booking-main">
                  <div className="rb-my-booking-top">
                    <strong className="rb-my-booking-room">{roomName}</strong>
                    <span
                      className={`rb-status-badge ${isActive ? "active" : "cancelled"}`}
                    >
                      {isActive ? "Đang hoạt động" : "Đã hủy"}
                    </span>
                  </div>
                  <p className="rb-my-booking-title">{booking.title}</p>
                  <div className="rb-my-booking-meta">
                    <span>{booking.booking_date}</span>
                    <span>·</span>
                    <span>
                      {formatHourRange(booking.start_hour, booking.end_hour)}
                    </span>
                  </div>
                </div>

                {isActive && (
                  <div className="rb-my-booking-actions">
                    <button
                      type="button"
                      className="rb-btn rb-btn-outline rb-btn-danger-outline"
                      disabled={cancellingId !== null}
                      onClick={() => void handleCancelClick(booking.id)}
                    >
                      {isCancelling ? "Đang hủy..." : "Hủy lịch"}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
