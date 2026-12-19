import Hero from "../components/Impact";
import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ProjectDetail, errorText } from "../api";
import Documents from "../components/Documents";
import Assignee from "../components/Assignee";
import TaskDetail from "../components/TaskDetail";

export default function MilestonePage() {
  const { id } = useParams();
  const mid = Number(id);
  const qc = useQueryClient();
  const [openTask, setOpenTask] = useState<number | null>(null);
  const { data: projects, error: listError } = useQuery<{ id: number; name: string }[]>({
    queryKey: ["projects"],
    queryFn: async () => (await api.get("/projects")).data,
  });

  const { data: milestone, isLoading, error: loadError } = useQuery({
    queryKey: ["milestone", mid],
    queryFn: async () => {
      for (const p of projects || []) {
        const d: ProjectDetail = (await api.get(`/projects/${p.id}`)).data;
        const m = d.milestones.find((x) => x.id === mid);
        if (m) return { ...m, project: d };
      }
      return null;
    },
    enabled: !!projects,
  });

  const setStatus = useMutation({
    mutationFn: async (v: { id: number; status: string }) =>
      (await api.patch(`/tasks/${v.id}/status`, { status: v.status })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["milestone", mid] }),
  });

  const approve = useMutation({
    mutationFn: async () => (await api.post(`/milestones/${mid}/approve`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["milestone", mid] }),
  });

  if (listError || loadError) return <p className="err">{errorText(listError || loadError)}</p>;
  if (!projects || isLoading) return <div>Loading…</div>;
  if (!milestone) return <div>Milestone not found.</div>;

  return (
    <div className="max-w-3xl">
      <div>
        <Link to={`/projects/${milestone.project.id}`} className="text-sm text-violet-700">
          ← back to project
        </Link>
        <div className="mt-2"><Hero title={milestone.title} sub={<>status: <b>{milestone.status}</b></>} /></div>
        <p className="mt-3 text-sm text-slate-700">{milestone.acceptance_criteria}</p>

        <button className="mt-4 px-3 py-2 btn btn-primary disabled:opacity-50"
          disabled={approve.isPending || milestone.status === "done" || !milestone.tasks.length ||
            milestone.tasks.some((t) => t.status !== "done")}
          onClick={() => approve.mutate()}>
          {milestone.status === "done" ? "Approved" : "Approve milestone"}
        </button>
        {[approve, setStatus].map((x, i) => x.error && <p key={i} className="err">{errorText(x.error)}</p>)}

        <h3 className="mt-6 font-semibold">Tasks</h3>
        <ul className="mt-2 space-y-2">
          {milestone.tasks.map((t) => (
            <li
              key={t.id}
              className="p-2 rounded card text-sm"
            >
              <select aria-label="Status" className="mr-2 p-1 rounded input" value={t.status}
                onChange={(e) => setStatus.mutate({ id: t.id, status: e.target.value })}>
                <option value="pending">To do</option>
                <option value="running">In progress</option>
                <option value="done">Done</option>
              </select>
              {t.title}
              <button className="ml-2 px-2 py-0.5 btn btn-soft text-xs" onClick={() => setOpenTask(t.id)}>
                Details &amp; comments
              </button>
              <Assignee projectId={milestone.project.id} taskId={t.id} />
              <Documents projectId={milestone.project.id} taskId={t.id} />
            </li>
          ))}
        </ul>
      </div>

      {openTask !== null && (
        <TaskDetail projectId={milestone.project.id} taskId={openTask} onClose={() => setOpenTask(null)} />
      )}
    </div>
  );
}