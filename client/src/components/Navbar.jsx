import { useState } from "react";
import { useLocation } from "react-router-dom";

function Navbar({ profile, onLogout, onMenuClick }) {
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);

  const pageNames = {
    "/dashboard": "Dashboard",
    "/chat": "Community Chat",
    "/proposals": "Proposals",
    "/bookings": "Bookings",
    "/garages": "Garages",
    "/garages/book": "Book Garage",
    "/garages/my-bookings": "My Garage Bookings",
    "/books": "Library",
    "/books/create": "Create Book",
    "/noticeboard": "Noticeboard",
    "/complaints": "Complaints",
    "/complaints/submit": "Submit Complaint",
    "/complaints/my-flat": "Complaints Against My Flat",
    
    "/building-layout": "Building Layout",
    "/building-layout/manage": "Manage Building Layout",
    "/admin/accounts": "Account Management",
    "/admin/password-reset-requests": "Password Reset Requests",
    
    "/family-expenses": "Family Expenses",
    "/lost-found": "Lost & Found",
    "/contacts": "Contact Directory",
    "/flats": "Flats",
    "/househelp": "Househelp Postings",
    "/maintenance": "Maintenance",
  };
  {/*"/intercom": "Intercom",*/}
  {/*"/intercom-access": "Intercom Management",*/}
  // an exact match wins, otherwise fall back to the longest matching prefix so
  // pages with an id in the url (e.g. /family-expenses/<id>) still get a name
  const matchPageName = (path) => {
    if (pageNames[path]) return pageNames[path];

    const prefix = Object.keys(pageNames)
      .filter((key) => path.startsWith(`${key}/`))
      .sort((a, b) => b.length - a.length)[0];

    return prefix ? pageNames[prefix] : "NEER";
  };

  const pageName = matchPageName(location.pathname);
  const username = profile?.username || "User";
  const initials = username
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  const roleLabel = profile?.role
    ? `${profile.role.charAt(0).toUpperCase()}${profile.role.slice(1)}`
    : "Account";

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="menu-button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          ☰
        </button>

        <div className="navbar-brand">NEER</div>

        <div className="navbar-page">{pageName}</div>
      </div>

      <div className="navbar-right">
        <div className="profile-menu">
          <button
            type="button"
            className="profile-trigger"
            aria-expanded={profileOpen}
            aria-controls="navbar-profile-dropdown"
            aria-label={`Account menu for ${username}`}
            onClick={() => setProfileOpen((open) => !open)}
          >
            <span className="profile-avatar" aria-hidden="true">
              {initials || "U"}
            </span>
            <span className="profile-trigger-copy">
              <span className="navbar-username">{username}</span>
              <span className="profile-trigger-meta">
                {profile?.flatNumber
                  ? `${roleLabel} · Flat ${profile.flatNumber}`
                  : roleLabel}
              </span>
            </span>
            <span className="profile-chevron" aria-hidden="true">⌄</span>
          </button>

          {profileOpen && (
            <section
              className="profile-dropdown"
              id="navbar-profile-dropdown"
              aria-label="Account profile"
            >
              <div className="profile-dropdown-heading">
                <span className="profile-avatar profile-dropdown-avatar" aria-hidden="true">
                  {initials || "U"}
                </span>
                <div className="profile-dropdown-identity">
                  <strong>{username}</strong>
                  <span className="profile-role-badge">{roleLabel}</span>
                </div>
              </div>
              <dl className="profile-details">
                <div>
                  <dt>Email</dt>
                  <dd>{profile?.email || "Not available"}</dd>
                </div>
                <div>
                  <dt>Flat</dt>
                  <dd>{profile?.flatNumber || "Not assigned"}</dd>
                </div>
                <div>
                  <dt>Two-factor authentication</dt>
                  <dd className={profile?.totpEnabled ? "profile-security-active" : ""}>
                    {profile?.totpEnabled ? "Enabled" : "Not enabled"}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                className="profile-logout"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
              >
                Sign out
              </button>
            </section>
          )}
        </div>
      </div>
    </header>
  );
}

export default Navbar;