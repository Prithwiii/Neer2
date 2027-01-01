import { useEffect, useState } from "react";
import API_URL from "../config/api";
import { sessionFetch } from "../services/sessionFetch";

function SecuritySettings() {
  const [enabled, setEnabled] = useState(null);
  const [feedback, setFeedback] = useState("");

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
          NEER requires a password and a time-based code from an authenticator
          app for every account. Codes work offline.
        </p>
        {enabled === null ? (
          <p role="status">Loading security settings…</p>
        ) : enabled ? (
          <p className="security-status" role="status">
            Two-factor authentication is active and required for your account.
            Keep your recovery codes somewhere safe.
          </p>
        ) : (
          <p className="security-status" role="alert">
            Two-factor enrollment is incomplete. Sign in again to finish setup
            before accessing the app.
          </p>
        )}
        <p>
          If you lose your phone and recovery codes, contact an administrator.
          After verifying your identity, they can reset your enrollment and
          provide a new one-time setup code.
        </p>
      </section>
      {feedback && <p className="form-message" role="status">{feedback}</p>}
    </div>
  );
}

export default SecuritySettings;
