import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import "../css/style.css";

function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "Male",
    mobile: "",
    email: "",
    password: "",
    role: "patient",
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const onChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const onRegister = async () => {
    setError("");
    setMessage("");
    if (!form.name || !form.email || !form.password) {
      setError("Name, email and password are required.");
      return;
    }

    let payload = {
      name: form.name,
      email: form.email,
      password: form.password,
      role: form.role,
    };

    if (form.role === "patient") {
      const parsedAge = Number.parseInt(form.age, 10);
      if (!Number.isInteger(parsedAge) || parsedAge <= 0) {
        setError("Age must be a valid positive number.");
        return;
      }
      if (!form.mobile || !form.gender) {
        setError("Mobile and gender are required for patient registration.");
        return;
      }
      payload = { ...payload, age: parsedAge, gender: form.gender, mobile: form.mobile };
    }

    try {
      setLoading(true);
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setMessage("Registration successful. You can login now.");
      setTimeout(() => navigate("/"), 900);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="container auth-card">
        <h2>Register</h2>
        <p className="subtle">Create patient or admin account from one registration page.</p>

        <div className="role-switch">
          <button
            type="button"
            className={`role-chip ${form.role === "patient" ? "active" : ""}`}
            onClick={() => onChange("role", "patient")}
          >
            Patient
          </button>
          <button
            type="button"
            className={`role-chip ${form.role === "admin" ? "active" : ""}`}
            onClick={() => onChange("role", "admin")}
          >
            Admin
          </button>
        </div>

        <div className="form-grid">
          <input placeholder="Name" value={form.name} onChange={(event) => onChange("name", event.target.value)} />
          <input
            placeholder="Email"
            value={form.email}
            onChange={(event) => onChange("email", event.target.value)}
          />
          <input
            className="full"
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(event) => onChange("password", event.target.value)}
          />

          {form.role === "patient" && (
            <>
              <input
                placeholder="Age"
                type="number"
                min="1"
                value={form.age}
                onChange={(event) => onChange("age", event.target.value)}
              />
              <select value={form.gender} onChange={(event) => onChange("gender", event.target.value)}>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
              <input
                className="full"
                placeholder="Mobile Number"
                value={form.mobile}
                onChange={(event) => onChange("mobile", event.target.value)}
              />
            </>
          )}
        </div>

        <div className="button-row">
          <button onClick={onRegister} disabled={loading}>
            {loading ? "Creating..." : "Register"}
          </button>
          <button className="button-secondary" onClick={() => navigate("/login")} disabled={loading}>
            Go to Login
          </button>
        </div>

        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}
      </div>
    </div>
  );
}

export default Register;
