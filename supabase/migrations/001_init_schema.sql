-- 001_init_schema.sql
-- RoomBook MVP: rooms & bookings schema, btree_gist exclusion constraint, and RLS policies.

-- Enable btree_gist so EXCLUDE USING gist supports (=) on text/date alongside int4range (&&).
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Rooms table
CREATE TABLE IF NOT EXISTS public.rooms (
  id text PRIMARY KEY,
  name text NOT NULL,
  capacity int NOT NULL CHECK (capacity > 0),
  location text NOT NULL
);

-- 2. Bookings table
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id text NOT NULL REFERENCES public.rooms(id),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  booking_date date NOT NULL,
  start_hour int NOT NULL,
  end_hour int NOT NULL,
  title text NOT NULL,
  color text NOT NULL DEFAULT 'mint',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,

  CONSTRAINT bookings_hours_range_check CHECK (
    start_hour >= 7
    AND end_hour <= 21
    AND start_hour < end_hour
    AND (end_hour - start_hour) BETWEEN 1 AND 4
  ),
  CONSTRAINT bookings_status_check CHECK (status IN ('active', 'cancelled')),
  CONSTRAINT bookings_title_not_blank_check CHECK (length(trim(title)) > 0),

  -- Prevent overlapping active bookings for the same room and date using half-open [start_hour, end_hour).
  -- Cancelled rows are excluded so cancelled slots can be booked again.
  CONSTRAINT bookings_no_overlap_active EXCLUDE USING gist (
    room_id WITH =,
    booking_date WITH =,
    int4range(start_hour, end_hour, '[)') WITH &&
  ) WHERE (status = 'active')
);

-- Supporting indexes for schedule lookups and "My Bookings"
CREATE INDEX IF NOT EXISTS bookings_active_date_room_idx
  ON public.bookings (booking_date, room_id)
  WHERE (status = 'active');

CREATE INDEX IF NOT EXISTS bookings_user_created_idx
  ON public.bookings (user_id, created_at DESC);

-- 3. Row-Level Security (RLS)
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Disallow direct client writes; all booking mutations go through RPC functions (Task 2).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.rooms FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.bookings FROM anon, authenticated;
GRANT SELECT ON public.rooms TO anon, authenticated;
GRANT SELECT ON public.bookings TO anon, authenticated;
GRANT ALL ON public.rooms, public.bookings TO service_role;

-- Rooms: publicly readable by anon and authenticated users
DROP POLICY IF EXISTS "rooms_select_public" ON public.rooms;
CREATE POLICY "rooms_select_public"
  ON public.rooms
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Bookings: active bookings are readable by anon and authenticated users;
-- authenticated users can also read all of their own bookings (including cancelled).
DROP POLICY IF EXISTS "bookings_select_active" ON public.bookings;
CREATE POLICY "bookings_select_active"
  ON public.bookings
  FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

DROP POLICY IF EXISTS "bookings_select_own" ON public.bookings;
CREATE POLICY "bookings_select_own"
  ON public.bookings
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
