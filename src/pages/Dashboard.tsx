import Hero from "../components/Impact";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, errorText, Project, Mention } from "../api";
import { useAuth } from "../auth";

type Billing = {
  plan: string; status: string;
  monthly_token_quota: number; monthly_token_used: number;
  current_period_end: string | null;
};

export default function Dashboard() {
  const { user } = useAuth();

  const { data: projects, error } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: async () => (await api.get("/projects")).data,
  });

  const { data: billing } = useQuery<Billing>({
    queryKey: ["billing"],
    queryFn: async () => (await api.get("/auth/me/billing")).data,
  });

  const { data: mentions } = useQuery<Mention[]>({
    queryKey: ["mentions"],
    queryFn: async () => (await api.get("/me/mentions")).data,
  });

  const usedPct = billing?.monthly_token_quota
    ? Math.min(100, (billing.monthly_token_used / billing.monthly_token_quota) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <Hero title={<>Welcome{user?.name ? `, ${user.name}` : ""}</>} sub={<>{user?.email}</>} />
      </div>

      {error && <p className="err">{errorText(error)}</p>}

      <div className="grid md:grid-cols-3 gap-4">
        <Stat label="Projects" value={projects?.length ?? 0} />
        <Stat label="Plan" value={billing?.plan ?? "—"} />
        <Stat
          label="Tokens used"
          value={
            billing
              ? `${billing.monthly_token_used.toLocaleString()} / ${billing.monthly_token_quota.toLocaleString()}`
              : "—"
          }
        />
      </div>

      {billing && (
        <div>
          <div className="text-xs text-slate-600 mb-1">
            Monthly token usage ({usedPct.toFixed(1)}%)
          </div>
          <div className="h-2 rounded bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#5B21F5]"
              style={{ width: `${usedPct}%` }}
            />
          </div>
          {billing.current_period_end && (
            <div className="text-xs text-slate-500 mt-1">
              Renews {new Date(billing.current_period_end).toLocaleDateString()}
            </div>
          )}
        </div>
      )}

      {mentions && mentions.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-2">Mentions</h2>
          <ul className="space-y-2">
            {mentions.slice(0, 5).map(m => (
              <li key={m.id} className="p-3 rounded card text-sm">
                <Link to={`/milestones/${m.milestone_id}`} className="font-semibold hover:underline">{m.task}</Link>
                <span className="text-xs text-slate-500"> · {m.project} · {m.author}</span>
                <p className="text-slate-600 line-clamp-2">{m.body}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Recent projects</h2>
        <Link to="/projects"
          className="px-3 py-2 btn btn-primary text-sm">
          Manage projects
        </Link>
      </div>

      <ul className="space-y-2">
        {(projects || []).slice(0, 5).map(p => (
          <li key={p.id} className="p-3 rounded card flex justify-between">
            <Link to={`/projects/${p.id}`} className="hover:underline">{p.name}</Link>
            <span className="text-xs text-slate-500">{p.status}</span>
          </li>
        ))}
        {(!projects || projects.length === 0) && (
          <li className="text-slate-500 text-sm">
            No projects yet — <Link to="/projects" className="text-violet-700">create one</Link>.
          </li>
        )}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="p-4 rounded card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold mt-1">{value}</div>
    </div>
  );
}