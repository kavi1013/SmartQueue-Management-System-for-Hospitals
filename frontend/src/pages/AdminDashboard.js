import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, queueEventsUrl } from "../api";
import "../css/style.css";

const PAGE_SIZE = 6;

function AdminDashboard() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState([]);
  const [doctorName, setDoctorName] = useState("");
  const [bookedPatients, setBookedPatients] = useState([]);
  const [summary, setSummary] = useState({
    current_token: 0,
    patients_waiting: 0,
    estimated_wait_minutes: 0,
    tokens_served: 0,
    total_patients_today: 0,
  });
  const [notifications, setNotifications] = useState([]);
  const [query, setQuery] = useState("");
  const [activeQueueTab, setActiveQueueTab] = useState("All");
  const [analyticsRange, setAnalyticsRange] = useState("Today");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [liveConnected, setLiveConnected] = useState(false);

  const loadDoctors = async () => {
    const data = await apiRequest("/doctors/");
    setDoctors(data.doctors || []);
  };

  const loadSummary = async () => {
    const data = await apiRequest("/queue/summary");
    setSummary(data);
  };

  const loadPatients = async (pageToLoad = currentPage) => {
    const params = new URLSearchParams({
      page: String(pageToLoad),
      size: String(PAGE_SIZE),
    });
    const searchText = query.trim();
    if (searchText) {
      params.set("search", searchText);
    }
    if (activeQueueTab !== "All") {
      params.set("doctor_name", activeQueueTab);
    }

    const data = await apiRequest(`/queue/patients?${params.toString()}`);
    setBookedPatients(data.patients || []);
    setCurrentPage(data.page || 1);
    setTotalPages(data.total_pages || 1);
    setTotalRecords(data.total || 0);
  };

  const pushNotification = (message, type = "info") => {
    setNotifications((prev) => [
      { id: Date.now() + Math.random(), message, type, at: new Date() },
      ...prev.slice(0, 11),
    ]);
  };

  useEffect(() => {
    if (localStorage.getItem("authRole") !== "admin") {
      navigate("/login");
      return undefined;
    }

    const initialize = async () => {
      try {
        setLoading(true);
        setError("");
        await Promise.all([loadDoctors(), loadSummary(), loadPatients(1)]);
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setLoading(false);
      }
    };
    initialize();

    const eventSource = new EventSource(queueEventsUrl());

    const handleConnected = async () => {
      setLiveConnected(true);
      await Promise.all([loadSummary(), loadPatients(currentPage)]);
    };

    const handleBooked = async (event) => {
      setLiveConnected(true);
      const payload = JSON.parse(event.data || "{}");
      const patient = payload?.patient;
      await Promise.all([loadSummary(), loadPatients(currentPage)]);
      if (patient) {
        pushNotification(
          `Booked: #${patient.token} ${patient.patient_name} (${patient.doctor_name})`,
          "booked",
        );
      } else {
        pushNotification("New token booked by patient.", "booked");
      }
    };

    const handleCalled = async (event) => {
      setLiveConnected(true);
      const payload = JSON.parse(event.data || "{}");
      const patient = payload?.patient;
      await Promise.all([loadSummary(), loadPatients(currentPage)]);
      if (patient) {
        pushNotification(`Called: #${patient.token} ${patient.patient_name}`, "called");
      } else {
        pushNotification("A patient has been called to consultation.", "called");
      }
    };

    eventSource.onmessage = handleConnected;
    eventSource.addEventListener("connected", handleConnected);
    eventSource.addEventListener("token_booked", handleBooked);
    eventSource.addEventListener("token_called", handleCalled);
    eventSource.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      eventSource.close();
    };
  }, [navigate]);

  useEffect(() => {
    const syncPatients = async () => {
      try {
        await loadPatients(1);
      } catch (requestError) {
        setError(requestError.message);
      }
    };
    syncPatients();
  }, [query, activeQueueTab]);

  const addDoctor = async () => {
    if (!doctorName.trim()) {
      setError("Doctor name is required.");
      return;
    }
    try {
      setLoading(true);
      setError("");
      await apiRequest("/doctors/", {
        method: "POST",
        body: JSON.stringify({ name: doctorName }),
      });
      setDoctorName("");
      await loadDoctors();
      pushNotification("Doctor added successfully.", "info");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const nextToken = async () => {
    try {
      setLoading(true);
      setError("");
      await apiRequest("/queue/next", { method: "POST" });
      await Promise.all([loadSummary(), loadPatients(currentPage)]);
      pushNotification("Called next patient in queue.", "called");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const callSpecificToken = async (token) => {
    try {
      setLoading(true);
      setError("");
      await apiRequest(`/queue/call/${token}`, { method: "POST" });
      await Promise.all([loadSummary(), loadPatients(currentPage)]);
      pushNotification(`Token #${token} called successfully.`, "called");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const queueTabs = useMemo(() => {
    const topDoctors = doctors.slice(0, 4);
    return ["All", ...topDoctors];
  }, [doctors]);

  const avgWait = useMemo(() => {
    if (summary.patients_waiting === 0) {
      return 0;
    }
    return Math.max(1, Math.round(summary.estimated_wait_minutes / summary.patients_waiting));
  }, [summary.estimated_wait_minutes, summary.patients_waiting]);

  const goToPage = async (page) => {
    const safe = Math.max(1, Math.min(totalPages, page));
    try {
      await loadPatients(safe);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const paginationButtons = useMemo(() => {
    const pages = [];
    const start = Math.max(1, currentPage - 1);
    const end = Math.min(totalPages, start + 2);
    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }
    return pages;
  }, [currentPage, totalPages]);

  return (
    <main className="admin-shell">
      <section className="admin-hero admin-hero-clean">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Manage queue flow, doctors, and patient bookings in real time.</p>
        </div>
        <div className={`admin-live-pill ${liveConnected ? "online" : "offline"}`}>
          <span className="live-dot" />
          {liveConnected ? "Live Connected" : "Reconnecting..."}
        </div>
      </section>

      <section className="admin-kpi-grid">
        <article className="admin-kpi-card kpi-blue">
          <p className="admin-kpi-label">Current Token</p>
          <p className="admin-kpi-value">#{summary.current_token}</p>
        </article>
        <article className="admin-kpi-card kpi-green">
          <p className="admin-kpi-label">Waiting Patients</p>
          <p className="admin-kpi-value">{summary.patients_waiting}</p>
        </article>
        <article className="admin-kpi-card kpi-orange">
          <p className="admin-kpi-label">Served Today</p>
          <p className="admin-kpi-value">{summary.tokens_served}</p>
        </article>
        <article className="admin-kpi-card kpi-red">
          <p className="admin-kpi-label">Average Wait</p>
          <p className="admin-kpi-value">{avgWait} min</p>
        </article>
      </section>

      {error && <p className="error-text admin-error">{error}</p>}
      {loading && <p className="subtle admin-loading">Syncing queue data...</p>}

      <section className="admin-main-grid">
        <div className="admin-panel">
          <div className="admin-panel-head">
            <h3>Booked Patient Details</h3>
            <div className="admin-head-actions">
              <input
                type="text"
                placeholder="Search token, name, email, doctor"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button className="button-danger" onClick={nextToken} disabled={loading}>
                Call Next
              </button>
            </div>
          </div>

          <div className="admin-queue-tabs">
            {queueTabs.map((tab) => (
              <button
                key={tab}
                className={`admin-tab ${activeQueueTab === tab ? "active" : ""}`}
                onClick={() => setActiveQueueTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          {bookedPatients.length === 0 ? (
            <p className="subtle">No booked patients for the selected filter.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Patient</th>
                    <th>Email</th>
                    <th>Doctor</th>
                    <th>Status</th>
                    <th>Booked At</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bookedPatients.map((patient) => (
                    <tr key={patient.token}>
                      <td><strong>#{patient.token}</strong></td>
                      <td>{patient.patient_name}</td>
                      <td>{patient.email}</td>
                      <td>{patient.doctor_name}</td>
                      <td>
                        <span className={`status-pill ${patient.status}`}>{patient.status}</span>
                      </td>
                      <td>{patient.created_at ? new Date(patient.created_at).toLocaleTimeString() : "-"}</td>
                      <td>
                        {patient.status === "waiting" ? (
                          <button onClick={() => callSpecificToken(patient.token)} disabled={loading}>
                            Call Now
                          </button>
                        ) : (
                          <button className="button-secondary" disabled>
                            Called
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="admin-pagination">
            <p className="subtle">Total booked patients: {totalRecords}</p>
            <div className="admin-pagination-controls">
              <button className="button-secondary" onClick={() => goToPage(currentPage - 1)} disabled={currentPage <= 1}>
                Prev
              </button>
              {paginationButtons.map((page) => (
                <button
                  key={page}
                  className={page === currentPage ? "admin-tab active" : "admin-tab"}
                  onClick={() => goToPage(page)}
                >
                  {page}
                </button>
              ))}
              <button className="button-secondary" onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= totalPages}>
                Next
              </button>
            </div>
          </div>
        </div>

        <aside className="admin-side">
          <div className="admin-panel">
            <h3>Doctor Management</h3>
            <div className="admin-control-row">
              <input
                type="text"
                placeholder="Add doctor name"
                value={doctorName}
                onChange={(event) => setDoctorName(event.target.value)}
              />
              <button onClick={addDoctor} disabled={loading}>Add</button>
            </div>
            <div className="admin-doctors">
              {doctors.length === 0 && <p className="subtle">No doctors configured.</p>}
              {doctors.map((doc) => (
                <span key={doc} className="doctor-chip">{doc}</span>
              ))}
            </div>
          </div>

          <div className="admin-panel">
            <h3>
              Recent Notifications
              {notifications.length > 0 && <span className="admin-badge">{notifications.length}</span>}
            </h3>
            {notifications.length === 0 ? (
              <p className="subtle">No live updates yet.</p>
            ) : (
              <div className="admin-notification-list">
                {notifications.map((note) => (
                  <div className={`admin-note-row ${note.type}`} key={note.id}>
                    <p>{note.message}</p>
                    <span>{note.at.toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admin-panel">
            <h3>Queue Analytics</h3>
            <div className="admin-analytics-tabs">
              {["Today", "Week", "Month"].map((range) => (
                <button
                  key={range}
                  className={`admin-tab ${analyticsRange === range ? "active" : ""}`}
                  onClick={() => setAnalyticsRange(range)}
                >
                  {range}
                </button>
              ))}
            </div>
            <div className="admin-chart">
              <svg viewBox="0 0 360 130" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,95 C35,84 52,66 82,72 C115,80 138,95 170,87 C202,80 230,63 256,49 C285,34 324,25 360,22" />
              </svg>
              <div className="admin-chart-grid" />
            </div>
            <div className="admin-analytics-foot">
              <article>
                <p>Waiting</p>
                <strong>{summary.patients_waiting}</strong>
              </article>
              <article>
                <p>Avg Wait</p>
                <strong>{avgWait} min</strong>
              </article>
              <article>
                <p>Completed</p>
                <strong>{summary.tokens_served}</strong>
              </article>
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

export default AdminDashboard;
