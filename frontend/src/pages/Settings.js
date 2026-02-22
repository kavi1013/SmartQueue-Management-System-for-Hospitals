import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import "../css/style.css";

const defaultWebsite = {
  site_name: "SmartQueue",
  support_email: "support@smartqueue.com",
  support_phone: "+1 (800) 555-0142",
  office_hours: "Monday to Saturday, 8:00 AM to 8:00 PM",
  office_address: "SmartQueue Help Center, 120 Health Ave, San Jose, CA",
  homepage_headline: "Smarter Hospital Queue Management",
  homepage_subtitle: "Skip long lines and track your token in real time.",
  enable_contact_form: true,
};

function Settings() {
  const navigate = useNavigate();
  const [minutesPerPatient, setMinutesPerPatient] = useState(5);
  const [website, setWebsite] = useState(defaultWebsite);
  const [loading, setLoading] = useState(true);
  const [savingQueue, setSavingQueue] = useState(false);
  const [savingWebsite, setSavingWebsite] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (localStorage.getItem("authRole") !== "admin") {
      navigate("/login");
      return;
    }

    const loadSettings = async () => {
      try {
        setLoading(true);
        setError("");
        const [queueData, websiteData] = await Promise.all([
          apiRequest("/settings/queue"),
          apiRequest("/settings/website"),
        ]);
        setMinutesPerPatient(queueData.minutes_per_patient ?? 5);
        setWebsite({ ...defaultWebsite, ...websiteData });
      } catch (requestError) {
        setError(requestError.message || "Unable to load settings.");
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, [navigate]);

  const saveQueueSettings = async (event) => {
    event.preventDefault();
    setSavingQueue(true);
    setError("");
    setSuccessMessage("");

    try {
      const payload = { minutes_per_patient: Number(minutesPerPatient) };
      const data = await apiRequest("/settings/queue", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setSuccessMessage(data.message || "Queue settings saved.");
    } catch (requestError) {
      setError(requestError.message || "Unable to save settings.");
    } finally {
      setSavingQueue(false);
    }
  };

  const updateWebsiteField = (event) => {
    const { name, type, checked, value } = event.target;
    setWebsite((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const saveWebsiteSettings = async (event) => {
    event.preventDefault();
    setSavingWebsite(true);
    setError("");
    setSuccessMessage("");

    try {
      const data = await apiRequest("/settings/website", {
        method: "PUT",
        body: JSON.stringify(website),
      });
      setSuccessMessage(data.message || "Website settings saved.");
    } catch (requestError) {
      setError(requestError.message || "Unable to save settings.");
    } finally {
      setSavingWebsite(false);
    }
  };

  return (
    <main className="page-shell">
      <section className="container settings-shell">
        <header className="settings-header">
          <div>
            <h2>Settings</h2>
            <p className="subtle">Configure queue behavior used across patient and admin views.</p>
          </div>
          <span className="settings-pill">Admin Only</span>
        </header>

        {loading ? (
          <p className="subtle">Loading settings...</p>
        ) : (
          <div className="settings-grid">
            <form className="settings-form settings-card" onSubmit={saveQueueSettings}>
              <h3>Queue Settings</h3>
              <label htmlFor="minutes_per_patient">Minutes Per Patient</label>
              <input
                id="minutes_per_patient"
                name="minutes_per_patient"
                type="number"
                min="1"
                max="60"
                value={minutesPerPatient}
                onChange={(event) => setMinutesPerPatient(event.target.value)}
                required
              />
              <p className="subtle settings-note">
                This value controls estimated wait time in queue status, homepage summary, and admin dashboard.
              </p>
              <div className="button-row">
                <button type="submit" disabled={savingQueue}>
                  {savingQueue ? "Saving..." : "Save Queue Settings"}
                </button>
              </div>
            </form>

            <form className="settings-form settings-card" onSubmit={saveWebsiteSettings}>
              <h3>Website Settings</h3>
              <div className="form-grid">
                <input
                  name="site_name"
                  type="text"
                  placeholder="Website name"
                  value={website.site_name}
                  onChange={updateWebsiteField}
                  required
                  minLength={2}
                />
                <input
                  name="support_email"
                  type="email"
                  placeholder="Support email"
                  value={website.support_email}
                  onChange={updateWebsiteField}
                  required
                />
                <input
                  name="support_phone"
                  type="text"
                  placeholder="Support phone"
                  value={website.support_phone}
                  onChange={updateWebsiteField}
                  required
                />
                <input
                  name="office_hours"
                  type="text"
                  placeholder="Office hours"
                  value={website.office_hours}
                  onChange={updateWebsiteField}
                  required
                />
                <input
                  className="full"
                  name="homepage_headline"
                  type="text"
                  placeholder="Homepage headline"
                  value={website.homepage_headline}
                  onChange={updateWebsiteField}
                  required
                />
                <input
                  className="full"
                  name="homepage_subtitle"
                  type="text"
                  placeholder="Homepage subtitle"
                  value={website.homepage_subtitle}
                  onChange={updateWebsiteField}
                  required
                />
                <textarea
                  className="full"
                  name="office_address"
                  placeholder="Office address"
                  value={website.office_address}
                  onChange={updateWebsiteField}
                  required
                />
                <label className="settings-checkbox full" htmlFor="enable_contact_form">
                  <input
                    id="enable_contact_form"
                    name="enable_contact_form"
                    type="checkbox"
                    checked={website.enable_contact_form}
                    onChange={updateWebsiteField}
                  />
                  Enable contact form submissions
                </label>
              </div>
              <div className="button-row">
                <button type="submit" disabled={savingWebsite}>
                  {savingWebsite ? "Saving..." : "Save Website Settings"}
                </button>
              </div>
            </form>
          </div>
        )}

        {error && <p className="error-text">{error}</p>}
        {successMessage && <p className="success-text">{successMessage}</p>}
      </section>
    </main>
  );
}

export default Settings;
