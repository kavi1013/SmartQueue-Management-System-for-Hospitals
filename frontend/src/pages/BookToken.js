import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import "../css/style.css";

function BookToken() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState([]);
  const [doctorName, setDoctorName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const loadDoctors = async () => {
      try {
        const data = await apiRequest("/doctors/");
        setDoctors(data.doctors || []);
      } catch (requestError) {
        setError(requestError.message);
      }
    };
    loadDoctors();
  }, []);

  const onConfirm = async () => {
    setError("");
    setMessage("");
    const email = localStorage.getItem("authEmail");
    const role = localStorage.getItem("authRole");
    if (role !== "patient") {
      navigate("/login");
      return;
    }
    if (!email) {
      navigate("/login");
      return;
    }
    if (!doctorName) {
      setError("Please select a doctor.");
      return;
    }

    try {
      setLoading(true);
      const data = await apiRequest("/queue/book", {
        method: "POST",
        body: JSON.stringify({ email, doctor_name: doctorName }),
      });
      localStorage.setItem("bookedToken", String(data.token));
      setMessage(`Token ${data.token} booked with ${doctorName}. Redirecting...`);
      setTimeout(() => navigate("/queue-status"), 900);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="container">
        <h2>Book Token</h2>
        <p className="subtle">Choose doctor and receive queue token immediately.</p>

        <div className="form-grid">
          <select className="full" value={doctorName} onChange={(e) => setDoctorName(e.target.value)}>
            <option value="">Select Doctor</option>
            {doctors.map((doctor) => (
              <option key={doctor} value={doctor}>
                {doctor}
              </option>
            ))}
          </select>
        </div>

        <div className="button-row">
          <button onClick={onConfirm} disabled={loading}>
            {loading ? "Booking..." : "Confirm Token"}
          </button>
          <button className="button-secondary" onClick={() => navigate("/queue-status")} disabled={loading}>
            Queue Status
          </button>
        </div>

        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}
      </div>
    </div>
  );
}

export default BookToken;
