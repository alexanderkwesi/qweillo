import Hero from "../components/Impact";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, errorText, WorkloadMember, WorkloadTeam } from "../api";

const STATE: Record<WorkloadMember["state"], { label: string; chip: string; bar: string }> = {
  over: { label: "Over capacity", chip: "bg-red-100 text-red-700", bar: "bg-red-500" },
  balanced: { label: "Balanced", chip: "bg-emerald-100 text-emerald-700", bar: "bg-[#5B21F5]" },
  under: { label: "Available", chip: "bg-sky-100 text-sky-700", bar: "bg-sky-400" },
};

export default function Workload() {
  const [capacity, setCapacity] = useState(10);
  const [teamId, setTeamId] = useState<string>("all");
  const cap = Math.min(Math.max(capacity || 1, 1), 200);

  const { data, error, isLoading } = useQuery<{ capacity_days: number; teams: WorkloadTeam[] }>({
    queryKey: ["workload", cap],
    queryFn: async () => (await api.get("/workload", { params: { capacity_days: cap } })).data,
    staleTime: 10_000,
  });

  const teams = (data?.teams ?? []).filter(t => teamId === "all" || t.id === Number(teamId));
  const over = teams.flatMap(t => t.members.filter(m => m.state === "over").map(m => ({ ...m, team: t.name })));
  const free = teams.flatMap(t => t.members.filter(m => m.state === "under").map(m => ({ ...m, team: t.name })));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full">
          <Hero title={<>Workload</>} sub={<>Open work per person across each team's linked projects.</>} />
        </div>
        {(data?.teams.length ?? 0) > 1 && (
          <label className="text-sm">Team<br />
            <select className="p-2 rounded input" value={teamId} onChange={e => setTeamId(e.target.value)}>
              <option value="all">All teams</option>
              {data!.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
        <label className="text-sm">Capacity (days of open work)<br />
          <input type="number" min={1} max={200} className="p-2 rounded input w-28" value={capacity}
            onChange={e => setCapacity(Number(e.target.value))} />
        </label>
      </div>

      {error && <p className="err">{errorText(error)}</p>}
      {isLoading && <div className="text-slate-500">Loading…</div>}

      {over.length > 0 && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          <b>{over.length === 1 ? "1 person is" : `${over.length} people are`} over capacity:</b>{" "}
          {over.map(m => `${m.name} (${m.open_days}d of ${m.capacity_days}d)`).join(", ")}.
          {free.length > 0 && <> Teammates with room: {free.map(m => m.name).join(", ")}.</>}
        </div>
      )}

      {data && data.teams.length === 0 && (
        <div className="p-6 rounded card text-sm text-slate-600">
          You're not on a team yet. <Link to="/teams" className="text-violet-700 font-semibold">Create a team</Link>,
          link it to a project and assign tasks to see workload here.
        </div>
      )}

      {teams.map(t => (
        <section key={t.id}>
          <div className="flex items-baseline gap-3 mb-2">
            <h2 className="text-lg font-semibold">{t.name}</h2>
            <span className="text-xs text-slate-500">{t.projects} linked project{t.projects === 1 ? "" : "s"}</span>
          </div>
          <div className="card rounded overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>{["Member", "Load", "Open tasks", "High / urgent", "Overdue", "Due in 7 days", "Status"].map(h =>
                  <th key={h} className="p-3 font-medium whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody>
                {t.members.map(m => {
                  const st = STATE[m.state];
                  return (
                    <tr key={m.user_id} className="border-t border-slate-100 align-top">
                      <td className="p-3">
                        <b>{m.name}</b>
                        <div className="text-xs text-slate-500">{m.discipline}</div>
                      </td>
                      <td className="p-3 min-w-[12rem]">
                        <div className="h-2 rounded bg-slate-100 overflow-hidden"
                          role="progressbar" aria-valuemin={0} aria-valuemax={100}
                          aria-valuenow={Math.min(m.load_pct, 100)} aria-label={`${m.name} load`}>
                          <div className={`h-full ${st.bar}`} style={{ width: `${Math.min(m.load_pct, 100)}%` }} />
                        </div>
                        <div className="text-xs text-slate-500 mt-1">{m.open_days}d of {m.capacity_days}d · {m.load_pct}%</div>
                      </td>
                      <td className="p-3" title={m.task_titles.join("\n")}>{m.open_tasks}</td>
                      <td className="p-3">{m.urgent}</td>
                      <td className={`p-3 ${m.overdue ? "text-red-600 font-semibold" : ""}`}>{m.overdue}</td>
                      <td className="p-3">{m.due_soon}</td>
                      <td className="p-3"><span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${st.chip}`}>{st.label}</span></td>
                    </tr>
                  );
                })}
                <tr className="border-t border-slate-100 bg-slate-50/60">
                  <td className="p-3 text-slate-600" colSpan={2}><b>Unassigned</b></td>
                  <td className="p-3">{t.unassigned.tasks}</td>
                  <td className="p-3 text-slate-500" colSpan={4}>{t.unassigned.days}d of open work nobody owns yet</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="text-xs text-slate-500">
        Days come from each task's schedule estimate (2 days by default, editable on the Gantt). Under 40% of capacity counts as available.
      </p>
    </div>
  );
}
