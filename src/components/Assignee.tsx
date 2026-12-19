import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";

function useAssignees(pid: number) {
  return useQuery({
    queryKey: ["assignees", pid],
    queryFn: async () => (await api.get(`/projects/${pid}/assignees`)).data,
  });
}

export default function Assignee({ projectId, taskId }: { projectId: number; taskId: number }) {
  const qc = useQueryClient();
  const { data } = useAssignees(projectId);
  const save = useMutation({
    mutationFn: (user_id: number | null) => api.put(`/tasks/${taskId}/assignee`, { user_id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignees", projectId] }),
  });
  if (!data?.team_id) return null;
  const current: number | undefined = data.assignments[taskId];
  const mine = current === data.me;
  return (
    <div className="mt-2">
      <select aria-label="Assignee" className="p-1 rounded input"
        value={current ?? ""} disabled={save.isPending || !(data.can_manage || mine)}
        onChange={e => save.mutate(e.target.value ? Number(e.target.value) : null)}>
        <option value="" disabled={!data.can_manage}>Unassigned</option>
        {data.members.map((m: any) => (
          <option key={m.user_id} value={m.user_id}>{m.name} ({m.discipline})</option>
        ))}
      </select>
      {mine && !data.can_manage && <span className="ml-2 text-xs text-slate-500">Pick a teammate to delegate</span>}
      {save.error && <p className="err">{errorText(save.error)}</p>}
    </div>
  );
}

export function TeamPicker({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const { data } = useAssignees(projectId);
  const { data: teams } = useQuery<any[]>({
    queryKey: ["teams"], queryFn: async () => (await api.get("/teams")).data,
  });
  const save = useMutation({
    mutationFn: (team_id: number | null) => api.put(`/projects/${projectId}/team`, { team_id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignees", projectId] }),
  });
  if (!data?.can_link) return null;
  return (
    <label className="block mb-4 text-sm">Team{" "}
      <select className="p-2 rounded input" value={data.team_id ?? ""}
        onChange={e => save.mutate(e.target.value ? Number(e.target.value) : null)}>
        <option value="">No team</option>
        {teams?.filter(t => t.role !== "member").map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      {save.error && <span className="err">{errorText(save.error)}</span>}
    </label>
  );
}
