import { useState } from "react";
import { Navigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import API_URL from "../config/api";
import { sessionFetch } from "../services/sessionFetch";

function Auth({ isAuthenticated, onLogin, initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode);
  const [flow, setFlow] = useState("credentials");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [flatNumber, setFlatNumber] = useState("");
  const [setup, setSetup] = useState(null);
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const startEnrollment = async () => {
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/totp/setup`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not start authenticator setup");
      }
      setSetup(data);
      setCode("");
      setFlow("enroll");
    } catch (error) {
      setMessage(error.message || "Could not start authenticator setup");
      setFlow("enroll");
    } finally {
      setBusy(false);
    }
  };

  const readResponse = async (response, fallback) => {
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || fallback);
    }
    return data;
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password, flatNumber }),
      });
      const data = await readResponse(response, "Registration failed");
      if (data.enrollmentRequired) await startEnrollment();
    } catch (error) {
      setMessage(error.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, password }),
      });
      const data = await readResponse(response, "Staff activation failed");
      if (data.enrollmentRequired) await startEnrollment();
    } catch (error) {
      setMessage(error.message || "Staff activation failed");
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await readResponse(response, "Login failed");
      if (data.totpRequired) {
        setFlow("totp");
      } else if (data.enrollmentRequired) {
        await startEnrollment();
      } else if (data.setupCodeRequired) {
        setCode("");
        setFlow("setup-code");
      } else if (data._id) {
        onLogin(data);
      }
    } catch (error) {
      setMessage(error.message || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordResetRequest = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(
        `${API_URL}/api/auth/password-reset/request`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, flatNumber, email }),
        }
      );
      const data = await readResponse(response, "Could not submit the request");
      setPassword("");
      setCode("");
      setMessage(data.message);
      setFlow("reset-requested");
    } catch (error) {
      setMessage(error.message || "Could not submit the request");
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(
        `${API_URL}/api/auth/password-reset/redeem`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, password }),
        }
      );
      const data = await readResponse(response, "Could not reset the password");
      setCode("");
      setPassword("");
      setMessage(data.message);
      setMode("login");
      setFlow("credentials");
    } catch (error) {
      setMessage(error.message || "Could not reset the password");
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (event, endpoint, fallback, onSuccess) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await readResponse(response, fallback);
      setCode("");
      await onSuccess(data);
    } catch (error) {
      setMessage(error.message || fallback);
    } finally {
      setBusy(false);
    }
  };

  const verifyEnrollment = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/totp/enable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await readResponse(response, "Could not enable two-factor authentication");
      setRecoveryCodes(data.recoveryCodes || []);
      setCode("");
      setFlow("recovery");
    } catch (error) {
      setMessage(error.message || "Could not enable two-factor authentication");
    } finally {
      setBusy(false);
    }
  };

  const finishEnrollment = async () => {
    setBusy(true);
    setMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/totp/complete`, {
        method: "POST",
      });
      const data = await readResponse(response, "Could not finish enrollment");
      onLogin(data);
    } catch (error) {
      setMessage(error.message || "Could not finish enrollment");
    } finally {
      setBusy(false);
    }
  };

  const isCredentials = flow === "credentials";

  return (
    <div className="auth-page nx auth-page-shell">
      <div className="auth-layout">
        <aside className="auth-intro">
          <div className="auth-brand">
            <span className="auth-brand-mark">N</span>
            <div>
              <p className="auth-brand-name">NEER</p>
              <p className="auth-brand-tagline">Life together, made simpler.</p>
            </div>
          </div>
          <div className="auth-intro-copy">
            <p className="auth-eyebrow">Your community, connected</p>
            <h1>{mode === "register" ? "Make your building feel closer." : "Welcome to your community."}</h1>
            <p>Protect your account with a password and an authenticator-app code.</p>
          </div>
        </aside>

        <section className="auth-panel">
          {isCredentials && (
            <div className="auth-toggle">
              <button className={mode === "login" ? "active" : ""} type="button" onClick={() => setMode("login")}>Login</button>
              <button className={mode === "register" ? "active" : ""} type="button" onClick={() => setMode("register")}>Register</button>
              <button className={mode === "activate" ? "active" : ""} type="button" onClick={() => setMode("activate")}>Activate staff</button>
            </div>
          )}

          {isCredentials && mode === "register" ? (
            <form onSubmit={handleRegister} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">New to NEER</p>
                <h2>Create your account</h2>
                <p>You’ll enroll an authenticator app before accessing the app.</p>
              </div>
              <label htmlFor="register-username">Username</label>
              <input id="register-username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Your name" required />
              <label htmlFor="register-flat">Flat number</label>
              <input id="register-flat" value={flatNumber} onChange={(event) => setFlatNumber(event.target.value.toUpperCase())} placeholder="e.g. 10-A" pattern="[0-9]+-[A-Z]" title="Use the format 10-A" required />
              <label htmlFor="register-email">Email address</label>
              <input id="register-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
              <label htmlFor="register-password">Password</label>
              <input id="register-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Create a password" required />
              <p className="auth-role-note">Self-registration creates a resident account. Staff accounts are activated by an administrator.</p>
              <button type="submit" disabled={busy}>{busy ? "Registering…" : "Register and set up 2FA"}</button>
            </form>
          ) : isCredentials && mode === "forgot" ? (
            <form onSubmit={handlePasswordResetRequest} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Account recovery</p>
                <h2>Request a password reset</h2>
                <p>Enter the details associated with your resident or committee account. An administrator will review your request.</p>
              </div>
              <label htmlFor="reset-request-username">Username</label>
              <input id="reset-request-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
              <label htmlFor="reset-request-flat">Flat number</label>
              <input id="reset-request-flat" value={flatNumber} onChange={(event) => setFlatNumber(event.target.value.toUpperCase())} placeholder="e.g. 10-A" pattern="[0-9]+-[A-Za-z]" required />
              <label htmlFor="reset-request-email">Email address</label>
              <input id="reset-request-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
              <button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit request"}</button>
              <button type="button" className="auth-text-button" onClick={() => setMode("login")}>Back to login</button>
            </form>
          ) : isCredentials && mode === "activate" ? (
            <form onSubmit={handleActivate} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Staff account</p>
                <h2>Activate your account</h2>
                <p>Ask your administrator for the one-time activation code.</p>
              </div>
              <label htmlFor="activate-email">Email address</label>
              <input id="activate-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
              <label htmlFor="activate-code">One-time activation code</label>
              <input id="activate-code" value={code} onChange={(event) => setCode(event.target.value.trim())} autoComplete="one-time-code" required />
              <label htmlFor="activate-password">Create password</label>
              <input id="activate-password" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required />
              <button type="submit" disabled={busy}>{busy ? "Activating…" : "Activate and set up 2FA"}</button>
            </form>
          ) : isCredentials ? (
            <form onSubmit={handleLogin} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Good to see you</p>
                <h2>Sign in to NEER</h2>
                <p>Sign-in is completed only after two-factor verification.</p>
              </div>
              <label htmlFor="login-email">Email address</label>
              <input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" required />
              <label htmlFor="login-password">Password</label>
              <input id="login-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" autoComplete="current-password" required />
              <button type="submit" disabled={busy}>{busy ? "Signing in…" : "Continue"}</button>
              <button type="button" className="auth-text-button" onClick={() => { setMessage(""); setPassword(""); setCode(""); setMode("forgot"); }}>Forgot password?</button>
              <button type="button" className="auth-text-button" onClick={() => { setMessage(""); setCode(""); setFlow("reset-code"); }}>I have a reset code</button>
            </form>
          ) : flow === "enroll" ? (
            <div className="auth-form security-setup">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Required account setup</p>
                <h2>Enroll an authenticator</h2>
                <p>Scan the QR code and verify a current code before accessing NEER.</p>
              </div>
              {setup ? (
                <>
                  <ol>
                    <li>Open Google Authenticator, Microsoft Authenticator, or another TOTP app.</li>
                    <li>Scan the QR code or enter the secret manually.</li>
                    <li>Enter the app’s six-digit code to finish setup.</li>
                  </ol>
                  <div className="security-qr"><QRCodeSVG value={setup.uri} size={220} /></div>
                  <p className="security-manual-secret">
                    <strong>Manual setup key</strong>
                    <code>{setup.secret}</code>
                  </p>
                  <form onSubmit={verifyEnrollment} className="auth-form">
                    <label htmlFor="enroll-code">Authenticator code</label>
                    <input id="enroll-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" required />
                    <button type="submit" disabled={busy}>{busy ? "Verifying…" : "Verify and continue"}</button>
                  </form>
                </>
              ) : (
                <button type="button" onClick={startEnrollment} disabled={busy}>
                  {busy ? "Starting setup…" : "Retry authenticator setup"}
                </button>
              )}
              <p className="security-clock-note">Keep your phone and server clocks set automatically.</p>
            </div>
          ) : flow === "recovery" ? (
            <div className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Save these codes</p>
                <h2>Recovery codes</h2>
                <p>Each code works once if you lose access to your authenticator. Store them somewhere safe; they will not be shown again.</p>
              </div>
              <div className="auth-recovery-codes">
                {recoveryCodes.map((recoveryCode) => <code key={recoveryCode}>{recoveryCode}</code>)}
              </div>
              <button type="button" onClick={finishEnrollment} disabled={busy}>
                {busy ? "Finishing…" : "I saved my recovery codes"}
              </button>
            </div>
          ) : flow === "totp" ? (
            <form onSubmit={(event) => submitCode(event, "login/totp", "Two-factor verification failed", (data) => onLogin(data))} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Two-factor authentication</p>
                <h2>Verify it’s you</h2>
                <p>Enter an authenticator code or an unused recovery code.</p>
              </div>
              <label htmlFor="login-totp-code">Authenticator or recovery code</label>
              <input id="login-totp-code" value={code} onChange={(event) => setCode(event.target.value.trim())} autoComplete="one-time-code" required />
              <button type="submit" disabled={busy}>{busy ? "Verifying…" : "Verify and login"}</button>
            </form>
          ) : flow === "setup-code" ? (
            <form onSubmit={(event) => submitCode(event, "setup-code", "Invalid or expired setup code", async () => startEnrollment())} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Administrator handoff</p>
                <h2>Enter your setup code</h2>
                <p>Enter the one-time code provided by your administrator to continue 2FA setup.</p>
              </div>
              <label htmlFor="staff-setup-code">Setup code</label>
              <input id="staff-setup-code" value={code} onChange={(event) => setCode(event.target.value.trim())} autoComplete="one-time-code" required />
              <button type="submit" disabled={busy}>{busy ? "Verifying…" : "Continue"}</button>
            </form>
          ) : flow === "reset-requested" ? (
            <div className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Request submitted</p>
                <h2>Await administrator review</h2>
                <p>{message}</p>
                <p>If approved, the administrator will give you a one-time reset code out of band. It expires after 24 hours.</p>
              </div>
              <button type="button" onClick={() => { setCode(""); setFlow("reset-code"); }}>I have a reset code</button>
              <button type="button" className="auth-text-button" onClick={() => { setMessage(""); setFlow("credentials"); setMode("login"); }}>Back to login</button>
            </div>
          ) : flow === "reset-code" ? (
            <form onSubmit={handlePasswordReset} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Approved password reset</p>
                <h2>Set a new password</h2>
                <p>Enter the code from your administrator and choose a password. You will still need your authenticator code when you sign in.</p>
              </div>
              <label htmlFor="password-reset-code">One-time reset code</label>
              <input id="password-reset-code" value={code} onChange={(event) => setCode(event.target.value.trim())} autoComplete="one-time-code" required />
              <label htmlFor="password-reset-new-password">New password</label>
              <input id="password-reset-new-password" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required />
              <button type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset password"}</button>
              <button type="button" className="auth-text-button" onClick={() => { setMessage(""); setFlow("credentials"); setMode("login"); }}>Back to login</button>
            </form>
          ) : null}

          {message && <p role="status">{message}</p>}
          <p className="auth-secure-note"><span aria-hidden="true">●</span> No protected page is available until both factors are verified.</p>
        </section>
      </div>
    </div>
  );
}

export default Auth;
