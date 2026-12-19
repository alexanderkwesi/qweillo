import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";

// With taskId: upload and history for one task. Without: the project's sign-off queue.
export default function Documents({ projectId, taskId }: { projectId: number; taskId?: number }) {
  const qc = useQueryClient();
  const { data, error } = useQuery<any[]>({
    queryKey: ["documents", projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}/documents`)).data,
  });
  const act = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => qc.invalidateQueries(),
  });
  const docs = (data || []).filter(d => (taskId ? d.task_id === taskId : d.can_review));
  if (!taskId && !docs.length) return null;

  const download = (d: any) => act.mutate(async () => {
    const res = await api.get(`/documents/${d.id}`, { responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(res.data);
    a.download = d.filename;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  const review = (id: number, decision: string) => {
    const box = document.getElementById(`note-${id}`) as HTMLInputElement;
    act.mutate(() => api.post(`/documents/${id}/review`, { decision, comment: box.value }));
  };

  return (
    <div className={taskId ? "mt-2 space-y-2" : "card rounded p-4 mb-6 space-y-2 text-sm"}>
      {!taskId && <h2 className="font-semibold">Awaiting your sign-off</h2>}
      {docs.map(d => (
        <div key={d.id} className="border-t border-slate-100 pt-2">
          <button className="text-violet-700 underline" onClick={() => download(d)}>{d.filename}</button>
          <span className="ml-2 text-slate-500">
            {!taskId && `${d.task} · `}by {d.uploader} · {d.status}{d.reviewer && ` by ${d.reviewer}`}
          </span>
          {d.comment && <p className="text-slate-600">“{d.comment}”</p>}
          {d.can_review && (
            <div className="flex flex-wrap gap-2 mt-1">
              <input id={`note-${d.id}`} className="p-1 rounded input" placeholder="Comment (required to reject)" />
              <button className="px-2 py-1 btn btn-primary" disabled={act.isPending} onClick={() => review(d.id, "approved")}>Approve</button>
              <button className="px-2 py-1 btn btn-soft" disabled={act.isPending} onClick={() => review(d.id, "rejected")}>Reject</button>
            </div>
          )}
        </div>
      ))}
      {taskId && (
        <label className="block text-slate-600">Submit a document for sign-off (10 MB max)
          <input type="file" className="block mt-1" disabled={act.isPending}
            onChange={e => {
              const file = e.target.files?.[0];
              if (!file) return;
              const form = new FormData();
              form.append("file", file);
              act.mutate(() => api.post(`/tasks/${taskId}/documents`, form));
              e.target.value = "";
            }} />
        </label>
      )}
      {(error || act.error) && <p className="err">{errorText(error || act.error)}</p>}
    </div>
  );
}
