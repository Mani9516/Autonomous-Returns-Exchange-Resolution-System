import axios from "axios";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
});

// Attach JWT token automatically
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Redirect to login on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/";
    }
    return Promise.reject(err);
  }
);

// ─── Auth ──────────────────────────────────────────────────────────
export const authApi = {
  login: (username: string, password: string) =>
    api.post("/api/v1/auth/login", { username, password }),
  me: () => api.get("/api/v1/auth/me"),
};

// ─── Returns ──────────────────────────────────────────────────────
export const returnsApi = {
  submit: (data: ReturnPayload) => api.post("/api/v1/returns/submit", data),
  getStatus: (caseId: string) => api.get(`/api/v1/returns/${caseId}/status`),
  list: (status?: string) =>
    api.get("/api/v1/returns", { params: { status, limit: 50 } }),
  decide: (caseId: string, data: DecisionPayload) =>
    api.post(`/api/v1/returns/${caseId}/decision`, data),
  /** Public (demo): queue case for a human reviewer without admin login */
  requestHumanReview: (caseId: string) =>
    api.post(`/api/v1/returns/${caseId}/request-human-review`),
  uploadProof: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post("/api/v1/returns/upload-proof", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};

// ─── Policies ──────────────────────────────────────────────────────
export const policiesApi = {
  getAll: () => api.get("/api/v1/policies"),
  getByCategory: (category: string) =>
    api.get(`/api/v1/policies/${category}`),
};

// ─── Analytics ──────────────────────────────────────────────────────
export const analyticsApi = {
  summary: () => api.get("/api/v1/analytics/summary"),
};

// ─── Streaming SSE ──────────────────────────────────────────────────
export function streamCaseProcessing(
  caseId: string,
  onUpdate: (data: AgentUpdate) => void,
  onDone: () => void | Promise<void>
): EventSource {
  const source = new EventSource(
    `${API_BASE}/api/v1/returns/stream/${caseId}`
  );
  source.onmessage = (e) => {
    if (e.data === "[DONE]") {
      source.close();
      void Promise.resolve(onDone()).catch(() => {});
      return;
    }
    try {
      const parsed: AgentUpdate = JSON.parse(e.data);
      onUpdate(parsed);
    } catch {}
  };
  source.onerror = () => {
    source.close();
    void Promise.resolve(onDone()).catch(() => {});
  };
  return source;
}

// ─── Types ──────────────────────────────────────────────────────────
export interface ReturnPayload {
  order_number: string;
  customer_name: string;
  customer_email: string;
  reason: string;
  description?: string;
  proof_url?: string;
  item_value?: number;
}

export interface DecisionPayload {
  decision: string;
  reason: string;
  refund_amount?: number;
}

export interface AgentUpdate {
  case_id: string;
  agent: string;
  status: string;
  confidence?: number;
  decision?: string;
  timestamp: string;
}

export interface ReturnCase {
  case_id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  reason: string;
  description?: string;
  status: string;
  confidence_score: number;
  active_agent?: string;
  submitted_at: string;
  resolved_at?: string;
  timeline?: TimelineEvent[];
  refund_amount?: number;
  item_value?: number;
  vision_reject_reason?: string | null;
}

export interface TimelineEvent {
  event: string;
  timestamp: string;
  agent: string;
  reason?: string;
}
