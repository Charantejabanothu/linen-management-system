import { FormEvent, useMemo, useState } from "react";
import { loginUser, registerUser, resetPassword } from "../api";

type Role = "user" | "admin";
type View = "login" | "register" | "forgot";

const USER_UI_URL = import.meta.env.VITE_USER_UI_URL || "http://localhost:5174";
const ADMIN_UI_URL = import.meta.env.VITE_ADMIN_UI_URL || "http://localhost:5175";
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

function saveSession(user: {
  fullName: string;
  userId: string;
  role: Role;
}) {
  localStorage.setItem("isAuthenticated", "true");
  localStorage.setItem("userRole", user.role);
  localStorage.setItem("userId", user.userId);
  localStorage.setItem("userName", user.fullName);
}

function getRoleRedirectUrl(user: {
  fullName: string;
  userId: string;
  role: Role;
}) {
  const targetUrl = new URL(user.role === "admin" ? ADMIN_UI_URL : USER_UI_URL);

  if (
    localHosts.has(targetUrl.hostname) &&
    typeof window !== "undefined" &&
    localHosts.has(window.location.hostname)
  ) {
    targetUrl.protocol = window.location.protocol;
    targetUrl.hostname = window.location.hostname;
  }

  targetUrl.pathname = "/";
  targetUrl.hash = "";
  targetUrl.searchParams.set("auth", "true");
  targetUrl.searchParams.set("userRole", user.role);
  targetUrl.searchParams.set("userId", user.userId);
  targetUrl.searchParams.set("userName", user.fullName);

  return targetUrl.toString();
}

function PasswordVisibilityIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="password-toggle-icon"
      viewBox="0 0 24 24"
    >
      <path d="M2.25 12s3.5-6.25 9.75-6.25S21.75 12 21.75 12 18.25 18.25 12 18.25 2.25 12 2.25 12Z" />
      <circle cx="12" cy="12" r="3.25" />
      {visible && <path d="M4.5 4.5 19.5 19.5" />}
    </svg>
  );
}

function LoginPage() {
  const [view, setView] = useState<View>("login");
  const [selectedRole, setSelectedRole] = useState<Role>("user");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const normalizedUserId = useMemo(() => userId.trim().toUpperCase(), [userId]);

  const resetFeedback = () => {
    setMessage("");
    setError("");
  };

  const switchView = (nextView: View) => {
    setView(nextView);
    setFullName("");
    setEmail("");
    setPhone("");
    setUserId("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    resetFeedback();
  };

  const handleRoleChange = (role: Role) => {
    setSelectedRole(role);
    setUserId("");
    setPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    resetFeedback();
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetFeedback();
    setLoading(true);

    try {
      const result = await loginUser({
        userId: normalizedUserId,
        password,
        role: selectedRole,
      });

      saveSession(result.user);
      setMessage("Login successful. Opening dashboard...");
      window.location.assign(getRoleRedirectUrl(result.user));
    } catch (loginError) {
      setError(
        loginError instanceof Error ? loginError.message : "Login failed",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetFeedback();

    if (!normalizedUserId.startsWith("USER") && !normalizedUserId.startsWith("ADMIN")) {
      setError("Login ID must start with USER or ADMIN.");
      return;
    }

    if (password.length < 6) {
      setError("Password must contain at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const result = await registerUser({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        userId: normalizedUserId,
        password,
      });

      setSelectedRole(result.user.role);
      setView("login");
      setFullName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setConfirmPassword("");
      setMessage(result.message || "Registration successful. You can sign in now.");
    } catch (registrationError) {
      setError(
        registrationError instanceof Error
          ? registrationError.message
          : "Registration failed",
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetFeedback();

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const result = await resetPassword({
        userId: normalizedUserId,
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
      });

      setSelectedRole(normalizedUserId.startsWith("ADMIN") ? "admin" : "user");
      setView("login");
      setEmail("");
      setPhone("");
      setPassword("");
      setConfirmPassword("");
      setMessage(result.message);
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Could not reset password",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-heading">
          <p className="eyebrow">AIG Hospitals</p>
          <h1>Linen Management System</h1>
          <p>
            {view === "login"
              ? "Sign in with a USER or ADMIN login ID."
              : view === "forgot"
                ? "Verify your registered details to set a new password."
                : "Create an account with a USER or ADMIN login ID."}
          </p>
        </div>

        {view === "login" && (
          <div
            className={`role-tabs ${selectedRole === "admin" ? "admin-active" : ""}`}
            role="tablist"
            aria-label="Login role"
          >
            <button
              className={selectedRole === "user" ? "active" : ""}
              type="button"
              role="tab"
              aria-selected={selectedRole === "user"}
              onClick={() => handleRoleChange("user")}
            >
              User
            </button>
            <button
              className={selectedRole === "admin" ? "active" : ""}
              type="button"
              role="tab"
              aria-selected={selectedRole === "admin"}
              onClick={() => handleRoleChange("admin")}
            >
              Admin
            </button>
          </div>
        )}

        {error && <p className="notice error">{error}</p>}
        {message && <p className="notice success">{message}</p>}

        <form
          className="login-form"
          onSubmit={
            view === "login"
              ? handleLogin
              : view === "register"
                ? handleRegister
                : handlePasswordReset
          }
        >
          {view === "register" && (
            <>
              <label>
                Full name
                <input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </label>
              <label>
                Phone number
                <input
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="10 digit mobile number"
                  required
                />
              </label>
            </>
          )}

          {view === "forgot" && (
            <>
              <label>
                Registered email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </label>
              <label>
                Registered phone number
                <input
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="10 digit mobile number"
                  required
                />
              </label>
            </>
          )}

          <label>
            {view === "login"
              ? selectedRole === "admin"
                ? "Admin ID"
                : "User ID"
              : "Login ID"}
            <input
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              placeholder={view === "login" ? "USER001 or ADMIN001" : "Starts with USER or ADMIN"}
              required
            />
          </label>

          <label>
            {view === "forgot" ? "New password" : "Password"}
            <span className="password-input-wrap">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={view === "forgot" ? "Enter a new password" : "Enter password"}
                required
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((current) => !current)}
              >
                <PasswordVisibilityIcon visible={showPassword} />
              </button>
            </span>
          </label>

          {view === "login" && (
            <button
              type="button"
              className="link-button forgot-password"
              onClick={() => switchView("forgot")}
            >
              Forgot password?
            </button>
          )}

          {view !== "login" && (
            <label>
              Confirm password
              <span className="password-input-wrap">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  aria-pressed={showConfirmPassword}
                  title={showConfirmPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowConfirmPassword((current) => !current)}
                >
                  <PasswordVisibilityIcon visible={showConfirmPassword} />
                </button>
              </span>
            </label>
          )}

          <button type="submit" disabled={loading}>
            {view === "login"
              ? loading
                ? "Signing in..."
                : `Sign in as ${selectedRole === "admin" ? "Admin" : "User"}`
              : view === "register"
                ? loading
                  ? "Creating account..."
                  : "Register account"
                : loading
                  ? "Resetting password..."
                  : "Reset password"}
          </button>
        </form>

        <div className="login-switch">
          <span>
            {view === "login"
              ? "Need a new account?"
              : view === "register"
                ? "Already registered?"
                : "Remember your password?"}
          </span>
          <button
            type="button"
            className="link-button"
            onClick={() => switchView(view === "login" ? "register" : "login")}
          >
            {view === "login" ? "Register" : "Back to login"}
          </button>
        </div>
      </section>
    </main>
  );
}

export default LoginPage;
