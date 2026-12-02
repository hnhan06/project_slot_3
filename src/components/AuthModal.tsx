import { useEffect, useState, type FormEvent } from "react";
import { signInWithEmail, signUpWithEmail } from "../services/auth";
import type { AuthUser } from "../types/booking";

type AuthMode = "login" | "signup";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export function AuthModal({ isOpen, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, submitting, onClose]);

  if (!isOpen) {
    return null;
  }

  function handleClose() {
    if (submitting) return;
    setError("");
    onClose();
  }

  function handleSwitchMode(nextMode: AuthMode) {
    if (submitting) return;
    setMode(nextMode);
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const user =
        mode === "login"
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password);
      setPassword("");
      onSuccess(user);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi xác thực. Vui lòng thử lại.",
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
      aria-labelledby="rb-auth-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="rb-modal-card">
        <div className="rb-modal-head">
          <div>
            <p className="rb-modal-eyebrow">RoomBook Account</p>
            <h2 id="rb-auth-modal-title" className="rb-modal-title">
              {mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}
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

        <div className="rb-auth-tabs" role="tablist" aria-label="Chế độ xác thực">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`rb-auth-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => handleSwitchMode("login")}
            disabled={submitting}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className={`rb-auth-tab ${mode === "signup" ? "active" : ""}`}
            onClick={() => handleSwitchMode("signup")}
            disabled={submitting}
          >
            Đăng ký
          </button>
        </div>

        <form className="rb-auth-form" onSubmit={handleSubmit} noValidate>
          <label className="rb-auth-field" htmlFor="rb-auth-email">
            <span>Email</span>
            <input
              id="rb-auth-email"
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="student@fpt.edu.vn"
              autoComplete="email"
              disabled={submitting}
              required
            />
          </label>

          <label className="rb-auth-field" htmlFor="rb-auth-password">
            <span>Mật khẩu</span>
            <input
              id="rb-auth-password"
              name="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                mode === "signup" ? "Tối thiểu 6 ký tự" : "Nhập mật khẩu"
              }
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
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
              {submitting
                ? "Đang xử lý..."
                : mode === "login"
                  ? "Đăng nhập"
                  : "Đăng ký"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
