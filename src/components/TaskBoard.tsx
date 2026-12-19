import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorText, Board, BoardTask, Priority, STATUS_LABEL, TaskStatus } from "../api";
import TaskDetail from "./TaskDetail";
import ExportMenu from "./ExportMenu";

const PRIO_STYLE: Record<Priority, string> = {
  urgent: "bg-red-100 text-red-700",
  high: "bg-orange-100 text-orange-700",
  medium: "bg-slate-100 text-slate-600",
  low: "bg-sky-100 text-sky-700",
};
const PRIO_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
const COLUMNS: TaskStatus[] = ["pending", "running", "done"];

export function PriorityBadge({ p }: { p: Priority }) {
  return <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PRIO_STYLE[p]}`}>{p}</span>;
}

function DueChip({ t }: { t: BoardTask }) {
  if (!t.due_date) return <span className="text-xs text-slate-400">No date</span>;
  const d = new Date(t.due_date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return <span className={`text-xs ${t.overdue ? "text-red-600 font-semibold" : "text-slate-600"}`}>
    {t.overdue ? "Overdue · " : "Due "}{d}</span>;
}

function useView() {
  const [view, set] = useState<"list" | "board">(() => {
    try { return localStorage.getItem("pm_task_view") === "board" ? "board" : "list"; } catch { return "list"; }
  });
  return [view, (v: "list" | "board") => {
    set(v);
    try { localStorage.setItem("pm_task_view", v); } catch { /* storage unavailable */ }
  }] as const;
}

export default function TaskBoard({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const [view, setView] = useView();
  const [open, setOpen] = useState<number | null>(null);
  const [ms, setMs] = useState("all");
  const [who, setWho] = useState("all");   // all | me | none | <user id>
  const [sort, setSort] = useState<"plan" | "priority" | "due">("plan");
  const [dragging, setDragging] = useState<number | null>(null);
  const [overCol, setOverCol] = useState<TaskStatus | null>(null);

  const { data, error } = useQuery<Board>({
    queryKey: ["board", projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}/board`)).data,
  });
  const move = useMutation({
    mutationFn: (v: { id: number; status: TaskStatus }) =>
      api.patch(`/tasks/${v.id}/status`, { status: v.status }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["board", projectId] });
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["milestone"] });
      qc.invalidateQueries({ queryKey: ["workload"] });
    },
  });

  if (error) return <p className="err">{errorText(error)}</p>;
  if (!data) return null;
  if (!data.tasks.length) return null;

  const milestones = [...new Map(data.tasks.map(t => [t.milestone_id, t])).values()];
  const filtered = data.tasks
    .filter(t => ms === "all" || t.milestone_id === Number(ms))
    .filter(t => who === "all" ? true : who === "me" ? t.assignee_id === data.me
      : who === "none" ? t.assignee_id === null : t.assignee_id === Number(who))
    .sort((a, b) => sort === "priority" ? PRIO_RANK[a.priority] - PRIO_RANK[b.priority]
      : sort === "due" ? (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
      : 0);

  const statusSelect = (t: BoardTask) => (
    <select aria-label={`Status of ${t.title}`} className="p-1 rounded input text-xs"
      value={t.status} disabled={move.isPending}
      onChange={e => move.mutate({ id: t.id, status: e.target.value as TaskStatus })}>
      {COLUMNS.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
    </select>
  );

  return (
    <section className="mb-8" aria-label="Tasks">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-lg font-semibold mr-2">Tasks <span className="text-slate-400 font-normal">({filtered.length})</span></h2>
        <div role="group" aria-label="View" className="inline-flex rounded-lg bg-slate-100 p-0.5 text-sm">
          {(["list", "board"] as const).map(v => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}
              className={`px-3 py-1 rounded-md font-semibold ${view === v ? "bg-white shadow-sm text-violet-800" : "text-slate-600"}`}>
              {v === "list" ? "List" : "Board"}
            </button>
          ))}
        </div>
        <select aria-label="Milestone" className="p-1.5 rounded input text-sm" value={ms} onChange={e => setMs(e.target.value)}>
          <option value="all">All milestones</option>
          {milestones.map(m => <option key={m.milestone_id} value={m.milestone_id}>#{m.milestone_order} {m.milestone_title}</option>)}
        </select>
        <select aria-label="Assignee" className="p-1.5 rounded input text-sm" value={who} onChange={e => setWho(e.target.value)}>
          <option value="all">Everyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
          {data.people.filter(p => p.user_id !== data.me).map(p => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
        </select>
        <select aria-label="Sort" className="p-1.5 rounded input text-sm" value={sort} onChange={e => setSort(e.target.value as any)}>
          <option value="plan">Plan order</option>
          <option value="priority">Priority</option>
          <option value="due">Due date</option>
        </select>
        <span className="ml-auto"><ExportMenu path={`/projects/${projectId}/export`} /></span>
      </div>
      {move.error && <p className="err">{errorText(move.error)}</p>}

      {filtered.length === 0 && <p className="text-sm text-slate-500">No tasks match these filters.</p>}

      {view === "list" && filtered.length > 0 && (
        <div className="card rounded overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>{["Status", "Task", "Priority", "Due", "Assignee", ""].map((h, i) => <th key={i} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.map(t => (
                <tr key={t.id} className="border-t border-slate-100">
                  <td className="p-3">{statusSelect(t)}</td>
                  <td className="p-3 min-w-[14rem]">
                    <button className="text-left font-medium hover:text-violet-700" onClick={() => setOpen(t.id)}>{t.title}</button>
                    <div className="text-xs text-slate-500">#{t.milestone_order} {t.milestone_title}</div>
                  </td>
                  <td className="p-3"><PriorityBadge p={t.priority} /></td>
                  <td className="p-3 whitespace-nowrap"><DueChip t={t} /></td>
                  <td className="p-3 text-slate-600">{t.assignee ?? <span className="text-slate-400">Unassigned</span>}</td>
                  <td className="p-3 text-slate-500 whitespace-nowrap">
                    <button onClick={() => setOpen(t.id)} aria-label={`${t.comment_count} comments on ${t.title}`}>💬 {t.comment_count}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === "board" && filtered.length > 0 && (
        <div className="grid md:grid-cols-3 gap-4">
          {COLUMNS.map(col => {
            const items = filtered.filter(t => t.status === col);
            return (
              <div key={col}
                onDragOver={e => { e.preventDefault(); setOverCol(col); }}
                onDragLeave={() => setOverCol(c => (c === col ? null : c))}
                onDrop={e => {
                  e.preventDefault(); setOverCol(null);
                  const t = data.tasks.find(x => x.id === dragging);
                  if (t && t.status !== col) move.mutate({ id: t.id, status: col });
                  setDragging(null);
                }}
                className={`rounded-xl p-3 min-h-[8rem] ${overCol === col ? "bg-violet-100/70" : "bg-slate-100/70"}`}>
                <div className="flex justify-between text-sm font-semibold mb-3">
                  <span>{STATUS_LABEL[col]}</span><span className="text-slate-500">{items.length}</span>
                </div>
                <ul className="space-y-2">
                  {items.map(t => (
                    <li key={t.id} draggable
                      onDragStart={() => setDragging(t.id)} onDragEnd={() => { setDragging(null); setOverCol(null); }}
                      className={`p-3 rounded-lg card cursor-grab active:cursor-grabbing ${dragging === t.id ? "opacity-50" : ""}`}>
                      <button className="text-left text-sm font-medium hover:text-violet-700 w-full" onClick={() => setOpen(t.id)}>{t.title}</button>
                      <div className="text-xs text-slate-500 mt-0.5">#{t.milestone_order} {t.milestone_title}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <PriorityBadge p={t.priority} /><DueChip t={t} />
                        {t.comment_count > 0 && <span className="text-xs text-slate-500">💬 {t.comment_count}</span>}
                      </div>
                      <div className="flex items-center justify-between mt-2 gap-2">
                        <span className="text-xs text-slate-600 truncate">{t.assignee ?? "Unassigned"}</span>
                        {statusSelect(t)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {open !== null && <TaskDetail projectId={projectId} taskId={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
