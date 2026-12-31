import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import API_URL from "../config/api";
import { sessionFetch } from "../services/sessionFetch";

function SecuritySettings() {
  const [enabled, setEnabled] = useState(null);
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    sessionFetch(`${API_URL}/api/auth/totp`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Could not load security settings");
        }
        if (active) setEnabled(data.enabled);
      })
      .catch((error) => {
        if (active) setFeedback(error.message || "Could not load security settings");
      });

    return () => {
      active = false;
    };
  }, []);

  const beginSetup = async () => {
    setBusy(true);
    setFeedback("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/totp/setup`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not start authenticator setup");
      }
      setSetup(data);
    } catch (error) {
      setFeedback(error.message || "Could not start authenticator setup");
    } finally {
      setBusy(false);
    }
  };

  const enableTwoFactor = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/totp/enable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not enable two-factor authentication");
      }
      setEnabled(true);
      setSetup(null);
      setCode("");
      setFeedback("Two-factor authentication is enabled.");
    } catch (error) {
      setFeedback(error.message || "Could not enable two-factor authentication");
    } finally {
      setBusy(false);
    }
  };

  const disableTwoFactor = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    try {
      const response = await sessionFetch(`${API_URL}/api/auth/totp/disable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, code }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not disable two-factor authentication");
      }
      setEnabled(false);
      setPassword("");
      setCode("");
      setFeedback("Two-factor authentication is disabled.");
    } catch (error) {
      setFeedback(error.message || "Could not disable two-factor authentication");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dashboard-page security-settings-page">
      <header className="page-header-row">
        <div>
          <p className="eyebrow">Account security</p>
          <h1>Two-factor authentication</h1>
        </div>
      </header>

      <section className="panel-card security-settings-card">
        <h2>Authenticator app</h2>
        <p>
          Use Google Authenticator, Microsoft Authenticator, or another
          time-based authenticator app. Codes work offline.
        </p>

        {enabled === null ? (
          <p role="status">Loading security settings…</p>
        ) : enabled ? (
          <>
            <p className="security-status" role="status">
              Two-factor authentication is enabled for your account.
            </p>
            <form className="security-settings-form" onSubmit={disableTwoFactor}>
              <label htmlFor="totp-disable-password">Password</label>
              <input
                id="totp-disable-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <label htmlFor="totp-disable-code">Authenticator code</label>
              <input
                id="totp-disable-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                required
              />
              <button type="submit" disabled={busy}>
                {busy ? "Working…" : "Disable two-factor authentication"}
              </button>
            </form>
          </>
        ) : setup ? (
          <div className="security-setup">
            <ol>
              <li>Open your authenticator app and choose to add an account.</li>
              <li>Scan this QR code, or enter the secret below manually.</li>
              <li>Enter the app’s current six-digit code to finish setup.</li>
            </ol>
            <div className="security-qr">
              <QRCodeSVG value={setup.uri} size={220} />
            </div>
            <p className="security-manual-secret">
              <strong>Manual setup key</strong>
              <code>{setup.secret}</code>
            </p>
            <form className="security-settings-form" onSubmit={enableTwoFactor}>
              <label htmlFor="totp-enable-code">Authenticator code</label>
              <input
                id="totp-enable-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                required
              />
              <button type="submit" disabled={busy}>
                {busy ? "Verifying…" : "Verify and enable"}
              </button>
            </form>
            <p className="security-clock-note">
              Keep your phone and server clocks set automatically for reliable codes.
            </p>
          </div>
        ) : (
          <>
            <p>Two-factor authentication is not enabled.</p>
            <button type="button" onClick={beginSetup} disabled={busy}>
              {busy ? "Starting setup…" : "Set up authenticator"}
            </button>
          </>
        )}
      </section>
      {feedback && <p className="form-message" role="status">{feedback}</p>}
    </div>
  );
}

export default SecuritySettings;
