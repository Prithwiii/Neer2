import { useState } from "react";
import { Navigate } from "react-router-dom";
import API_URL from "../config/api";
import { sessionFetch } from "../services/sessionFetch";

// const API = "http://localhost:5000/api/auth";

function Auth({ isAuthenticated, onLogin }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [flatNumber, setFlatNumber] = useState("");
  const [message, setMessage] = useState("");
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpCode, setTotpCode] = useState("");

  if (isAuthenticated) {
    // return <Navigate to="/proposals" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  const handleRegister = async (event) => {
    event.preventDefault();
    // const response = await fetch(API + "/register", {
    const response = await sessionFetch(`${API_URL}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username, email, password, flatNumber }),
    });

    const data = await response.json();
    setMessage(data.message || (response.ok ? "Registration successful" : "Registration failed"));
    if (response.ok && data._id) {
      onLogin(data);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    // const response = await fetch(API + "/login", {
    const response = await sessionFetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();
    if (response.ok && data.totpRequired) {
      setTotpRequired(true);
      setMessage("");
      return;
    }
    setMessage(data.message || (response.ok ? "Login successful" : "Login failed"));

    if (response.ok && data._id) {
      onLogin(data);
    }
  };

  const handleTotpLogin = async (event) => {
    event.preventDefault();
    const response = await sessionFetch(`${API_URL}/api/auth/login/totp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code: totpCode }),
    });

    const data = await response.json();
    setMessage(data.message || (response.ok ? "Login successful" : "Login failed"));
    if (response.ok && data._id) {
      onLogin(data);
    }
  };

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
            <h1>{mode === "register" ? "Make your building feel closer." : "Welcome back to your community."}</h1>
            <p>{mode === "register" ? "Create your NEER account to stay connected with the people and services around you." : "Sign in to keep up with your building, your neighbours, and the things that matter at home."}</p>
          </div>
        </aside>

        <section className="auth-panel">
          {!totpRequired && (
            <div className="auth-toggle">
              <button className={mode === "login" ? "active" : ""} type="button" onClick={() => setMode("login")}>Login</button>
              <button className={mode === "register" ? "active" : ""} type="button" onClick={() => setMode("register")}>Register</button>
            </div>
          )}
          {mode === "register" ? (
            <form onSubmit={handleRegister} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">New to NEER</p>
                <h2>Create your account</h2>
                <p>Set up your profile in a few simple steps.</p>
              </div>
              <label htmlFor="register-username">Username</label>
              <input id="register-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Your name" required />
              <label htmlFor="register-flat">Flat number</label>
              <input
                id="register-flat"
                value={flatNumber}
                onChange={(e) => setFlatNumber(e.target.value.toUpperCase())}
                placeholder="e.g. 10-A"
                pattern="[0-9]+-[A-Z]"
                title="Use the format 10-A"
                required
              />
              <label htmlFor="register-email">Email address</label>
              <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
              <label htmlFor="register-password">Password</label>
              <input id="register-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password" required />
              <p className="auth-role-note">Self-registration creates a resident account. Staff and committee roles must be assigned by an administrator.</p>
              <button type="submit">Register</button>
            </form>
          ) : totpRequired ? (
            <form onSubmit={handleTotpLogin} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Two-factor authentication</p>
                <h2>Verify it’s you</h2>
                <p>Enter the six-digit code from your authenticator app.</p>
              </div>
              <label htmlFor="login-totp-code">Authenticator code</label>
              <input
                id="login-totp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                required
              />
              <button type="submit">Verify and login</button>
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setTotpRequired(false);
                  setTotpCode("");
                  setMessage("");
                }}
              >
                Back to password
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="auth-form">
              <div className="auth-form-heading">
                <p className="auth-eyebrow">Good to see you</p>
                <h2>Sign in to NEER</h2>
                <p>Your building is waiting for you.</p>
              </div>
              <label htmlFor="login-email">Email address</label>
              <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
              <label htmlFor="login-password">Password</label>
              <input id="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" required />
              <button type="submit">Login</button>
            </form>
          )}
          <p className="auth-secure-note"><span aria-hidden="true">●</span> Your account details stay protected.</p>
        </section>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export default Auth;
