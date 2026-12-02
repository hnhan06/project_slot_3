import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasLiveSupabase = Boolean(supabaseUrl && supabaseAnonKey && serviceRoleKey);

interface BookingRow {
  id: string;
  room_id: string;
  user_id: string;
  booking_date: string;
  start_hour: number;
  end_hour: number;
  title: string;
  color: string;
  status: 'active' | 'cancelled';
  created_at: string;
  cancelled_at: string | null;
}

function getVnDateWithOffset(daysOffset: number): string {
  const now = new Date();
  const vnNowStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const [year, month, day] = vnNowStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day + daysOffset));
  return utcDate.toISOString().slice(0, 10);
}

describe('002_rpc_booking.sql migration contract', () => {
  const migrationSql = readFileSync(
    resolve(process.cwd(), 'supabase/migrations/002_rpc_booking.sql'),
    'utf8',
  );

  it('defines create_booking and cancel_booking with SECURITY DEFINER and search_path', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.create_booking(');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.cancel_booking(');
    expect(migrationSql).toContain('SECURITY DEFINER');
    expect(migrationSql).toContain('SET search_path = public');
    expect(migrationSql).toContain('auth.uid()');
  });

  it('enforces Asia/Ho_Chi_Minh timezone and all required error codes', () => {
    expect(migrationSql).toContain("Asia/Ho_Chi_Minh");
    expect(migrationSql).toContain('23P01');
    for (const code of [
      'UNAUTHORIZED',
      'INVALID_INPUT',
      'PAST_TIME',
      'CONFLICT_BOOKING',
      'NOT_FOUND',
      'FORBIDDEN',
      'ALREADY_CANCELLED',
    ]) {
      expect(migrationSql).toContain(code);
    }
  });

  it('restricts EXECUTE privileges to authenticated users only', () => {
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.create_booking');
    expect(migrationSql).toContain('GRANT EXECUTE ON FUNCTION public.create_booking');
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.cancel_booking');
    expect(migrationSql).toContain('GRANT EXECUTE ON FUNCTION public.cancel_booking');
    expect(migrationSql).toContain('TO authenticated');
  });
});

describe.skipIf(!hasLiveSupabase)('Booking RPC integration tests (live Supabase)', () => {
  let adminClient: SupabaseClient;
  let sv1Client: SupabaseClient;
  let sv2Client: SupabaseClient;
  let sv1UserId: string;
  let sv2UserId: string;
  const createdBookingIds: string[] = [];

  beforeAll(async () => {
    adminClient = createClient(supabaseUrl!, serviceRoleKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const password = `TestPass!${suffix}`;
    const sv1Email = `test-sv1-${suffix}@roombook.local`;
    const sv2Email = `test-sv2-${suffix}@roombook.local`;

    const { data: u1, error: u1Err } = await adminClient.auth.admin.createUser({
      email: sv1Email,
      password,
      email_confirm: true,
    });
    if (u1Err || !u1.user) throw u1Err ?? new Error('Failed to create test user sv1');
    sv1UserId = u1.user.id;

    const { data: u2, error: u2Err } = await adminClient.auth.admin.createUser({
      email: sv2Email,
      password,
      email_confirm: true,
    });
    if (u2Err || !u2.user) throw u2Err ?? new Error('Failed to create test user sv2');
    sv2UserId = u2.user.id;

    sv1Client = createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: s1Err } = await sv1Client.auth.signInWithPassword({
      email: sv1Email,
      password,
    });
    if (s1Err) throw s1Err;

    sv2Client = createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: s2Err } = await sv2Client.auth.signInWithPassword({
      email: sv2Email,
      password,
    });
    if (s2Err) throw s2Err;
  });

  afterEach(async () => {
    if (createdBookingIds.length > 0) {
      await adminClient.from('bookings').delete().in('id', createdBookingIds);
      createdBookingIds.length = 0;
    }
  });

  afterAll(async () => {
    if (sv1UserId) await adminClient.auth.admin.deleteUser(sv1UserId);
    if (sv2UserId) await adminClient.auth.admin.deleteUser(sv2UserId);
  });

  it('test_create_booking_rejects_past_time_vn', async () => {
    const yesterdayVn = getVnDateWithOffset(-1);

    const { data, error } = await sv1Client.rpc('create_booking', {
      p_room_id: 'a',
      p_booking_date: yesterdayVn,
      p_start_hour: 9,
      p_end_hour: 10,
      p_title: 'Past booking test',
    });

    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toContain('PAST_TIME');
  });

  it('test_create_booking_allows_adjacent_slots', async () => {
    const futureDate = getVnDateWithOffset(14);

    const res1 = await sv1Client.rpc('create_booking', {
      p_room_id: 'a',
      p_booking_date: futureDate,
      p_start_hour: 9,
      p_end_hour: 11,
      p_title: 'Adjacent slot 1',
    });
    expect(res1.error).toBeNull();
    const b1 = res1.data as BookingRow;
    createdBookingIds.push(b1.id);
    expect(b1.status).toBe('active');

    const res2 = await sv2Client.rpc('create_booking', {
      p_room_id: 'a',
      p_booking_date: futureDate,
      p_start_hour: 11,
      p_end_hour: 13,
      p_title: 'Adjacent slot 2',
    });
    expect(res2.error).toBeNull();
    const b2 = res2.data as BookingRow;
    createdBookingIds.push(b2.id);
    expect(b2.status).toBe('active');
  });

  it('test_create_booking_concurrent_conflict', async () => {
    const futureDate = getVnDateWithOffset(15);

    const [res1, res2] = await Promise.all([
      sv1Client.rpc('create_booking', {
        p_room_id: 'b',
        p_booking_date: futureDate,
        p_start_hour: 14,
        p_end_hour: 16,
        p_title: 'Concurrent booking 1',
      }),
      sv2Client.rpc('create_booking', {
        p_room_id: 'b',
        p_booking_date: futureDate,
        p_start_hour: 15,
        p_end_hour: 17,
        p_title: 'Concurrent booking 2',
      }),
    ]);

    const results = [res1, res2];
    const successes = results.filter((r) => r.error === null);
    const failures = results.filter((r) => r.error !== null);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const winner = successes[0].data as BookingRow;
    createdBookingIds.push(winner.id);
    expect(failures[0].error!.message).toContain('CONFLICT_BOOKING');

    const { data: activeRows, error: queryErr } = await adminClient
      .from('bookings')
      .select('id')
      .eq('room_id', 'b')
      .eq('booking_date', futureDate)
      .eq('status', 'active');

    expect(queryErr).toBeNull();
    expect(activeRows).toHaveLength(1);
  });

  it('test_cancel_booking_owner_vs_non_owner', async () => {
    const futureDate = getVnDateWithOffset(16);

    const createRes = await sv1Client.rpc('create_booking', {
      p_room_id: 'c',
      p_booking_date: futureDate,
      p_start_hour: 8,
      p_end_hour: 10,
      p_title: 'Owner cancel test',
    });
    expect(createRes.error).toBeNull();
    const booking = createRes.data as BookingRow;
    createdBookingIds.push(booking.id);

    // Non-owner attempt -> FORBIDDEN, status remains active
    const nonOwnerCancel = await sv2Client.rpc('cancel_booking', {
      p_booking_id: booking.id,
    });
    expect(nonOwnerCancel.error).not.toBeNull();
    expect(nonOwnerCancel.error!.message).toContain('FORBIDDEN');

    const { data: afterForbidden } = await adminClient
      .from('bookings')
      .select('status')
      .eq('id', booking.id)
      .single();
    expect(afterForbidden?.status).toBe('active');

    // Owner attempt -> cancelled
    const ownerCancel = await sv1Client.rpc('cancel_booking', {
      p_booking_id: booking.id,
    });
    expect(ownerCancel.error).toBeNull();
    const cancelled = ownerCancel.data as BookingRow;
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelled_at).not.toBeNull();

    // Another user can now rebook the exact same slot
    const rebookRes = await sv2Client.rpc('create_booking', {
      p_room_id: 'c',
      p_booking_date: futureDate,
      p_start_hour: 8,
      p_end_hour: 10,
      p_title: 'Rebooked after cancel',
    });
    expect(rebookRes.error).toBeNull();
    const rebooked = rebookRes.data as BookingRow;
    createdBookingIds.push(rebooked.id);
    expect(rebooked.status).toBe('active');
  });
});
