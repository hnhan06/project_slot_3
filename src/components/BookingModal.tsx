import { useEffect, useState, type FormEvent } from "react";
import { createBooking, validateBookingInput } from "../services/bookings";
import type { Booking, Room } from "../types/booking";

interface BookingModalProps {
  isOpen: boolean;
  rooms: Room[];
  initialRoomId?: string;
  initialDate: string;
  initialStartHour?: number;
  onClose: () => void;
  onCreated: (booking: Booking) => void;
}

const START_HOURS = Array.from({ length: 14 }, (_, i) => i + 7);
const END_HOURS = Array.from({ length: 14 }, (_, i) => i + 8);

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function resolveInitialRoomId(rooms: Room[], initialRoomId?: string): string {
  if (initialRoomId && rooms.some((r) => r.id === initialRoomId)) {
    return initialRoomId;
  }
  return rooms[0]?.id ?? "";
}

function resolveInitialStartHour(initialStartHour?: number): number {
  if (
    typeof initialStartHour === "number" &&
    initialStartHour >= 7 &&
    initialStartHour <= 20
  ) {
    return initialStartHour;
  }
  return 9;
}

type BookingModalFormProps = Omit<BookingModalProps, "isOpen">;

function BookingModalForm({
  rooms,
  initialRoomId,
  initialDate,
  initialStartHour,
  onClose,
  onCreated,
}: BookingModalFormProps) {
  const defaultStartHour = resolveInitialStartHour(initialStartHour);
  const [roomId, setRoomId] = useState(() =>
    resolveInitialRoomId(rooms, initialRoomId),
  );
  const [date, setDate] = useState(initialDate);
  const [startHour, setStartHour] = useState(defaultStartHour);
  const [endHour, setEndHour] = useState(Math.min(defaultStartHour + 1, 21));
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const effectiveRoomId = roomId || rooms[0]?.id || "";

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        setError("");
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [submitting, onClose]);

  function handleClose() {
    if (submitting) return;
    setError("");
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const input = { roomId: effectiveRoomId, date, startHour, endHour, title };
    const validationError = validateBookingInput(input);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const created = await createBooking(input);
      onCreated(created);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể đặt phòng lúc này. Vui lòng thử lại.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="rb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rb-booking-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="rb-modal-card">
        <div className="rb-modal-head">
          <div>
            <p className="rb-modal-eyebrow">RoomBook Schedule</p>
            <h2 id="rb-booking-modal-title" className="rb-modal-title">
              Đặt phòng học
            </h2>
          </div>
          <button
            type="button"
            className="rb-modal-close"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
          >
            ×
          </button>
        </div>

        <form className="rb-auth-form" onSubmit={handleSubmit} noValidate>
          <label className="rb-auth-field" htmlFor="rb-booking-room">
            <span>Phòng học</span>
            <select
              id="rb-booking-room"
              name="roomId"
              value={effectiveRoomId}
              onChange={(event) => setRoomId(event.target.value)}
              disabled={submitting}
              required
            >
              {rooms.length === 0 ? (
                <option value="">Chưa có phòng học</option>
              ) : (
                rooms.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.capacity} chỗ · {item.location})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="rb-auth-field" htmlFor="rb-booking-date">
            <span>Ngày đặt</span>
            <input
              id="rb-booking-date"
              name="date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              disabled={submitting}
              required
            />
          </label>

          <div className="rb-booking-hours-row">
            <label className="rb-auth-field" htmlFor="rb-booking-start-hour">
              <span>Giờ bắt đầu</span>
              <select
                id="rb-booking-start-hour"
                name="startHour"
                value={startHour}
                onChange={(event) => setStartHour(Number(event.target.value))}
                disabled={submitting}
              >
                {START_HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {formatHour(hour)}
                  </option>
                ))}
              </select>
            </label>

            <label className="rb-auth-field" htmlFor="rb-booking-end-hour">
              <span>Giờ kết thúc</span>
              <select
                id="rb-booking-end-hour"
                name="endHour"
                value={endHour}
                onChange={(event) => setEndHour(Number(event.target.value))}
                disabled={submitting}
              >
                {END_HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {formatHour(hour)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="rb-auth-field" htmlFor="rb-booking-title">
            <span>Mục đích sử dụng</span>
            <input
              id="rb-booking-title"
              name="title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ví dụ: Học nhóm React, Ôn thi..."
              maxLength={120}
              disabled={submitting}
              required
            />
          </label>

          {error && (
            <div className="rb-auth-error" role="alert">
              {error}
            </div>
          )}

          <div className="rb-auth-actions">
            <button
              type="button"
              className="rb-btn rb-btn-outline"
              onClick={handleClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn-navy"
              disabled={submitting}
            >
              {submitting ? "Đang đặt phòng..." : "Xác nhận đặt phòng"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function BookingModal({ isOpen, ...props }: BookingModalProps) {
  if (!isOpen) {
    return null;
  }

  return <BookingModalForm {...props} />;
}
