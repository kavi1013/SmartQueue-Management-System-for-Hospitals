const API_ROOT = process.env.REACT_APP_API_ROOT || "http://127.0.0.1:8000";
const API_BASE = process.env.REACT_APP_API_BASE || `${API_ROOT}/api`;

export async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    let message = data.message || "Request failed";
    if (typeof data.detail === "string") {
      message = data.detail;
    } else if (Array.isArray(data.detail) && data.detail.length > 0) {
      const first = data.detail[0];
      const field = Array.isArray(first?.loc) ? first.loc[first.loc.length - 1] : "field";
      message = `${field}: ${first?.msg || "Invalid value"}`;
    }
    throw new Error(message);
  }
  return data;
}

export function queueEventsUrl() {
  return `${API_BASE}/queue/events`;
}
