import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import linenHeroUrl from '../assets/login-linen-hero.png';

type Role = 'admin' | 'user' | 'support';
type View = 'login' | 'register' | 'forgot';
type ForgotStep = 'details' | 'otp' | 'password';

type AuthUser = {
  fullName: string;
  userId: string;
  role: Role;
};

type AuthResponse = {
  user: AuthUser;
  message?: string;
  redirectUrl?: string;
};

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const API_CONNECTION_LABEL = API_URL || 'the local /api proxy';
const USER_UI_URL = import.meta.env.VITE_USER_UI_URL || 'http://localhost:5174';
const ADMIN_UI_URL = import.meta.env.VITE_ADMIN_UI_URL || 'http://localhost:5175';
const SUPPORT_UI_URL = import.meta.env.VITE_SUPPORT_UI_URL || ADMIN_UI_URL;
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
const loginRoles = {
  admin: {
    title: 'Admin Login',
    label: 'Admin',
  },
  user: {
    title: 'User Login',
    label: 'User',
  },
  support: {
    title: 'Staff Login',
    label: 'Staff',
  },
};
const allLoginRoleOptions = Object.keys(loginRoles) as Role[];
const registrationRoleOptions: Array<Extract<Role, 'admin' | 'user'>> = ['user', 'admin'];
const passwordPolicyMessage =
  'Password must be at least 8 characters and include a letter, number, and special character, e.g. Charan@14.';
const passwordPolicyPattern = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,}$/;

async function parseResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { message?: string };

  if (!response.ok) {
    throw new Error(data.message || 'The server could not complete the request.');
  }

  return data;
}

function getRequestErrorMessage(error: unknown, fallback: string) {
  if (error instanceof TypeError && error.message.toLowerCase().includes('fetch')) {
    return `Cannot connect to the backend through ${API_CONNECTION_LABEL}. Start the API server, then try again.`;
  }

  if (error instanceof Error && error.message.toLowerCase().includes('must start with')) {
    return fallback;
  }

  return error instanceof Error ? error.message : fallback;
}

function getRedirectUrl(result: AuthResponse) {
  const configuredRoleUrl =
    result.user.role === 'admin'
      ? ADMIN_UI_URL
      : result.user.role === 'support'
        ? SUPPORT_UI_URL
        : USER_UI_URL;
  const baseUrl = configuredRoleUrl || result.redirectUrl;
  const redirectUrl = new URL(baseUrl);

  if (
    localHosts.has(redirectUrl.hostname) &&
    typeof window !== 'undefined' &&
    localHosts.has(window.location.hostname)
  ) {
    redirectUrl.protocol = window.location.protocol;
    redirectUrl.hostname = window.location.hostname;
  }

  redirectUrl.pathname = '/';
  redirectUrl.hash = '';
  redirectUrl.searchParams.set('auth', 'true');
  redirectUrl.searchParams.set('userRole', result.user.role);
  redirectUrl.searchParams.set('userId', result.user.userId);
  redirectUrl.searchParams.set('userName', result.user.fullName);
  redirectUrl.searchParams.set('loginSuccess', 'true');
  if (result.user.role === 'support') {
    redirectUrl.searchParams.set('tab', 'inventory');
  }

  return redirectUrl.toString();
}

async function ensureRedirectTargetAvailable(redirectUrl: string) {
  try {
    await fetch(redirectUrl, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
    });
  } catch {
    const target = new URL(redirectUrl);
    throw new Error(
      `Login successful, but the dashboard server is not running at ${target.origin}. Start the full local stack with npm run start:local, then sign in again.`,
    );
  }
}

function PasswordVisibilityIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      style={styles.passwordIcon}
    >
      <path
        d="M2.25 12s3.5-6.25 9.75-6.25S21.75 12 21.75 12 18.25 18.25 12 18.25 2.25 12 2.25 12Z"
      />
      <circle cx="12" cy="12" r="3.25" />
      {visible && <path d="M4.5 4.5 19.5 19.5" />}
    </svg>
  );
}

const Login = () => {
  const [view, setView] = useState<View>('login');
  const [selectedRole, setSelectedRole] = useState<Role>('user');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [forgotStep, setForgotStep] = useState<ForgotStep>('details');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const currentUrl = new URL(window.location.href);
    if (!currentUrl.searchParams.has('logout')) {
      return;
    }

    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
    sessionStorage.clear();
    window.history.replaceState(null, '', currentUrl.pathname);
  }, []);

  const activeRole = loginRoles[selectedRole];
  const roleOptions = view === 'register' ? registrationRoleOptions : allLoginRoleOptions;

  const handleRoleChange = (role: Role) => {
    setSelectedRole(role);
    setUserId('');
    setResetOtp('');
    setForgotStep('details');
    setPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError('');
    setSuccess('');
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const normalizedId = userId.trim().toUpperCase();

      const result = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: normalizedId,
          password,
          role: selectedRole,
        }),
      }).then(parseResponse<AuthResponse>);

      localStorage.removeItem('isAuthenticated');
      localStorage.removeItem('userRole');
      localStorage.removeItem('userId');
      localStorage.removeItem('userName');
      sessionStorage.setItem('isAuthenticated', 'true');
      sessionStorage.setItem('userRole', result.user.role);
      sessionStorage.setItem('userId', result.user.userId);
      sessionStorage.setItem('userName', result.user.fullName);
      setSuccess('Login successful. Redirecting...');
      const redirectUrl = getRedirectUrl(result);
      await ensureRedirectTargetAvailable(redirectUrl);
      window.location.href = redirectUrl;
    } catch (loginError) {
      setError(
        getRequestErrorMessage(
          loginError,
          `Invalid ${selectedRole} ID or password. Please try again.`,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    const normalizedId = userId.trim().toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();

    if (!passwordPolicyPattern.test(password)) {
      setError(passwordPolicyMessage);
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      setLoading(false);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      setLoading(false);
      return;
    }

    if (!/^\d{10}$/.test(normalizedPhone)) {
      setError('Phone number must contain exactly 10 digits.');
      setLoading(false);
      return;
    }

    try {
      const registrationRole = selectedRole === 'support' ? 'user' : selectedRole;
      const result = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
          userId: normalizedId,
          password,
          role: registrationRole,
        }),
      }).then(parseResponse<AuthResponse>);

      setView('login');
      setSelectedRole(result.user.role);
      setFullName('');
      setEmail('');
      setPhone('');
      setUserId(normalizedId);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setSuccess(result.message || 'Registration successful. You can now sign in.');
    } catch (registrationError) {
      setError(
        getRequestErrorMessage(
          registrationError,
          'Registration failed. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const showLogin = () => {
    setView('login');
    setFullName('');
    setUserId('');
    setEmail('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setResetOtp('');
    setForgotStep('details');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError('');
    setSuccess('');
  };

  const showRegistration = (role: Role = selectedRole) => {
    setView('register');
    setSelectedRole(role === 'support' ? 'user' : role);
    setFullName('');
    setUserId('');
    setEmail('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setResetOtp('');
    setForgotStep('details');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError('');
    setSuccess('');
  };

  const showForgotPassword = () => {
    setView('forgot');
    setFullName('');
    setEmail('');
    setPhone('');
    setUserId('');
    setPassword('');
    setConfirmPassword('');
    setResetOtp('');
    setForgotStep('details');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setSuccess('');
    setError('');
  };

  const normalizedResetDetails = () => ({
    userId: userId.trim().toUpperCase(),
    email: email.trim().toLowerCase(),
    phone: phone.trim(),
    role: selectedRole,
  });

  const requestPasswordResetOtp = async () => {
    setError('');
    setSuccess('');

    const details = normalizedResetDetails();
    if (!details.userId || !details.email || !details.phone) {
      setError('Login ID, registered email, and phone number are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!/^\d{10}$/.test(details.phone)) {
      setError('Phone number must contain exactly 10 digits.');
      return;
    }

    setLoading(true);

    try {
      const result = await fetch(`${API_URL}/api/auth/request-reset-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
      }).then(parseResponse<{ success: boolean; message: string; debugOtp?: string }>);

      setForgotStep('otp');
      setResetOtp('');
      setSuccess(
        result.debugOtp
          ? `${result.message} Local testing OTP: ${result.debugOtp}`
          : result.message,
      );
    } catch (otpError) {
      setError(
        getRequestErrorMessage(
          otpError,
          'Could not send OTP. Please check the registered details.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const verifyPasswordResetOtp = async () => {
    setError('');
    setSuccess('');

    const details = normalizedResetDetails();
    const otp = resetOtp.trim();
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6 digit OTP.');
      return;
    }

    setLoading(true);

    try {
      const result = await fetch(`${API_URL}/api/auth/verify-reset-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, otp }),
      }).then(parseResponse<{ success: boolean; message: string }>);

      setForgotStep('password');
      setPassword('');
      setConfirmPassword('');
      setSuccess(result.message);
    } catch (otpError) {
      setError(
        getRequestErrorMessage(
          otpError,
          'Invalid OTP. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const resetPasswordWithOtp = async () => {
    setError('');
    setSuccess('');

    const details = normalizedResetDetails();
    const otp = resetOtp.trim();

    if (!passwordPolicyPattern.test(password)) {
      setError(passwordPolicyMessage);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6 digit OTP.');
      return;
    }

    setLoading(true);

    try {
      const result = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...details,
          otp,
          password,
        }),
      }).then(parseResponse<{ success: boolean; message: string }>);

      setView('login');
      setEmail('');
      setPhone('');
      setResetOtp('');
      setForgotStep('details');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setSuccess(result.message);
    } catch (resetError) {
      setError(
        getRequestErrorMessage(
          resetError,
          'Could not reset password. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (forgotStep === 'details') {
      await requestPasswordResetOtp();
      return;
    }
    if (forgotStep === 'otp') {
      await verifyPasswordResetOtp();
      return;
    }
    await resetPasswordWithOtp();
  };

  return (
    <main className="login-screen" style={styles.container}>
      <section className={`login-layout login-layout-${view}`} aria-label="Linen management sign in">
        <div className="login-visual-panel">
          <img
            className="login-visual-image"
            src={linenHeroUrl}
            alt="Organized hospital linen shelves with folded white sheets and towels"
          />
          <div className="login-visual-overlay" />
          <div className="login-visual-content">
            <h1>Linen Command Center</h1>
            <p>Every folded sheet, towel, and gown accounted for before it reaches the ward.</p>
          </div>
          <div className="login-visual-metrics" aria-label="Operational highlights">
            <span>Sterile Ready</span>
            <span>Ward Requests</span>
            <span>Laundry Floor</span>
          </div>
        </div>

        <div className="login-form-panel">
          <div className="login-card" style={styles.card}>
        <div style={styles.header}>
          <p className="login-hospital-name" style={styles.hospitalName}>AIG HOSPITALS</p>
          <h2 className="login-page-title" style={styles.title}>Linen Management System</h2>
          <p className="login-subtitle" style={styles.subtitle}>
            {view === 'login'
              ? 'Use the login credentials issued by admin'
              : view === 'forgot'
                ? forgotStep === 'details'
                  ? 'Enter registered details to receive an OTP'
                  : forgotStep === 'otp'
                    ? 'Enter the OTP sent to your email or mobile'
                    : 'OTP verified. Set your new password'
                : selectedRole === 'admin'
                  ? 'Register the admin account for this system'
                  : 'Register a patient account to request linen support'}
          </p>
        </div>

        <label className="login-role-select-wrap">
          <span>{view === 'register' ? 'Registration Type' : 'Account Type'}</span>
          <select
            value={selectedRole}
            onChange={(event) => handleRoleChange(event.target.value as Role)}
            className="login-role-select"
          >
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {loginRoles[role].label}
              </option>
            ))}
          </select>
        </label>

        <h3 className="login-form-title" style={styles.loginTitle}>
          {view === 'login'
            ? activeRole.title
            : view === 'forgot'
              ? 'Reset Password'
              : selectedRole === 'admin'
                ? 'Admin Registration'
                : selectedRole === 'support'
                  ? 'Staff Registration'
                  : 'Patient Registration'}
        </h3>

        {error && <div style={styles.errorCard}>{error}</div>}
        {success && <div style={styles.successCard}>{success}</div>}

        <form
          onSubmit={
            view === 'login'
              ? handleLogin
              : view === 'register'
                ? handleRegistration
                : handlePasswordReset
          }
          style={styles.form}
        >
          {view === 'register' && (
            <div style={styles.inputGroup}>
              <label style={styles.label}>Full Name</label>
              <input
                className="login-input"
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
                style={styles.input}
              />
            </div>
          )}

          {view !== 'login' && (
            <div style={styles.inputGroup}>
              <label style={styles.label}>Email</label>
              <input
                className="login-input"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                readOnly={view === 'forgot' && forgotStep !== 'details'}
                required
                style={styles.input}
              />
            </div>
          )}

          {view !== 'login' && (
            <div style={styles.inputGroup}>
              <label style={styles.label}>Phone Number</label>
              <input
                className="login-input"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="Enter 10 digit phone number"
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))
                }
                readOnly={view === 'forgot' && forgotStep !== 'details'}
                required
                style={styles.input}
              />
            </div>
          )}

          <div style={styles.inputGroup}>
            <label style={styles.label}>
              {view === 'register' || view === 'forgot'
                ? 'Login ID'
                : selectedRole === 'admin'
                  ? 'Admin ID'
                  : selectedRole === 'support'
                    ? 'Staff ID'
                    : 'User ID / Employee ID'}
            </label>
            <input
              className="login-input"
              type="text"
              placeholder={
                view === 'register' || view === 'forgot'
                  ? 'Enter login ID'
                  : `Enter ${loginRoles[selectedRole].label} ID`
              }
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              readOnly={view === 'forgot' && forgotStep !== 'details'}
              required
              style={styles.input}
            />
          </div>

          {view === 'forgot' && forgotStep !== 'details' && (
            <div style={styles.inputGroup}>
              <label style={styles.label}>OTP</label>
              <input
                className="login-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6 digit OTP"
                value={resetOtp}
                onChange={(event) =>
                  setResetOtp(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                required
                style={{ ...styles.input, ...styles.otpInput }}
              />
              {forgotStep === 'otp' && (
                <button
                  type="button"
                  onClick={requestPasswordResetOtp}
                  disabled={loading}
                  style={styles.resendOtpButton}
                >
                  Resend OTP
                </button>
              )}
            </div>
          )}

          {(view !== 'forgot' || forgotStep === 'password') && (
          <div style={styles.inputGroup}>
            <label style={styles.label}>{view === 'forgot' ? 'New Password' : 'Password'}</label>
            <div style={styles.passwordField}>
              <input
                className="login-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                style={{ ...styles.input, ...styles.passwordInput }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                title={showPassword ? 'Hide password' : 'Show password'}
                style={styles.showPasswordButton}
              >
                <PasswordVisibilityIcon visible={showPassword} />
              </button>
            </div>
            {view !== 'login' && (
              <p style={styles.passwordHint}>{passwordPolicyMessage}</p>
            )}
            {view === 'login' && (
              <button
                type="button"
                onClick={showForgotPassword}
                style={styles.forgotPassword}
              >
                Forgot password?
              </button>
            )}
          </div>
          )}

          {view !== 'login' && (view !== 'forgot' || forgotStep === 'password') && (
            <div style={styles.inputGroup}>
              <label style={styles.label}>Confirm Password</label>
              <div style={styles.passwordField}>
                <input
                  className="login-input"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  style={{ ...styles.input, ...styles.passwordInput }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showConfirmPassword}
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  style={styles.showPasswordButton}
                >
                  <PasswordVisibilityIcon visible={showConfirmPassword} />
                </button>
              </div>
            </div>
          )}

          <button className="login-submit-button" type="submit" disabled={loading} style={styles.button}>
            {view === 'register'
              ? loading
                ? 'Creating Account...'
                : 'Register Account'
              : view === 'forgot'
                ? loading
                  ? forgotStep === 'details'
                    ? 'Sending OTP...'
                    : forgotStep === 'otp'
                      ? 'Verifying OTP...'
                      : 'Resetting Password...'
                  : forgotStep === 'details'
                    ? 'Send OTP'
                    : forgotStep === 'otp'
                      ? 'Verify OTP'
                      : 'Reset Password'
              : loading
                ? 'Verifying Identity...'
                : `Sign In as ${
                    selectedRole === 'admin'
                      ? 'Admin'
                      : selectedRole === 'support'
                        ? 'Staff'
                        : 'User'
                  }`}
          </button>
        </form>

        <div style={styles.accountAction}>
          <span style={styles.accountActionText}>
            {view === 'login'
              ? selectedRole === 'admin'
                ? 'New admin?'
                : selectedRole === 'user'
                  ? 'Need a new patient account?'
                  : 'Need login credentials? Contact the admin.'
              : view === 'register'
                ? 'Already registered?'
                : 'Remember your password?'}
          </span>
          {view === 'login' && selectedRole !== 'support' && (
            <button
              type="button"
              onClick={() => showRegistration()}
              style={styles.accountActionButton}
            >
              {selectedRole === 'admin'
                ? 'Register admin'
                : 'Register patient'}
            </button>
          )}
          {view !== 'login' && (
            <button
              type="button"
              onClick={showLogin}
              style={styles.accountActionButton}
            >
              Back to login
            </button>
          )}
        </div>

          </div>
        </div>
      </section>
    </main>
  );
};

const styles: Record<string, CSSProperties> = {
  container: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-start',
    minHeight: '100vh',
    padding: '39px 20px 34px',
    backgroundColor: '#f6f7f9',
    fontFamily: '"Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  },
  card: {
    background: '#ffffff',
    padding: '53px 50px 48px',
    borderRadius: '14px',
    boxShadow:
      '0 24px 36px -21px rgba(15, 23, 42, 0.38), 0 16px 34px -22px rgba(15, 23, 42, 0.24)',
    width: '100%',
    maxWidth: '525px',
    minHeight: '761px',
  },
  header: {
    marginBottom: '29px',
    textAlign: 'center',
  },
  title: {
    margin: '0 0 11px',
    color: '#0f172a',
    fontSize: '30px',
    lineHeight: '1.2',
    fontWeight: '800',
  },
  hospitalName: {
    margin: '0 0 13px',
    color: '#2563eb',
    fontSize: '21px',
    lineHeight: '1',
    fontWeight: '800',
    letterSpacing: '2.4px',
  },
  subtitle: {
    margin: '0',
    color: '#52627a',
    fontSize: '17px',
    lineHeight: '1.5',
  },
  roleTabs: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '0',
    padding: '5px',
    marginBottom: '30px',
    borderRadius: '10px',
    backgroundColor: '#e2e8f0',
    height: '62px',
  },
  roleTab: {
    minHeight: '52px',
    padding: '12px 14px',
    border: 'none',
    borderRadius: '7px',
    backgroundColor: 'transparent',
    color: '#48617f',
    fontSize: '18px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  activeRoleTab: {
    backgroundColor: '#ffffff',
    color: '#2563eb',
    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.14)',
  },
  loginTitle: {
    margin: '0 0 23px',
    color: '#0f172a',
    fontSize: '24px',
    lineHeight: '1.15',
    fontWeight: '800',
    textAlign: 'center',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '9px',
  },
  label: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#334056',
  },
  input: {
    width: '100%',
    minHeight: '60px',
    padding: '0 15px',
    borderRadius: '8px',
    border: '1px solid #cbd3df',
    fontSize: '18px',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
  },
  otpInput: {
    letterSpacing: '8px',
    textAlign: 'center',
    fontSize: '22px',
    fontWeight: '800',
  },
  resendOtpButton: {
    alignSelf: 'flex-end',
    padding: '0',
    border: 'none',
    background: 'transparent',
    color: '#2563eb',
    fontSize: '14px',
    fontWeight: '800',
    cursor: 'pointer',
  },
  passwordField: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  passwordInput: {
    paddingRight: '66px',
  },
  showPasswordButton: {
    position: 'absolute',
    right: '10px',
    width: '42px',
    height: '42px',
    padding: '0',
    border: 'none',
    borderRadius: '50%',
    background: '#e2e8f0',
    color: '#1e40af',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  passwordIcon: {
    width: '21px',
    height: '21px',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.9',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  passwordHint: {
    margin: '-2px 0 0',
    color: '#52627a',
    fontSize: '13px',
    lineHeight: '1.35',
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginTop: '-11px',
    marginBottom: '2px',
    padding: '0',
    border: 'none',
    background: 'transparent',
    color: '#2563eb',
    fontSize: '15px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  button: {
    minHeight: '57px',
    padding: '0 16px',
    marginTop: '3px',
    background: '#2563eb',
    color: '#ffffff',
    border: 'none',
    borderRadius: '7px',
    fontSize: '19px',
    fontWeight: '800',
    cursor: 'pointer',
  },
  errorCard: {
    color: '#1d4ed8',
    backgroundColor: '#ffffff',
    padding: '12px',
    borderRadius: '6px',
    marginBottom: '20px',
    fontSize: '14px',
    textAlign: 'center',
    border: '1px solid #cbd5e1',
  },
  successCard: {
    color: '#047857',
    backgroundColor: '#ecfdf5',
    padding: '12px',
    borderRadius: '6px',
    marginBottom: '20px',
    fontSize: '14px',
    textAlign: 'center',
    border: '1px solid #a7f3d0',
  },
  supportCredentialPanel: {
    display: 'grid',
    gap: '10px',
    marginBottom: '20px',
    padding: '14px',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    background: '#f8fafc',
  },
  supportCredentialHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    color: '#075985',
    fontSize: '14px',
    fontWeight: '800',
  },
  supportRefreshButton: {
    minHeight: '32px',
    padding: '0 10px',
    border: '1px solid #cbd5e1',
    borderRadius: '7px',
    background: '#ffffff',
    color: '#2563eb',
    fontSize: '12px',
    fontWeight: '800',
    cursor: 'pointer',
  },
  supportCredentialMessage: {
    margin: '0',
    color: '#52627a',
    fontSize: '13px',
    lineHeight: '1.4',
  },
  supportCredentialRow: {
    display: 'grid',
    gridTemplateColumns: '1fr auto',
    gap: '4px 12px',
    width: '100%',
    padding: '10px',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    background: '#ffffff',
    color: '#0f172a',
    textAlign: 'left',
    cursor: 'pointer',
  },
  supportCredentialName: {
    gridColumn: '1 / -1',
    color: '#0f172a',
    fontSize: '14px',
    fontWeight: '800',
  },
  supportCredentialValue: {
    color: '#475569',
    fontSize: '12px',
    fontWeight: '700',
  },
  supportCredentialUse: {
    alignSelf: 'end',
    color: '#2563eb',
    fontSize: '12px',
    fontWeight: '900',
  },
  accountAction: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '5px',
    marginTop: '31px',
  },
  accountActionText: {
    color: '#475569',
    fontSize: '15px',
  },
  accountActionButton: {
    padding: '0',
    border: 'none',
    background: 'transparent',
    color: '#2563eb',
    fontSize: '15px',
    fontWeight: '700',
    cursor: 'pointer',
  },
};

export default Login;
