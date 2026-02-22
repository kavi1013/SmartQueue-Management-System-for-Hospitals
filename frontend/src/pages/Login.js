import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import "../css/style.css";

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("patient");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onLogin = async () => {
    setError("");
    if (!email || !password) {
      setError("Email and password are required.");
      return;
    }

    try {
      setLoading(true);
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, role }),
      });

      localStorage.setItem("authName", data.user.name);
      localStorage.setItem("authEmail", data.user.email);
      localStorage.setItem("authRole", data.user.role);
      localStorage.setItem("isAdmin", String(data.user.role === "admin"));
      if (data.user.role !== "patient") {
        localStorage.removeItem("bookedToken");
      }
      navigate("/");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="container auth-card">
        <h2>Login</h2>
        <p className="subtle">One login page for both patients and admins.</p>

        <div className="role-switch">
          <button
            type="button"
            className={`role-chip ${role === "patient" ? "active" : ""}`}
            onClick={() => setRole("patient")}
          >
            Patient
          </button>
          <button
            type="button"
            className={`role-chip ${role === "admin" ? "active" : ""}`}
            onClick={() => setRole("admin")}
          >
            Admin
          </button>
        </div>

        <div className="form-grid">
          <input
            className="full"
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <input
            className="full"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <div className="button-row">
          <button onClick={onLogin} disabled={loading}>{loading ? "Logging in..." : "Login"}</button>
          <button className="button-secondary" onClick={() => navigate("/register")} disabled={loading}>
            Need Account?
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}

export default Login;
