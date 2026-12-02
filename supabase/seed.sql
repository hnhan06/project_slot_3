-- seed.sql
-- Initial seed data for RoomBook MVP.

INSERT INTO public.rooms (id, name, capacity, location)
VALUES
  ('a', 'Phòng A', 6, 'Tầng 2'),
  ('b', 'Phòng B', 10, 'Tầng 2'),
  ('c', 'Phòng C', 4, 'Tầng 3')
ON CONFLICT (id) DO NOTHING;

-- Demo Student Users (sv1@roombook.local, sv2@roombook.local):
-- Do NOT store plaintext passwords or insert directly into auth.users in committed SQL.
-- Create demo accounts via one of the following supported Supabase Auth mechanisms:
--   1. Supabase Dashboard -> Authentication -> Users -> Add user
--      - sv1@roombook.local
--      - sv2@roombook.local
--   2. Supabase Auth Admin API (using SUPABASE_SERVICE_ROLE_KEY from environment variables
--      in a local/CI seed script, e.g. supabase.auth.admin.createUser({ email, password, email_confirm: true }))
--   3. In-app Sign Up flow once "Confirm email" is disabled for MVP in Supabase Auth settings.
