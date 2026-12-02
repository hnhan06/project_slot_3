import { isSupabaseConfigured, supabase } from "../lib/supabase";
import type { AuthUser } from "../types/booking";

const CONFIG_ERROR_MESSAGE =
  "Chưa cấu hình Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).";

function ensureConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(CONFIG_ERROR_MESSAGE);
  }
}

function toAuthUser(
  user: { id: string; email?: string | null } | null | undefined,
): AuthUser | null {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email ?? "",
  };
}

function mapAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes("invalid login credentials")) {
    return "Email hoặc mật khẩu không đúng.";
  }
  if (normalized.includes("user already registered")) {
    return "Email này đã được đăng ký.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Email chưa được xác nhận. Vui lòng kiểm tra hộp thư.";
  }
  if (normalized.includes("unable to validate email address")) {
    return "Địa chỉ email không hợp lệ.";
  }
  if (normalized.includes("password should be at least")) {
    return "Mật khẩu phải có ít nhất 6 ký tự.";
  }
  return message || "Đã xảy ra lỗi xác thực. Vui lòng thử lại.";
}

/**
 * Register a new account with email and password.
 */
export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<AuthUser> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    throw new Error("Vui lòng nhập email.");
  }
  if (password.length < 6) {
    throw new Error("Mật khẩu phải có ít nhất 6 ký tự.");
  }

  ensureConfigured();

  const { data, error } = await supabase.auth.signUp({
    email: trimmedEmail,
    password,
  });

  if (error) {
    throw new Error(mapAuthError(error.message));
  }

  const authUser = toAuthUser(data.user);
  if (!authUser) {
    throw new Error("Không thể tạo tài khoản. Vui lòng thử lại.");
  }
  return authUser;
}

/**
 * Sign in an existing user with email and password.
 */
export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthUser> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new Error("Vui lòng nhập đầy đủ email và mật khẩu.");
  }

  ensureConfigured();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: trimmedEmail,
    password,
  });

  if (error) {
    throw new Error(mapAuthError(error.message));
  }

  const authUser = toAuthUser(data.user);
  if (!authUser) {
    throw new Error("Không thể đăng nhập. Vui lòng thử lại.");
  }
  return authUser;
}

/**
 * Sign out the current user.
 */
export async function signOut(): Promise<void> {
  ensureConfigured();
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(mapAuthError(error.message));
  }
}

/**
 * Fetch the currently authenticated user, or null if not signed in.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!isSupabaseConfigured) {
    return null;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    return null;
  }
  return toAuthUser(data.user);
}

/**
 * Subscribe to Supabase authentication state changes.
 */
export function onAuthStateChange(
  callback: (user: AuthUser | null) => void,
): () => void {
  if (!isSupabaseConfigured) {
    return () => {};
  }

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(toAuthUser(session?.user));
  });

  return () => {
    subscription.unsubscribe();
  };
}
