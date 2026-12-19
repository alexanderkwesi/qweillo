import axios from "axios";

export const API_BASE =
  (import.meta as any).env?.VITE_API_BASE || "http://127.0.0.1:8001";

export const api = axios.create({ baseURL: API_BASE });

const TOKEN_KEY = "pm_token";
api.interceptors.request.use(cfg => {
  const tok = localStorage.getItem(TOKEN_KEY);
  if (tok) cfg.headers.Authorization = `Bearer ${tok}`;
  return cfg;
});

// auto-logout on 401 (except on auth routes)
api.interceptors.response.use(
  r => r,
  err => {
    if (err?.response?.status === 401) {
      const url: string = err.config?.url || "";
      if (!url.startsWith("/auth/")) {
        localStorage.removeItem(TOKEN_KEY);
        if (!location.pathname.startsWith("/login")) location.href = "/login";
      }
    }
    if (err?.response?.status === 402
        && String(err.response.data?.detail || "").startsWith("Subscribe")
        && !location.pathname.startsWith("/billing")) {
      location.href = "/billing";
    }
    return Promise.reject(err);
  }
);

// FastAPI returns `detail` as a string or, for validation errors, an array
export function errorText(e: any, fallback = "Something went wrong. Try again.") {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x: any) => x.msg).join(". ");
  return e?.response ? fallback : `Can't reach the server at ${API_BASE}. Check that the backend is running.`;
}

// types
export type Project = { id: number; name: string; brief: string; status: string };
export type Task = { id: number; title: string; spec: string; status: string; artifact_ref: string | null };
export type Milestone = {
  id: number; order: number; title: string; acceptance_criteria: string;
  status: string; iterations: number; forecast_cost: number; actual_cost: number;
  tasks: Task[];
};
export type ProjectDetail = Project & { milestones: Milestone[] };
export type ForecastLine = {
  milestone_id: number; title: string; forecast_cost: number;
  actual_cost: number; variance: number; status: string;
};
export type ForecastReport = {
  project_id: number; total_forecast: number; total_actual: number;
  total_variance: number; cloud_equiv_forecast: number; lines: ForecastLine[];
};

export type TeamMember = { id: number; email: string; name: string; role: string };

export type Team = { id: number; name: string; members: TeamMember[] };

export type Diagram = { id: number; name: string; type: string; content: string };

export type Sprint = { id: number; name: string; start_date: string; end_date: string; tasks: Task[] };

export type BillingInfo = {
  plan: string;
  next_billing_date: string;
  price: number;
  currency: string;
  paypal_subscription_id: string;
};

// ---- task board, comments, export, workload ----
export type Priority = "low" | "medium" | "high" | "urgent";
export type TaskStatus = "pending" | "running" | "done";

export type BoardTask = {
  id: number; title: string; spec: string; status: TaskStatus;
  milestone_id: number; milestone_title: string; milestone_order: number;
  priority: Priority; due_date: string | null; overdue: boolean; days: number;
  assignee_id: number | null; assignee: string | null; comment_count: number;
};
export type Board = {
  me: number; can_manage: boolean; tasks: BoardTask[];
  people: { user_id: number; name: string }[];
};
export type TaskComment = {
  id: number; body: string; created_at: string; author_id: number; author: string;
  mentions: { user_id: number; name: string }[]; can_delete: boolean;
};
export type Mention = {
  id: number; body: string; created_at: string; author: string; task: string;
  project_id: number; project: string; milestone_id: number;
};
export type WorkloadMember = {
  user_id: number; name: string; role: string; discipline: string;
  open_tasks: number; open_days: number; overdue: number; due_soon: number; urgent: number;
  task_titles: string[]; capacity_days: number; load_pct: number;
  state: "over" | "balanced" | "under";
};
export type WorkloadTeam = {
  id: number; name: string; my_role: string; projects: number;
  members: WorkloadMember[]; unassigned: { tasks: number; days: number };
};

export const PRIORITIES: Priority[] = ["urgent", "high", "medium", "low"];
export const STATUS_LABEL: Record<TaskStatus, string> = {
  pending: "To do", running: "In progress", done: "Done",
};

/** Download an authenticated file endpoint (export) through the browser. */
export async function downloadFile(path: string, params: Record<string, string | boolean> = {}) {
  const r = await api.get(path, { params, responseType: "blob" });
  const cd: string = r.headers["content-disposition"] || "";
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || "qweillo-export";
  const url = URL.createObjectURL(r.data);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
