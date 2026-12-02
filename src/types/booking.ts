export interface AuthUser {
  id: string;
  email: string;
}

export interface Room {
  id: string;
  name: string;
  capacity: number;
  location: string;
}

export type BookingStatus = "active" | "cancelled";

export interface Booking {
  id: string;
  room_id: string;
  user_id: string;
  booking_date: string;
  start_hour: number;
  end_hour: number;
  title: string;
  color: string;
  status: BookingStatus;
  created_at: string;
  cancelled_at: string | null;
}

export interface CreateBookingInput {
  roomId: string;
  date: string;
  startHour: number;
  endHour: number;
  title: string;
}
