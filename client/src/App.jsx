import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";

import Noticeboard from "./pages/Noticeboard";
import Complaints from "./pages/Complaints";
import ComplaintSubmit from "./pages/ComplaintSubmit";
import Auth from "./pages/Auth";
import ResidentDashboard from "./pages/ResidentDashboard";
import CommitteeDashboard from "./pages/CommitteeDashboard";
import Booking from "./pages/Booking";
import Garages from "./pages/Garages";
import GarageBookingPage from "./pages/GarageBookingPage";
import MyGarageBookings from "./pages/MyGarageBookings";
import Books from "./pages/Books";
import CreateBook from "./pages/CreateBook";
import DashboardHome from "./pages/DashboardHome";
import BillPayments from "./pages/BillPayments";
import BuildingLayout from "./pages/BuildingLayout";
import ManageBuildingLayout from "./pages/ManageBuildingLayout";
{/*import IntercomAccess from "./pages/IntercomAccess";
import Intercom from "./pages/Intercom";*/}
import ContactDirectory from "./pages/ContactDirectory";
import Flats from "./pages/Flats";
import HousehelpPostings from "./pages/HousehelpPostings";
import CreateHousehelpPosting from "./pages/CreateHousehelpPosting";
import FamilyExpenses from "./pages/FamilyExpenses";
import FamilyExpenseSheet from "./pages/FamilyExpenseSheet";
import LostFound from "./pages/LostFound";
import LostFoundDetail from "./pages/LostFoundDetail";
//import Surveillance from "./pages/Surveillance";
import GuestRegistration from "./pages/GuestRegistration";
import GuestValidation from "./pages/GuestValidation";
import Maintenance from "./pages/Maintenance";
import Chat from "./pages/Chat";
import Alerts from "./pages/Alerts";
import AccountManagement from "./pages/AccountManagement";
import AdminPasswordResetRequests from "./pages/AdminPasswordResetRequests";
import SecuritySettings from "./pages/SecuritySettings";
import { disconnectSocket } from "./services/socket";
import API_URL from "./config/api";
import {
  SESSION_EXPIRED_EVENT,
  SESSION_EXPIRY_EVENT,
  sessionFetch,
} from "./services/sessionFetch";

import DashboardLayout from "./layouts/DashboardLayout";

import "./App.css";
// scoped theme for the Dashboard and the five redesigned feature areas.
// every rule inside is nested under `.nx`, so it cannot reach other pages.
import "./styles/neer-theme.css";

const SESSION_EXPIRY_STORAGE_KEY = "neer.sessionExpiresAt";

function App() {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [remainingMs, setRemainingMs] = useState(0);
  const sessionRef = useRef(null);
  const lastActivityAt = useRef(0);
  const lastHeartbeatAt = useRef(0);
  const logoutStarted = useRef(false);
  const role = user?.role || null;

  const clearSessionState = useCallback(() => {
    setUser(null);
    setSession(null);
    sessionRef.current = null;
    setRemainingMs(0);
    localStorage.removeItem("role");
    localStorage.removeItem("userId");
    localStorage.removeItem(SESSION_EXPIRY_STORAGE_KEY);
    disconnectSocket();
  }, []);

  const applySession = useCallback((data) => {
    setUser(data);
    setSession(data.session);
    sessionRef.current = data.session;
    logoutStarted.current = false;
    localStorage.setItem(SESSION_EXPIRY_STORAGE_KEY, data.session.expiresAt);
    if (data.role) localStorage.setItem("role", data.role);
    if (data._id) localStorage.setItem("userId", data._id);
  }, []);

  const handleLogin = useCallback((data) => {
    applySession(data);
  }, [applySession]);

  const handleLogout = useCallback(async () => {
    try {
      await sessionFetch(`${API_URL}/api/auth/logout`, { method: "POST" });
    } catch (error) {
      console.error("Could not notify the server about logout:", error);
    } finally {
      clearSessionState();
    }
  }, [clearSessionState]);

  useEffect(() => {
    localStorage.removeItem("token");
    let active = true;
    sessionFetch(`${API_URL}/api/auth/session`)
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (active) applySession(data);
      })
      .catch(() => {
        console.error("Could not verify the current session");
        if (active) clearSessionState();
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [applySession, clearSessionState]);

  useEffect(() => {
    const handleExpired = () => clearSessionState();
    const handleExpiryUpdate = (event) => {
      localStorage.setItem(SESSION_EXPIRY_STORAGE_KEY, event.detail);
      setSession((current) => {
        if (!current) return current;
        const updated = { ...current, expiresAt: event.detail };
        sessionRef.current = updated;
        return updated;
      });
    };
    const handleStorage = (event) => {
      if (event.key === SESSION_EXPIRY_STORAGE_KEY) {
        if (!event.newValue) {
          clearSessionState();
          return;
        }
        handleExpiryUpdate({ detail: event.newValue });
      }
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    window.addEventListener(SESSION_EXPIRY_EVENT, handleExpiryUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
      window.removeEventListener(SESSION_EXPIRY_EVENT, handleExpiryUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [clearSessionState]);

  useEffect(() => {
    if (!user || !session?.expiresAt) return undefined;

    const updateCountdown = () => {
      const remaining = Date.parse(sessionRef.current?.expiresAt || session.expiresAt) - Date.now();
      setRemainingMs(Math.max(0, remaining));
      if (remaining <= 0 && !logoutStarted.current) {
        logoutStarted.current = true;
        sessionFetch(`${API_URL}/api/auth/session`)
          .then(async (response) => {
            if (!response.ok) {
              clearSessionState();
              return;
            }
            applySession(await response.json());
          })
          .catch((error) => {
            console.error("Could not verify the current session:", error);
            clearSessionState();
          });
      }
    };

    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [applySession, clearSessionState, session?.expiresAt, user]);

  useEffect(() => {
    if (!user) return undefined;

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivityAt.current < 1000) return;
      lastActivityAt.current = now;

      const current = sessionRef.current;
      if (current) {
        const absoluteExpiry = Date.parse(current.absoluteExpiresAt);
        const idleExpiry = now + current.idleTimeoutMs;
        const updated = {
          ...current,
          expiresAt: new Date(Math.min(idleExpiry, absoluteExpiry)).toISOString(),
        };
        sessionRef.current = updated;
        setSession(updated);
      }

      if (now - lastHeartbeatAt.current < 60_000) return;
      lastHeartbeatAt.current = now;
      sessionFetch(`${API_URL}/api/auth/session/activity`, { method: "POST" })
        .then(async (response) => {
          if (!response.ok) return;
          const data = await response.json();
          setSession(data.session);
          sessionRef.current = data.session;
        })
        .catch((error) => {
          console.error("Could not refresh the active session:", error);
        });
    };

    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((event) => document.addEventListener(event, handleActivity, { passive: true }));
    return () => {
      events.forEach((event) => document.removeEventListener(event, handleActivity));
    };
  }, [user]);

  if (checkingSession) {
    return <div className="session-loading">Checking your session...</div>;
  }

  return (
    <BrowserRouter>
      <Routes>

        {/* Root */}
        <Route
          path="/"
          element={<Navigate to="/dashboard" replace />}
        />

        {/* Login */}
        <Route
          path="/login"
          element={
            <Auth
              key="login"
              isAuthenticated={Boolean(user)}
              onLogin={handleLogin}
            />
          }
        />
        <Route
          path="/activate"
          element={
            <Auth
              key="activate"
              isAuthenticated={Boolean(user)}
              onLogin={handleLogin}
              initialMode="activate"
            />
          }
        />

        {/* ================================================= */}
        {/* AUTHENTICATED PAGES - ALL USE DASHBOARD LAYOUT   */}
        {/* ================================================= */}

        <Route
          element={
            user ? (
              <DashboardLayout
                role={role}
                onLogout={handleLogout}
                remainingMs={remainingMs}
              />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={<DashboardHome role={role} />}
          />
          <Route path="/security" element={<SecuritySettings />} />

          {/* Maintenance */}
          <Route path="/maintenance" element={<Maintenance />} />

          {/* Chat */}
          <Route
            path="/chat"
            element={<Chat role={role} />}
          />

          

          {/* Proposals */}
          <Route
            path="/proposals"
            element={
              role === "staff" ? (
                <Navigate to="/dashboard" replace />
              ) : role === "committee" || role === "admin" ? (
                <CommitteeDashboard
                  onLogout={handleLogout}
                  role={role}
                />
              ) : (
                <ResidentDashboard
                  onLogout={handleLogout}
                  role={role}
                />
              )
            }
          />

          {/* Bookings */}
          <Route
            path="/bookings"
            element={
              <Booking
                onLogout={handleLogout}
                role={role}
              />
            }
          />

          {/* Bill Payments */}
          <Route
            path="/bills"
            element={
              <BillPayments
                onLogout={handleLogout}
                role={role}
              />
            }
          />

          {/* Garages */}
          <Route
            path="/garages"
            element={
              <Garages
                onLogout={handleLogout}
                role={role}
              />
            }
          />

          <Route
            path="/garages/book/:garageId"
            element={
              <GarageBookingPage
                onLogout={handleLogout}
              />
            }
          />

          <Route
            path="/garages/my-bookings"
            element={
              <MyGarageBookings
                onLogout={handleLogout}
              />
            }
          />

          {/* Library */}
          <Route
            path="/books"
            element={<Books />}
          />

          <Route
            path="/books/create"
            element={<CreateBook />}
          />

          {/* Noticeboard */}
          <Route
            path="/noticeboard"
            element={<Noticeboard />}
          />

          {/* Complaints */}
          <Route
            path="/complaints"
            element={
              <Complaints
                onLogout={handleLogout}
                role={role}
              />
            }
          />

          <Route
            path="/complaints/my-flat"
            element={
              role !== "staff" ? (
                <Complaints
                  onLogout={handleLogout}
                  role={role}
                  view="my-flat"
                />
              ) : (
                <Navigate to="/complaints" replace />
              )
            }
          />

          <Route
            path="/complaints/submit"
            element={
              role !== "staff" ? (
                <ComplaintSubmit
                  onLogout={handleLogout}
                />
              ) : (
                <Navigate to="/complaints" replace />
              )
            }
          />

          {/* Building Layout */}
          <Route
            path="/building-layout"
            element={
              <BuildingLayout
                role={role}
              />
            }
          />

          {(role === "committee" || role === "admin") && (
            <Route
              path="/building-layout/manage"
              element={
                <ManageBuildingLayout
                  role={role}
                />
              }
            />
          )}

          {role === "admin" && (
            <>
              <Route
                path="/admin/accounts"
                element={<AccountManagement />}
              />
              <Route
                path="/admin/password-reset-requests"
                element={<AdminPasswordResetRequests />}
              />
            </>
          )}

          {/* Contact Directory */}
          <Route
            path="/contacts/:type?"
            element={
              <ContactDirectory role={role} />
            }
          />

          
          {/* Intercom */}
          {/*
          <Route
            path="/intercom"
            element={<Intercom />}
          />

          <Route
            path="/intercom-access"
            element={<IntercomAccess />}
          />
          */}

          {/* Flats */}
          <Route
            path="/flats"
            element={<Flats />}
          />

          {/* Househelp */}
          <Route
            path="/househelp"
            element={<HousehelpPostings />}
          />

          <Route
            path="/househelp/create"
            element={<CreateHousehelpPosting />}
          />

          {/* Family Expenses */}
          <Route
            path="/family-expenses"
            element={<FamilyExpenses />}
          />

          <Route
            path="/family-expenses/:sheetId"
            element={<FamilyExpenseSheet />}
          />

          {/* Lost & Found */}
          <Route
            path="/lost-found"
            element={<LostFound />}
          />

          <Route
            path="/lost-found/:postId"
            element={
              <LostFoundDetail
                role={role}
              />
            }
          />

          {/* Surveillance */}
          {/*
          <Route
            path="/surveillance"
            element={
              <Surveillance
                token={token}
                role={role}
              />
            }
          />
          */}

          {/* Alerts */}
          <Route
            path="/alerts"
            element={
              <Alerts
                onLogout={handleLogout}
                role={role}
              />
            }
          />

          {/* Guest Registration */}
          <Route
            path="/guest-registration"
            element={<GuestRegistration />}
          />

          {role === "staff" && (
            <Route
              path="/guest-validation"
              element={<GuestValidation />}
            />
          )}

        </Route>

        {/* Catch-all */}
        <Route
          path="*"
          element={<Navigate to="/login" replace />}
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;