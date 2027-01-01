import { useEffect, useState } from "react";

import API_URL from "../config/api";
import { sessionFetch } from "../services/sessionFetch";
import "./AccountManagement.css";

const ACCOUNT_API = `${API_URL}/api/admin/accounts`;

function AccountManagement() {
  const [accounts, setAccounts] = useState([]);
  const [roleDrafts, setRoleDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingEmail, setSavingEmail] = useState("");
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [oneTimeCode, setOneTimeCode] = useState("");
  const [staffForm, setStaffForm] = useState({
    username: "",
    email: "",
  });

  useEffect(() => {
    let active = true;

    const loadAccounts = async () => {
      try {
        const response = await sessionFetch(ACCOUNT_API);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load accounts");
        }

        if (active) {
          setAccounts(data);
          setRoleDrafts(
            Object.fromEntries(data.map((account) => [account._id, account.role]))
          );
        }
      } catch (error) {
        if (active) setFeedback(error.message || "Failed to load accounts");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadAccounts();
    return () => {
      active = false;
    };
  }, []);

  const saveRole = async (account) => {
    const role = roleDrafts[account._id];
    if (role === account.role) return;

    setSavingEmail(account.email);
    setFeedback("");
    try {
      const response = await sessionFetch(`${ACCOUNT_API}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: account.email, role }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update account role");
      }

      setAccounts((current) =>
        current.map((item) => item._id === data.user._id ? data.user : item)
      );
      setRoleDrafts((current) => ({
        ...current,
        [data.user._id]: data.user.role,
      }));
      setFeedback(
        `Updated ${data.user.email} to ${data.user.role}. They may need to sign in again to refresh their navigation.`
      );
    } catch (error) {
      setFeedback(error.message || "Failed to update account role");
    } finally {
      setSavingEmail("");
    }
  };

  const createStaff = async (event) => {
    event.preventDefault();
    setCreatingStaff(true);
    setFeedback("");

    try {
      const response = await sessionFetch(`${ACCOUNT_API}/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(staffForm),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to create staff account");
      }

      setAccounts((current) =>
        [...current, data.user].sort((a, b) => a.username.localeCompare(b.username))
      );
      setRoleDrafts((current) => ({
        ...current,
        [data.user._id]: data.user.role,
      }));
      setStaffForm({ username: "", email: "" });
      setOneTimeCode(data.activationCode);
      setFeedback(data.message);
    } catch (error) {
      setFeedback(error.message || "Failed to create staff account");
    } finally {
      setCreatingStaff(false);
    }
  };

  const resetStaffTwoFactor = async (account) => {
    if (!window.confirm(
      `Reset 2FA for ${account.email}? This will sign them out and require new enrollment. Verify their identity before continuing.`
    )) {
      return;
    }
    setSavingEmail(account.email);
    setFeedback("");
    setOneTimeCode("");
    try {
      const response = await sessionFetch(
        `${ACCOUNT_API}/${account._id}/reset-2fa`,
        { method: "POST" }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to reset staff 2FA");
      }
      setAccounts((current) =>
        current.map((item) => item._id === data.user._id ? data.user : item)
      );
      setOneTimeCode(data.setupCode);
      setFeedback(data.message);
    } catch (error) {
      setFeedback(error.message || "Failed to reset staff 2FA");
    } finally {
      setSavingEmail("");
    }
  };

  return (
    <div className="dashboard-page nx admin-account-page">
      <header className="dashboard-header">
        <div>
          <p className="dash-section-kicker">Administrator tools</p>
          <h1>Account Management</h1>
          <p>Change resident and committee roles by account email, or create a staff account.</p>
        </div>
      </header>

      {feedback && <p className="admin-account-feedback" role="status">{feedback}</p>}

      <section className="panel-card admin-account-card">
        <h2>Create a staff account</h2>
        <p>Staff must activate the account, choose a password, and enroll 2FA before signing in.</p>
        <form className="admin-staff-form" onSubmit={createStaff}>
          <label>
            Username
            <input
              value={staffForm.username}
              onChange={(event) => setStaffForm({ ...staffForm, username: event.target.value })}
              autoComplete="off"
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={staffForm.email}
              onChange={(event) => setStaffForm({ ...staffForm, email: event.target.value })}
              autoComplete="email"
              required
            />
          </label>
          <button type="submit" disabled={creatingStaff}>
            {creatingStaff ? "Creating..." : "Create staff account"}
          </button>
        </form>
        {oneTimeCode && (
          <div className="admin-one-time-code" role="status">
            <strong>Show this one-time code to the staff member now.</strong>
            <code>{oneTimeCode}</code>
            <button type="button" onClick={() => setOneTimeCode("")}>Dismiss code</button>
          </div>
        )}
      </section>

      <section className="panel-card admin-account-card">
        <h2>Accounts</h2>
        {loading ? (
          <p role="status">Loading accounts...</p>
        ) : accounts.length === 0 ? (
          <p>No accounts found.</p>
        ) : (
          <div className="admin-account-table-wrap">
            <table className="admin-account-table">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Email</th>
                  <th scope="col">Flat</th>
                  <th scope="col">Role</th>
                  <th scope="col">2FA status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => {
                  const canChangeRole = ["resident", "committee"].includes(account.role);
                  const selectedRole = roleDrafts[account._id] || account.role;

                  return (
                    <tr key={account._id}>
                      <td>{account.username}</td>
                      <td>{account.email}</td>
                      <td>{account.flatNumber || "—"}</td>
                      <td>
                        {canChangeRole ? (
                          <select
                            aria-label={`Role for ${account.email}`}
                            value={selectedRole}
                            onChange={(event) => setRoleDrafts({
                              ...roleDrafts,
                              [account._id]: event.target.value,
                            })}
                          >
                            <option value="resident">Resident</option>
                            <option value="committee">Committee</option>
                          </select>
                        ) : (
                          account.role
                        )}
                      </td>
                      <td>{account.accountStatus === "active" && account.totpEnabled ? "Active" : "Pending enrollment"}</td>
                      <td>
                        {account.role === "staff" ? (
                          <button
                            type="button"
                            disabled={savingEmail === account.email}
                            onClick={() => resetStaffTwoFactor(account)}
                          >
                            {savingEmail === account.email ? "Working..." : "Reset 2FA"}
                          </button>
                        ) : canChangeRole ? (
                          <button
                            type="button"
                            disabled={selectedRole === account.role || savingEmail === account.email}
                            onClick={() => saveRole(account)}
                          >
                            {savingEmail === account.email ? "Saving..." : "Save role"}
                          </button>
                        ) : (
                          <span className="admin-account-note">
                            {account.role === "admin" ? "Seed-managed" : "Not reassigned"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default AccountManagement;
