import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import "../css/style.css";

const initialForm = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

function Contact() {
  const [form, setForm] = useState(initialForm);
  const [contactSettings, setContactSettings] = useState({
    support_email: "support@smartqueue.com",
    support_phone: "+1 (800) 555-0142",
    office_hours: "Monday to Saturday, 8:00 AM to 8:00 PM",
    office_address: "SmartQueue Help Center, 120 Health Ave, San Jose, CA",
    enable_contact_form: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const loadContactSettings = async () => {
      try {
        const data = await apiRequest("/settings/public");
        setContactSettings((previous) => ({
          ...previous,
          ...data,
        }));
      } catch {
        // Keep default contact details when settings are unavailable.
      }
    };
    loadContactSettings();
  }, []);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const submitContact = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await apiRequest("/contact", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setSuccessMessage(`${response.message} Ticket #${response.ticket_id}`);
      setForm(initialForm);
    } catch (submitError) {
      setError(submitError.message || "Unable to send your message right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page-shell">
      <section className="container">
        <h2>Contact Us</h2>
        <p className="subtle">
          Send us your issue or question and our team will respond as soon as possible.
        </p>

        {contactSettings.enable_contact_form ? (
        <form className="form-grid" onSubmit={submitContact}>
          <input
            name="name"
            type="text"
            placeholder="Your name"
            value={form.name}
            onChange={updateField}
            required
            minLength={2}
          />
          <input
            name="email"
            type="email"
            placeholder="Your email"
            value={form.email}
            onChange={updateField}
            required
          />
          <input
            name="phone"
            type="tel"
            placeholder="Phone (optional)"
            value={form.phone}
            onChange={updateField}
          />
          <input
            name="subject"
            type="text"
            placeholder="Subject"
            value={form.subject}
            onChange={updateField}
            required
            minLength={3}
          />
          <textarea
            className="full"
            name="message"
            placeholder="Write your message"
            value={form.message}
            onChange={updateField}
            required
            minLength={10}
          />

          <div className="button-row full">
            <button type="submit" disabled={submitting}>
              {submitting ? "Sending..." : "Send Message"}
            </button>
          </div>
        </form>
        ) : (
          <p className="subtle">Contact form is temporarily disabled. Please use email or phone support.</p>
        )}

        {error && <p className="error-text">{error}</p>}
        {successMessage && <p className="success-text">{successMessage}</p>}

        <div className="dashboard-grid">
          <article className="dashboard-box">
            <h3>Support Email</h3>
            <p>{contactSettings.support_email}</p>
          </article>
          <article className="dashboard-box">
            <h3>Phone</h3>
            <p>{contactSettings.support_phone}</p>
          </article>
          <article className="dashboard-box">
            <h3>Office Hours</h3>
            <p>{contactSettings.office_hours}</p>
          </article>
          <article className="dashboard-box">
            <h3>Address</h3>
            <p>{contactSettings.office_address}</p>
          </article>
        </div>
      </section>
    </main>
  );
}

export default Contact;
