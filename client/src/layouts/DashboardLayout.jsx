import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
//import {socket, registerIntercomUser} from "../services/intercomSocket";
//import IncomingIntercomCall from "../components/IncomingIntercomCall";
import AlertBanner from "../components/AlertBanner";
import ChatFab from "../components/ChatFab";

import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import API_URL from "../config/api"; //API_URL hoitese http://localhost:{.env file er port number}
                                     // so etar por /api/page_name kore dilei hobe
import { sessionFetch } from "../services/sessionFetch";

function DashboardLayout({ role, onLogout, remainingMs }) {
  const [profile, setProfile] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const response = await sessionFetch(
          `${API_URL}/api/auth/profile`
        );

        if (!response.ok) return;

        const user = await response.json();
        setProfile(user);

      } catch (error) {
        console.error("Failed to load profile:", error);
      }
    };

    loadProfile();
  }, []);

  {/*
  useEffect(() => {
    const handleIncomingCall = (call) => {
      setIncomingCall(call);
    };

    socket.on( "incoming-intercom-call", handleIncomingCall );

    return () => {
      socket.off("incoming-intercom-call", handleIncomingCall);
    };
  }, []);
  */}

  const closeMenu = () => { setMenuOpen(false); };

  return (
    <div className="app-layout nx-shell">

      <AlertBanner />
      <ChatFab />

    {/*
      {role !== "staff" && incomingCall && (
        <IncomingIntercomCall 
          call = {incomingCall}
          onClose={() => setIncomingCall(null)}
        />
      )}
    */}
    
      <Navbar
        profile={profile}
        onLogout={onLogout}
        onMenuClick={() => setMenuOpen(true)}
      />

      <div
        className={remainingMs < 5 * 60_000 ? "session-countdown warning" : "session-countdown"}
        role="timer"
        aria-live="off"
      >
        Session expires in
        {" "}
        {String(Math.floor(remainingMs / 60_000)).padStart(2, "0")}:
        {String(Math.floor((remainingMs % 60_000) / 1000)).padStart(2, "0")}
      </div>

      <Sidebar
        open={menuOpen}
        role={role}
        onClose={closeMenu}
      />

      <main className="app-content">
        <Outlet />
      </main>
    </div>
  );

}

export default DashboardLayout;