-- 002_rpc_booking.sql
-- RoomBook MVP: SECURITY DEFINER RPC functions for creating and cancelling bookings.

-- 1. create_booking
CREATE OR REPLACE FUNCTION public.create_booking(
  p_room_id text,
  p_booking_date date,
  p_start_hour int,
  p_end_hour int,
  p_title text
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_now_vn timestamp := now() AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_booking public.bookings;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_room_id IS NULL
     OR p_booking_date IS NULL
     OR p_start_hour IS NULL
     OR p_end_hour IS NULL
     OR p_start_hour < 7
     OR p_end_hour > 21
     OR p_end_hour <= p_start_hour
     OR (p_end_hour - p_start_hour) > 4
     OR length(trim(coalesce(p_title, ''))) = 0
     OR NOT EXISTS (SELECT 1 FROM public.rooms WHERE id = p_room_id)
  THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;

  IF (p_booking_date < v_now_vn::date)
     OR (p_booking_date = v_now_vn::date AND p_start_hour <= EXTRACT(HOUR FROM v_now_vn)::int)
  THEN
    RAISE EXCEPTION 'PAST_TIME';
  END IF;

  BEGIN
    INSERT INTO public.bookings (
      room_id,
      user_id,
      booking_date,
      start_hour,
      end_hour,
      title
    )
    VALUES (
      p_room_id,
      v_user_id,
      p_booking_date,
      p_start_hour,
      p_end_hour,
      trim(p_title)
    )
    RETURNING * INTO v_booking;
  EXCEPTION
    -- SQLSTATE '23P01' (exclusion_violation) from bookings_no_overlap_active or unique_violation
    WHEN exclusion_violation OR unique_violation THEN
      RAISE EXCEPTION 'CONFLICT_BOOKING';
  END;

  RETURN v_booking;
END;
$$;

-- 2. cancel_booking
CREATE OR REPLACE FUNCTION public.cancel_booking(
  p_booking_id uuid
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_booking public.bookings;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_booking_id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND';
  END IF;

  SELECT *
  INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND';
  END IF;

  IF v_booking.user_id <> v_user_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_booking.status = 'cancelled' THEN
    RAISE EXCEPTION 'ALREADY_CANCELLED';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled',
      cancelled_at = now()
  WHERE id = p_booking_id
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

-- 3. Restrict RPC execution to authenticated users only
REVOKE ALL ON FUNCTION public.create_booking(text, date, int, int, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(text, date, int, int, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid) TO authenticated;
