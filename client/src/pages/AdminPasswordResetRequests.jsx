import { useEffect, useState } from "react";
import API_URL from "../config/api";
import { sessionFetch } from "../services/sessionFetch";
import "./AccountManagement.css";

const REQUESTS_API = `${API_URL}/api/admin/password-reset-requests`;

function AdminPasswordResetRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [issuedCode, setIssuedCode] = useState(null);

  const loadRequests = async () => {
    setLoading(true);
    setFeedback("");
    try {
      const response = await sessionFetch(REQUESTS_API);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not load password-reset requests");
      }
      setRequests(data);
    } catch (error) {
      setFeedback(error.message || "Could not load password-reset requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    sessionFetch(REQUESTS_API)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Could not load password-reset requests");
        }
        if (active) setRequests(data);
      })
      .catch((error) => {
        if (active) {
          setFeedback(error.message || "Could not load password-reset requests");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const reviewRequest = async (request, action) => {
    if (
      action === "approve" &&
      !window.confirm(
        `Have you verified ${request.user?.username || "this user"}'s identity out of band? Approving will generate a one-time password reset code.`
      )
    ) {
      return;
    }
    setWorkingId(request._id);
    setFeedback("");
    setIssuedCode(null);
    try {
      const response = await sessionFetch(
        `${REQUESTS_API}/${request._id}/${action}`,
        { method: "POST" }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || `Could not ${action} request`);
      }
      setRequests((current) =>
        current.filter((item) => item._id !== request._id)
      );
      setFeedback(data.message);
      if (action === "approve") {
        setIssuedCode({
          code: data.resetCode,
          username: request.user?.username || "the user",
        });
      }
    } catch (error) {
      setFeedback(error.message || `Could not ${action} request`);
    } finally {
      setWorkingId("");
    }
  };

  return (
    <div className="dashboard-page nx admin-account-page">
      <header className="dashboard-header">
        <div>
          <p className="dash-section-kicker">Administrator tools</p>
          <h1>Password reset requests</h1>
          <p>Verify each person’s identity before approving their request.</p>
        </div>
        <button type="button" onClick={loadRequests} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      {feedback && <p className="admin-account-feedback" role="status">{feedback}</p>}

      {issuedCode && (
        <section className="admin-one-time-code" role="alert">
          <strong>One-time code for {issuedCode.username}</strong>
          <p>Hand this code to the user out of band. It expires in 24 hours and cannot be retrieved after leaving this page.</p>
          <code>{issuedCode.code}</code>
          <button type="button" onClick={() => setIssuedCode(null)}>Dismiss code</button>
        </section>
      )}

      <section className="panel-card admin-account-card">
        <h2>Pending requests</h2>
        {loading ? (
          <p role="status">Loading requests…</p>
        ) : requests.length === 0 ? (
          <p>No pending password-reset requests.</p>
        ) : (
          <div className="admin-account-table-wrap">
            <table className="admin-account-table">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Email</th>
                  <th scope="col">Flat</th>
                  <th scope="col">Role</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Decision</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request._id}>
                    <td>{request.user?.username || "Unavailable account"}</td>
                    <td>{request.user?.email || "—"}</td>
                    <td>{request.user?.flatNumber || "—"}</td>
                    <td>{request.user?.role || "—"}</td>
                    <td>{new Date(request.createdAt).toLocaleString()}</td>
                    <td className="admin-reset-actions">
                      <button
                        type="button"
                        disabled={Boolean(workingId)}
                        onClick={() => reviewRequest(request, "approve")}
                      >
                        {workingId === request._id ? "Working…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        className="admin-reset-reject"
                        disabled={Boolean(workingId)}
                        onClick={() => reviewRequest(request, "reject")}
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default AdminPasswordResetRequests;
