import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, queueEventsUrl } from "../api";
import "../css/style.css";

function QueueStatus() {
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);

  const resolveToken = useCallback(async () => {
    const storedToken = localStorage.getItem("bookedToken");
    if (storedToken) {
      return storedToken;
    }

    const email = localStorage.getItem("authEmail");
    if (!email) {
      return null;
    }

    try {
      const latest = await apiRequest(`/queue/latest?email=${encodeURIComponent(email)}`);
      const recoveredToken = String(latest.your_token);
      localStorage.setItem("bookedToken", recoveredToken);
      return recoveredToken;
    } catch {
      return null;
    }
  }, []);

  const loadStatus = useCallback(async () => {
    const token = await resolveToken();
    if (!token) {
      setError("No token booked yet.");
      return;
    }
    try {
      setError("");
      const [data, summaryData] = await Promise.all([
        apiRequest(`/queue/status/${token}`),
        apiRequest("/queue/summary"),
      ]);
      setStatus(data);
      setSummary(summaryData);
      setLastSyncedAt(new Date());
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [resolveToken]);

  useEffect(() => {
    if (localStorage.getItem("authRole") !== "patient") {
      navigate("/login");
      return undefined;
    }
    loadStatus();

    const eventSource = new EventSource(queueEventsUrl());
    const refresh = () => loadStatus();
    eventSource.onopen = () => {
      setLiveConnected(true);
      refresh();
    };
    eventSource.onerror = () => {
      setLiveConnected(false);
    };
    eventSource.onmessage = refresh;
    eventSource.addEventListener("connected", refresh);
    eventSource.addEventListener("token_booked", refresh);
    eventSource.addEventListener("token_called", refresh);

    const intervalId = setInterval(refresh, 15000);

    return () => {
      eventSource.close();
      clearInterval(intervalId);
    };
  }, [loadStatus, navigate]);

  const yourToken = Number(status?.your_token || 0);
  const currentToken = Number(status?.current_token || 0);
  const waitingAhead = yourToken > 0 ? Math.max(0, yourToken - currentToken - 1) : 0;
  const progressPercent = yourToken > 0 ? Math.min(100, Math.round((currentToken / yourToken) * 100)) : 0;
  const queueStatus = status?.status || (currentToken >= yourToken && yourToken > 0 ? "called" : "waiting");
  const doctorName = status?.doctor_name || "TBA";
  const waitMinutes = status?.estimated_wait_minutes ?? waitingAhead * 5;
  const totalBooked = summary?.total_patients_today ?? 0;
  const totalCalled = summary?.tokens_served ?? 0;
  const waitingNow = summary?.patients_waiting ?? 0;

  return (
    <div className="page-shell queue-shell">
      <div className="container queue-container">
        <div className="queue-header">
          <div>
            <h2>Queue Status</h2>
            <p className="subtle">Live patient board updates automatically when tokens move.</p>
          </div>
          <div className={`live-chip ${liveConnected ? "online" : "offline"}`}>
            <span className={`live-dot ${liveConnected ? "is-on" : "is-off"}`} />
            {liveConnected ? "LIVE" : "OFFLINE"}
          </div>
        </div>

        {error ? (
          <div className="queue-error-card">
            <p className="error-text">{error}</p>
            <div className="button-row">
              <button className="button-secondary" onClick={loadStatus}>
                Retry
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="queue-top-grid">
              <div className="queue-card token-highlight">
                <p className="queue-label">Your Token</p>
                <p className="queue-number">{status?.your_token ?? "-"}</p>
                <span className={`status-pill ${queueStatus}`}>{queueStatus}</span>
              </div>

              <div className="queue-card">
                <p className="queue-label">Current Serving</p>
                <p className="queue-number">{status?.current_token ?? 0}</p>
                <p className="subtle">Doctor: {doctorName}</p>
              </div>

              <div className="queue-card queue-progress-card">
                <p className="queue-label">Queue Progress</p>
                <div
                  className="queue-progress-ring"
                  style={{ "--progress": `${progressPercent}%` }}
                >
                  <span>{progressPercent}%</span>
                </div>
              </div>
            </div>

            <div className="queue-bottom-grid">
              <div className="queue-card">
                <p className="queue-label">Estimated Wait</p>
                <p className="queue-stat">{waitMinutes} minutes</p>
                <p className="subtle">Patients ahead: {waitingAhead}</p>
              </div>

              <div className="queue-card">
                <p className="queue-label">Journey Snapshot</p>
                <div className="queue-steps">
                  <div className="queue-step done">Booked Today: {totalBooked}</div>
                  <div className="queue-step active">Waiting Now: {waitingNow}</div>
                  <div className={`queue-step ${queueStatus === "called" ? "done" : ""}`}>
                    Called Today: {totalCalled}
                  </div>
                </div>
              </div>
            </div>

            <p className="queue-sync-time">
              Last synced: {lastSyncedAt ? lastSyncedAt.toLocaleTimeString() : "--:--"}
            </p>
          </>
        )}

        <div className="button-row">
          <button className="button-secondary" onClick={loadStatus}>
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}

export default QueueStatus;
