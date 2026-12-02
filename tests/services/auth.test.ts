import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth } = vi.hoisted(() => ({
  mockAuth: {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
}));

vi.mock("../../src/lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: mockAuth,
  },
}));

import {
  getCurrentUser,
  onAuthStateChange,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from "../../src/services/auth";

describe("auth service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("signUpWithEmail", () => {
    it("rejects empty email before calling Supabase", async () => {
      await expect(signUpWithEmail("   ", "123456")).rejects.toThrow(
        "Vui lòng nhập email.",
      );
      expect(mockAuth.signUp).not.toHaveBeenCalled();
    });

    it("rejects password shorter than 6 characters before calling Supabase", async () => {
      await expect(
        signUpWithEmail("student@fpt.edu.vn", "12345"),
      ).rejects.toThrow("Mật khẩu phải có ít nhất 6 ký tự.");
      expect(mockAuth.signUp).not.toHaveBeenCalled();
    });

    it("trims email and returns AuthUser on success", async () => {
      mockAuth.signUp.mockResolvedValue({
        data: {
          user: { id: "user-1", email: "student@fpt.edu.vn" },
        },
        error: null,
      });

      const user = await signUpWithEmail("  student@fpt.edu.vn  ", "secret123");

      expect(mockAuth.signUp).toHaveBeenCalledWith({
        email: "student@fpt.edu.vn",
        password: "secret123",
      });
      expect(user).toEqual({ id: "user-1", email: "student@fpt.edu.vn" });
    });

    it("maps already registered error to Vietnamese", async () => {
      mockAuth.signUp.mockResolvedValue({
        data: { user: null },
        error: { message: "User already registered" },
      });

      await expect(
        signUpWithEmail("student@fpt.edu.vn", "secret123"),
      ).rejects.toThrow("Email này đã được đăng ký.");
    });
  });

  describe("signInWithEmail", () => {
    it("rejects empty email or password before calling Supabase", async () => {
      await expect(signInWithEmail("", "123456")).rejects.toThrow(
        "Vui lòng nhập đầy đủ email và mật khẩu.",
      );
      await expect(signInWithEmail("a@b.com", "")).rejects.toThrow(
        "Vui lòng nhập đầy đủ email và mật khẩu.",
      );
      expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
    });

    it("maps Invalid login credentials to Vietnamese error", async () => {
      mockAuth.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: "Invalid login credentials" },
      });

      await expect(
        signInWithEmail("student@fpt.edu.vn", "wrongpass"),
      ).rejects.toThrow("Email hoặc mật khẩu không đúng.");
    });

    it("returns AuthUser on success", async () => {
      mockAuth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: "user-2", email: "student@fpt.edu.vn" },
        },
        error: null,
      });

      const user = await signInWithEmail("student@fpt.edu.vn", "secret123");

      expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
        email: "student@fpt.edu.vn",
        password: "secret123",
      });
      expect(user).toEqual({ id: "user-2", email: "student@fpt.edu.vn" });
    });
  });

  describe("signOut", () => {
    it("calls supabase.auth.signOut and resolves on success", async () => {
      mockAuth.signOut.mockResolvedValue({ error: null });
      await expect(signOut()).resolves.toBeUndefined();
      expect(mockAuth.signOut).toHaveBeenCalledTimes(1);
    });
  });

  describe("getCurrentUser", () => {
    it("returns AuthUser when session user exists", async () => {
      mockAuth.getUser.mockResolvedValue({
        data: { user: { id: "user-3", email: "sv@fpt.edu.vn" } },
        error: null,
      });

      await expect(getCurrentUser()).resolves.toEqual({
        id: "user-3",
        email: "sv@fpt.edu.vn",
      });
    });

    it("returns null when no user is signed in", async () => {
      mockAuth.getUser.mockResolvedValue({
        data: { user: null },
        error: null,
      });

      await expect(getCurrentUser()).resolves.toBeNull();
    });
  });

  describe("onAuthStateChange", () => {
    it("forwards mapped AuthUser and returns unsubscribe callback", () => {
      const unsubscribe = vi.fn();
      let capturedListener:
        | ((event: string, session: { user?: { id: string; email?: string } } | null) => void)
        | undefined;

      mockAuth.onAuthStateChange.mockImplementation((listener) => {
        capturedListener = listener;
        return { data: { subscription: { unsubscribe } } };
      });

      const callback = vi.fn();
      const stop = onAuthStateChange(callback);

      capturedListener?.("SIGNED_IN", {
        user: { id: "user-4", email: "a@fpt.edu.vn" },
      });
      expect(callback).toHaveBeenCalledWith({
        id: "user-4",
        email: "a@fpt.edu.vn",
      });

      capturedListener?.("SIGNED_OUT", null);
      expect(callback).toHaveBeenCalledWith(null);

      stop();
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });
  });
});
