import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText, ProjectDetail } from "../api";

export default function RedoProject({ project }: { project: ProjectDetail }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", brief: "", changes: "", mode: "copy" });
  const { data: access } = useQuery({
    queryKey: ["assignees", project.id],
    queryFn: async () => (await api.get(`/projects/${project.id}/assignees`)).data,
  });
  const redo = useMutation({
    mutationFn: async () => (await api.post(`/projects/${project.id}/redo`, form)).data,
    onSuccess: ({ id }) => {
      setOpen(false);
      qc.invalidateQueries();
      nav(`/projects/${id}`);
    },
  });
  if (!access?.can_manage) return null;
  const set = (key: string) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  if (!open) return (
    <button className="mb-4 px-3 py-2 btn btn-gold"
      onClick={() => { redo.reset(); setForm({ name: project.name, brief: project.brief, changes: "", mode: "copy" }); setOpen(true); }}>
      Redo with changes
    </button>
  );
  return (
    <div className="card rounded p-4 mb-6 space-y-3 max-w-2xl">
      <h2 className="font-semibold">Redo this project</h2>
      <input aria-label="Name" className="w-full p-2 rounded input" value={form.name} onChange={set("name")} />
      <textarea aria-label="Brief" className="w-full h-32 p-2 rounded input" value={form.brief} onChange={set("brief")} />
      <textarea className="w-full h-20 p-2 rounded input" value={form.changes} onChange={set("changes")}
        placeholder="What should change? e.g. add a mobile app, drop billing" />
      <select aria-label="How to save" className="w-full p-2 rounded input" value={form.mode} onChange={set("mode")}>
        <option value="copy">Save as a new project (keeps this one)</option>
        <option value="replace">Replace this project's plan</option>
      </select>
      {form.mode === "replace" && (
        <p className="err">This permanently deletes the current milestones, task outputs, assignments, durations, diagrams and test results.</p>
      )}
      {redo.error && <p className="err">{errorText(redo.error)}</p>}
      <div className="flex gap-2">
        <button className="px-3 py-2 btn btn-primary" disabled={redo.isPending || !form.name.trim() || !form.brief.trim()}
          onClick={() => redo.mutate()}>
          {redo.isPending ? "Replanning…" : "Redo project"}
        </button>
        <button className="px-3 py-2 btn btn-soft" disabled={redo.isPending} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
