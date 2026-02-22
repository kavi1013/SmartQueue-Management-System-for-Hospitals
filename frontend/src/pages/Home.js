import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, queueEventsUrl } from "../api";
import "../css/style.css";

function Home() {
  const navigate = useNavigate();
  const authRole = localStorage.getItem("authRole");
  const [siteSettings, setSiteSettings] = useState({
    site_name: "SmartQueue",
    homepage_headline: "Smarter Hospital Queue Management",
    homepage_subtitle: "Skip long lines and track your token in real time.",
  });
  const [summary, setSummary] = useState({
    current_token: 0,
    patients_waiting: 0,
    estimated_wait_minutes: 0,
  });
  const [liveConnected, setLiveConnected] = useState(false);

  const loadHomeData = useCallback(async () => {
    const [summaryData, publicSettings] = await Promise.all([
      apiRequest("/queue/summary"),
      apiRequest("/settings/public"),
    ]);
    setSummary(summaryData);
    setSiteSettings((previous) => ({
      ...previous,
      ...publicSettings,
    }));
  }, []);

  useEffect(() => {
    loadHomeData();
    const eventSource = new EventSource(queueEventsUrl());

    const onQueueChange = () => {
      setLiveConnected(true);
      loadHomeData();
    };

    eventSource.onmessage = onQueueChange;
    eventSource.addEventListener("connected", onQueueChange);
    eventSource.addEventListener("token_booked", onQueueChange);
    eventSource.addEventListener("token_called", onQueueChange);
    eventSource.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      eventSource.close();
    };
  }, [loadHomeData]);

  const heroActions = useMemo(() => {
    if (!authRole) {
      return [
        { label: "Join Queue", className: "landing-btn green", action: () => navigate("/register") },
        { label: "Admin Login", className: "landing-btn red", action: () => navigate("/login") },
      ];
    }
    if (authRole === "patient") {
      return [
        { label: "Book Token", className: "landing-btn green", action: () => navigate("/book-token") },
        { label: "Queue Status", className: "landing-btn red", action: () => navigate("/queue-status") },
      ];
    }
    return [
      { label: "Admin Dashboard", className: "landing-btn red", action: () => navigate("/admin-dashboard") },
    ];
  }, [authRole, navigate]);

  return (
    <main className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero-inner">
          <div className="landing-hero-layout">
            <div className="landing-hero-content">
              <p className="landing-status">
                <span className={`live-dot ${liveConnected ? "is-on" : ""}`} />
                {liveConnected ? "Live updates connected" : "Connecting live updates..."}
              </p>
              <h1>{siteSettings.homepage_headline}</h1>
              <p className="landing-subtitle">{siteSettings.homepage_subtitle}</p>
              <div className="landing-cta-row">
                {heroActions.map((action) => (
                  <button key={action.label} className={action.className} onClick={action.action}>
                    {action.label}
                  </button>
                ))}
              </div>
            </div>

            <aside className="landing-hero-visual">
              <img
                src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSkXxVeJJ3Zkvm-BFmiyI0DDtPfSTNWNtfyyQ&s"
                alt="Smart queue illustration"
              />
              <div className="landing-live-strip">
                <p>Current Token: #{summary.current_token}</p>
                <p>Patients Waiting: {summary.patients_waiting}</p>
                <p>Estimated Delay: {summary.estimated_wait_minutes} min</p>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section className="landing-features" id="features">
        <h2>Our Features</h2>
        <div className="landing-feature-grid">
          <article className="landing-feature-card">
            <div className="feature-icon blue">RT</div>
            <h3>Real-Time Updates</h3>
            <p>Track your queue position instantly.</p>
          </article>
          <article className="landing-feature-card">
            <div className="feature-icon green">OB</div>
            <h3>Online Booking</h3>
            <p>Reserve your slot anytime, anywhere.</p>
          </article>
          <article className="landing-feature-card">
            <div className="feature-icon orange">AL</div>
            <h3>Notifications</h3>
            <p>Get alerts when your turn is near.</p>
          </article>
        </div>
      </section>

      <footer className="landing-footer" id="contact">
        <p>2026 {siteSettings.site_name}. All rights reserved.</p>
      </footer>
    </main>
  );
}

export default Home;
