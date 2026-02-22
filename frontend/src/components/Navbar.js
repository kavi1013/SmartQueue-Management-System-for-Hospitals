import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import "../css/style.css";

function Navbar() {
  const navigate = useNavigate();
  const authRole = localStorage.getItem("authRole");
  const isLoggedIn = Boolean(localStorage.getItem("authEmail"));
  const [siteName, setSiteName] = useState("SmartQueue");

  useEffect(() => {
    const loadBrand = async () => {
      try {
        const data = await apiRequest("/settings/public");
        if (data?.site_name) {
          setSiteName(data.site_name);
        }
      } catch {
        // Keep fallback brand name if settings are unavailable.
      }
    };
    loadBrand();
  }, []);

  const logout = () => {
    localStorage.removeItem("authName");
    localStorage.removeItem("authEmail");
    localStorage.removeItem("authRole");
    localStorage.removeItem("patientEmail");
    localStorage.removeItem("patientName");
    localStorage.removeItem("bookedToken");
    localStorage.removeItem("isAdmin");
    navigate("/login");
  };

  return (
    <nav className="main-nav">
      <div className="main-nav-inner">
        <Link to="/" className="nav-brand">{siteName}</Link>

        <div className="nav-links">
          {authRole === "admin" ? (
            <>
              <Link to="/admin-dashboard">Dashboard</Link>
              <a href="/admin-dashboard">Manage Queue</a>
              <Link to="/settings">Settings</Link>
            </>
          ) : (
            <>
              <Link to="/">Home</Link>
              {authRole === "patient" && <Link to="/dashboard">Dashboard</Link>}
              {authRole === "patient" && <Link to="/book-token">Book Token</Link>}
              {authRole === "patient" && <Link to="/queue-status">Queue Status</Link>}
              <Link to="/contact">Contact</Link>
            </>
          )}

          {!isLoggedIn && <Link to="/login">Login</Link>}
          {!isLoggedIn && <Link to="/register">Register</Link>}

        </div>

        {isLoggedIn && (
          <button type="button" className="nav-logout" onClick={logout}>
            Logout
          </button>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
