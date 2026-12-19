import Hero from "../components/Impact";
import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, errorText } from "../api";

export default function Sprints() {
  const pid = Number(useParams().id);
  const [form, setForm] = useState({ weeks: 2, capacity: 10, start: new Date().toISOString().slice(0, 10) });
  const q = useQuery({ queryKey: ["sprints", pid], queryFn: async () => (await api.get(`/projects/${pid}/analysis/sprints`)).data });
  const gen = useMutation({ mutationFn: () => api.post(`/projects/${pid}/sprints`, form), onSuccess: () => q.refetch() });
  const project = useQuery({ queryKey: ["project", pid], queryFn: async () => (await api.get(`/projects/${pid}`)).data });
  const done = new Set(project.data?.milestones.flatMap((m: any) => m.tasks).filter((t: any) => t.status === "done").map((t: any) => t.id));
  const sprints = q.data?.data?.sprints;

  return (
    <div className="space-y-4">
      <Link to={`/projects/${pid}`} className="text-sm text-violet-700">← back to project</Link>
      <Hero title={<>DevOps sprints</>} />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>Start<input type="date" className="block p-2 rounded input" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></label>
        <label>Weeks each<input type="number" min={1} max={6} className="block w-24 p-2 rounded input" value={form.weeks} onChange={e => setForm({ ...form, weeks: Number(e.target.value) })} /></label>
        <label>Capacity (task-days)<input type="number" min={1} className="block w-32 p-2 rounded input" value={form.capacity} onChange={e => setForm({ ...form, capacity: Number(e.target.value) })} /></label>
        <button className="px-3 py-2 btn btn-primary" disabled={gen.isPending || !form.start} onClick={() => gen.mutate()}>
          {gen.isPending ? "Generating…" : sprints ? "Regenerate" : "Generate sprints"}
        </button>
      </div>
      {(q.error || gen.error) && <p className="err">{errorText(q.error || gen.error)}</p>}
      {sprints?.map((s: any, i: number) => (
        <section key={i} className="card rounded p-4">
          <h2 className="font-semibold">Sprint {i + 1} · {s.start} to {s.end}</h2>
          <p className="text-sm text-slate-600">{s.goal}</p>
          <p className="text-xs text-slate-500 mt-1">{s.task_ids.filter((id: number) => done.has(id)).length} of {s.task_ids.length} tasks done</p>
          <ul className="list-disc ml-5 my-2 text-sm">
            {s.tasks.map((t: string, j: number) => <li key={j}>{t}{done.has(s.task_ids[j]) && " ✓"}</li>)}
          </ul>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-sm">
            {Object.entries(s.phases).map(([phase, what]) => (
              <div key={phase} className="p-2 rounded-lg bg-violet-50">
                <b className="capitalize">{phase}</b>
                <p className="text-slate-700">{String(what)}</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
