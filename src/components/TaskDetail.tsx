import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorText, Board, BoardTask, TaskComment, PRIORITIES, STATUS_LABEL, TaskStatus } from "../api";
import Assignee from "./Assignee";

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/** Render a comment body with @mentions highlighted. */
function Body({ c }: { c: TaskComment }) {
  const names = c.mentions.map(m => `@${m.name}`);
  if (!names.length) return <span>{c.body}</span>;
  const re = new RegExp(`(${names.map(escapeRe).join("|")})`, "g");
  return <span>{c.body.split(re).map((part, i) =>
    names.includes(part)
      ? <b key={i} className="text-violet-700 bg-violet-50 rounded px-0.5">{part}</b>
      : <span key={i}>{part}</span>)}</span>;
}

function when(iso: string) {
  return new Date(iso + (iso.endsWith("Z") ? "" : "Z")).toLocaleString(undefined,
    { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function TaskDetail({ projectId, taskId, onClose }:
  { projectId: number; taskId: number; onClose: () => void }) {
  const qc = useQueryClient();
  const board = useQuery<Board>({
    queryKey: ["board", projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}/board`)).data,
  });
  const comments = useQuery<TaskComment[]>({
    queryKey: ["comments", taskId],
    queryFn: async () => (await api.get(`/tasks/${taskId}/comments`)).data,
  });
  const task: BoardTask | undefined = board.data?.tasks.find(t => t.id === taskId);
  const canEdit = !!board.data && !!task &&
    (board.data.can_manage || task.assignee_id === board.data.me);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["board", projectId] });
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    qc.invalidateQueries({ queryKey: ["milestone"] });
    qc.invalidateQueries({ queryKey: ["workload"] });
  };
  const setStatus = useMutation({
    mutationFn: (status: TaskStatus) => api.patch(`/tasks/${taskId}/status`, { status }),
    onSuccess: refresh,
  });
  const setMeta = useMutation({
    mutationFn: (body: object) => api.put(`/tasks/${taskId}/meta`, body),
    onSuccess: refresh,
  });

  // ---- composer with @mention autocomplete ----
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [query, setQuery] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const people = board.data?.people.filter(p => p.user_id !== board.data!.me) ?? [];
  const matches = useMemo(() => query === null ? [] :
    people.filter(p => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 5),
    [query, people]);

  function onType(v: string, caret: number) {
    setText(v);
    const m = /(?:^|\s)@([^\s@]*)$/.exec(v.slice(0, caret));
    setQuery(m ? m[1] : null);
  }
  function choose(p: { user_id: number; name: string }) {
    const el = area.current!;
    const caret = el.selectionStart;
    const before = text.slice(0, caret).replace(/@([^\s@]*)$/, `@${p.name} `);
    const next = before + text.slice(caret);
    setText(next); setQuery(null);
    setPicked(x => ({ ...x, [p.user_id]: p.name }));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(before.length, before.length); });
  }

  const post = useMutation({
    mutationFn: () => api.post(`/tasks/${taskId}/comments`, {
      body: text,
      mentions: Object.entries(picked).filter(([, n]) => text.includes(`@${n}`)).map(([id]) => Number(id)),
    }),
    onSuccess: () => {
      setText(""); setPicked({}); setQuery(null);
      qc.invalidateQueries({ queryKey: ["comments", taskId] });
      refresh();
    },
  });
  const del = useMutation({
    mutationFn: (id: number) => api.delete(`/comments/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["comments", taskId] }); refresh(); },
  });

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const err = setStatus.error || setMeta.error || post.error || del.error || board.error || comments.error;

  return (
    <div className="fixed inset-0 z-30 bg-[#0A0F2C]/40 flex justify-end" onMouseDown={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Task details"
        className="w-full max-w-lg h-full overflow-y-auto bg-white shadow-2xl p-6 space-y-5"
        onMouseDown={e => e.stopPropagation()}>
        {!task ? <p className="text-slate-500">Loading…</p> : (
          <>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <div className="text-xs text-slate-500">#{task.milestone_order} · {task.milestone_title}</div>
                <h2 className="text-xl font-extrabold tracking-tight">{task.title}</h2>
              </div>
              <button onClick={onClose} aria-label="Close" className="px-2 py-1 btn btn-soft">✕</button>
            </div>
            {task.spec && <p className="text-sm text-slate-600 whitespace-pre-wrap">{task.spec}</p>}

            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="block text-xs text-slate-500 mb-1">Status</span>
                <select className="w-full p-2 rounded input" value={task.status}
                  disabled={!canEdit || setStatus.isPending}
                  onChange={e => setStatus.mutate(e.target.value as TaskStatus)}>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="block text-xs text-slate-500 mb-1">Priority</span>
                <select className="w-full p-2 rounded input" value={task.priority}
                  disabled={!canEdit || setMeta.isPending}
                  onChange={e => setMeta.mutate({ priority: e.target.value })}>
                  {PRIORITIES.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
                </select>
              </label>
              <label className="block col-span-2">
                <span className="block text-xs text-slate-500 mb-1">Due date</span>
                <div className="flex gap-2">
                  <input type="date" className="p-2 rounded input flex-1" value={task.due_date ?? ""}
                    disabled={!canEdit || setMeta.isPending}
                    onChange={e => e.target.value
                      ? setMeta.mutate({ due_date: e.target.value })
                      : setMeta.mutate({ clear_due: true })} />
                  {task.due_date && canEdit && (
                    <button className="px-3 btn btn-soft" onClick={() => setMeta.mutate({ clear_due: true })}>Clear</button>
                  )}
                </div>
                {task.overdue && <span className="text-xs text-red-600">Overdue</span>}
              </label>
            </div>
            {!canEdit && <p className="text-xs text-slate-500">Only the assignee or a lead can change these fields.</p>}
            <Assignee projectId={projectId} taskId={taskId} />

            <section>
              <h3 className="font-semibold mb-2">Comments {comments.data ? `(${comments.data.length})` : ""}</h3>
              <ul className="space-y-3">
                {comments.data?.map(c => (
                  <li key={c.id} className="p-3 rounded-lg bg-slate-50 text-sm">
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span><b className="text-slate-700">{c.author}</b> · {when(c.created_at)}</span>
                      {c.can_delete && (
                        <button className="text-red-600" onClick={() => del.mutate(c.id)}>Delete</button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap break-words"><Body c={c} /></p>
                  </li>
                ))}
                {comments.data?.length === 0 && <li className="text-sm text-slate-500">No comments yet.</li>}
              </ul>

              <div className="relative mt-3">
                <textarea ref={area} rows={3} className="w-full p-2 rounded input text-sm"
                  placeholder={people.length ? "Write a comment… type @ to mention a teammate" : "Write a comment…"}
                  value={text} maxLength={4000}
                  onChange={e => onType(e.target.value, e.target.selectionStart)}
                  onKeyDown={e => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) post.mutate();
                    if (e.key === "Escape" && query !== null) { e.stopPropagation(); setQuery(null); }
                  }} />
                {matches.length > 0 && (
                  <ul role="listbox" className="absolute left-0 right-0 bottom-full mb-1 card rounded shadow-lg z-10 text-sm">
                    {matches.map(p => (
                      <li key={p.user_id} role="option" aria-selected={false}>
                        <button className="w-full text-left px-3 py-2 hover:bg-violet-50"
                          onMouseDown={e => { e.preventDefault(); choose(p); }}>@{p.name}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xs text-slate-500">Ctrl/⌘ + Enter to post</span>
                <button className="px-3 py-2 btn btn-primary text-sm disabled:opacity-50"
                  disabled={!text.trim() || post.isPending} onClick={() => post.mutate()}>
                  {post.isPending ? "Posting…" : "Comment"}
                </button>
              </div>
            </section>
            {err && <p className="err">{errorText(err)}</p>}
          </>
        )}
      </aside>
    </div>
  );
}
