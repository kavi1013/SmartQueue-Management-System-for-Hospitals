import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, queueEventsUrl } from "../api";
import "../css/style.css";

function PatientDashboard() {
  const navigate = useNavigate();
  const authRole = localStorage.getItem("authRole");
  const patientName = localStorage.getItem("authName");
  const patientEmail = localStorage.getItem("authEmail");
  const bookedToken = localStorage.getItem("bookedToken");
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authRole !== "patient") {
      navigate("/login");
    }
  }, [authRole, navigate]);

  const welcomeName = useMemo(() => patientName || "Patient", [patientName]);

  const resolveToken = useCallback(async () => {
    if (bookedToken) {
      return bookedToken;
    }

    if (!patientEmail) {
      return null;
    }

    try {
      const latest = await apiRequest(`/queue/latest?email=${encodeURIComponent(patientEmail)}`);
      const recoveredToken = String(latest.your_token);
      localStorage.setItem("bookedToken", recoveredToken);
      return recoveredToken;
    } catch {
      return null;
    }
  }, [bookedToken, patientEmail]);

  const loadSnapshot = useCallback(async () => {
    try {
      setError("");
      const token = await resolveToken();
      const summaryPromise = apiRequest("/queue/summary");
      const statusPromise = token ? apiRequest(`/queue/status/${token}`) : Promise.resolve(null);
      const [summaryData, statusData] = await Promise.all([summaryPromise, statusPromise]);
      setSummary(summaryData);
      setStatus(statusData);
      setLastSyncedAt(new Date());
    } catch (requestError) {
      setError(requestError.message || "Unable to load dashboard.");
    }
  }, [resolveToken]);

  useEffect(() => {
    if (authRole !== "patient") {
      return undefined;
    }
    loadSnapshot();

    const eventSource = new EventSource(queueEventsUrl());
    eventSource.onopen = () => {
      setLiveConnected(true);
      loadSnapshot();
    };
    eventSource.onerror = () => {
      setLiveConnected(false);
    };
    eventSource.onmessage = loadSnapshot;
    eventSource.addEventListener("connected", loadSnapshot);
    eventSource.addEventListener("token_booked", loadSnapshot);
    eventSource.addEventListener("token_called", loadSnapshot);

    const intervalId = setInterval(loadSnapshot, 20000);

    return () => {
      eventSource.close();
      clearInterval(intervalId);
    };
  }, [authRole, loadSnapshot]);

  const yourToken = status?.your_token ?? bookedToken ?? "-";
  const currentToken = summary?.current_token ?? 0;
  const waitingNow = summary?.patients_waiting ?? 0;
  const tokensServed = summary?.tokens_served ?? 0;
  const minutesPerPatient = status?.minutes_per_patient ?? summary?.minutes_per_patient ?? 5;
  const waitingAhead =
    status?.your_token && status?.current_token != null
      ? Math.max(0, status.your_token - status.current_token - 1)
      : 0;
  const estimatedWait =
    status?.estimated_wait_minutes ?? (Number(waitingAhead) * Number(minutesPerPatient));

  return (
    <div className="page-shell">
      <div className="container patient-dashboard">
        <header className="patient-header">
          <div>
            <p className="hero-eyebrow">Patient Portal</p>
            <h2>{welcomeName} Dashboard</h2>
            <p className="subtle">Signed in as: {patientEmail || "Not logged in"}</p>
          </div>
          <div className={`live-chip ${liveConnected ? "online" : "offline"}`}>
            <span className={`live-dot ${liveConnected ? "is-on" : "is-off"}`} />
            {liveConnected ? "LIVE" : "OFFLINE"}
          </div>
        </header>

        {error && <p className="error-text">{error}</p>}

        <div className="patient-layout">
          <section className="patient-left">
            <div className="patient-spotlight">
              <div>
                <p className="queue-label">Now Serving</p>
                <p className="patient-spotlight-value">{currentToken}</p>
                <p className="subtle">Token number being served now</p>
              </div>
              <div>
                <p className="queue-label">Your Token</p>
                <p className="patient-spotlight-value">{yourToken}</p>
                <p className="subtle">Your booked token number</p>
              </div>
            </div>

            <div className="patient-metrics">
              <article>
                <p className="queue-label">Waiting Now (Patients)</p>
                <p className="queue-stat">{waitingNow}</p>
              </article>
              <article>
                <p className="queue-label">Estimated Wait (Minutes)</p>
                <p className="queue-stat">{estimatedWait} min</p>
              </article>
              <article>
                <p className="queue-label">Patients Ahead of You</p>
                <p className="queue-stat">{waitingAhead}</p>
              </article>
              <article>
                <p className="queue-label">Called Today (Served)</p>
                <p className="queue-stat">{tokensServed}</p>
              </article>
            </div>

            <div className="patient-card">
              <h3>Quick Actions</h3>
              <p className="subtle">Start or track your visit instantly.</p>
              <div className="patient-actions">
                <button onClick={() => navigate("/book-token")}>Book Token</button>
                <button className="button-secondary" onClick={() => navigate("/queue-status")}>
                  View Queue Status
                </button>
                <button className="button-secondary" onClick={() => navigate("/contact")}>
                  Contact Desk
                </button>
              </div>
            </div>
          </section>

          <aside className="patient-right">
            <div className="patient-card">
              <h3>Your Queue Status</h3>
              <div className="patient-activity">
                <div>
                  <p className="queue-label">Status</p>
                  <p className={`status-pill ${status?.status || "waiting"}`}>
                    {status?.status || "waiting"}
                  </p>
                </div>
                <div>
                  <p className="queue-label">Assigned Doctor</p>
                  <p className="queue-stat">{status?.doctor_name || "TBA"}</p>
                </div>
              </div>
              <p className="subtle patient-meta">
                Last updated: {lastSyncedAt ? lastSyncedAt.toLocaleTimeString() : "--:--"}
              </p>
              <div className="button-row">
                <button className="button-secondary" onClick={loadSnapshot}>
                  Refresh
                </button>
              </div>
            </div>

            <div className="patient-card patient-feed">
              <h3>Queue Summary</h3>
              <div className="patient-feed-list">
                <div>
                  <p className="queue-label">Total Booked Today</p>
                  <p className="queue-stat">{summary?.total_patients_today ?? 0}</p>
                </div>
                <div>
                  <p className="queue-label">Waiting Now</p>
                  <p className="queue-stat">{waitingNow}</p>
                </div>
                <div>
                  <p className="queue-label">Called Today</p>
                  <p className="queue-stat">{tokensServed}</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default PatientDashboard;
