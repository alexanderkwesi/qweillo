import Hero from "../components/Impact";
import Documents from "../components/Documents";
import RedoProject from "../components/RedoProject";
import TaskBoard from "../components/TaskBoard";
import { TeamPicker } from "../components/Assignee";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ProjectDetail, errorText } from "../api";

export default function ProjectPage() {
  const { id } = useParams();
  const pid = Number(id);
  const qc = useQueryClient();
  const nav = useNavigate();

  const { data, error } = useQuery<ProjectDetail>({
    queryKey: ["project", pid],
    queryFn: async () => (await api.get(`/projects/${pid}`)).data,
  });

  const plan = useMutation({
    mutationFn: async () => (await api.post(`/projects/${pid}/plan`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["project", pid] }),
  });

  if (error) return <p className="err">{errorText(error)}</p>;
  if (!data) return <div>Loading…</div>;

  return (
    <div>
      <Hero title={data.name} sub={data.brief.slice(0, 200)}>
          <button className="px-3 py-2 btn btn-primary disabled:opacity-50"
            disabled={plan.isPending} onClick={() => plan.mutate()}>
            {plan.isPending ? "Planning…" : "Generate plan"}
          </button>
          <button className="px-3 py-2 btn btn-soft"
            onClick={() => nav(`/projects/${pid}/forecast`)}>
            Forecast
          </button>
          <button className="px-3 py-2 btn btn-soft" onClick={() => nav(`/projects/${pid}/diagrams`)}>
            Diagrams & tests
          </button>
          <button className="px-3 py-2 btn btn-soft" onClick={() => nav(`/projects/${pid}/sprints`)}>
            Sprints
          </button>
        </Hero>

      <TeamPicker projectId={pid} />
      <Documents projectId={pid} />
      <RedoProject key={pid} project={data} />
      {plan.error && <p className="err">{errorText(plan.error)}</p>}

      <TaskBoard projectId={pid} />

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.milestones.map(m => (
          <Link key={m.id} to={`/milestones/${m.id}`}
            className="block p-4 rounded card hover:border-violet-500 transition">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500">#{m.order}</span>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100">{m.status}</span>
            </div>
            <h3 className="font-medium mt-2">{m.title}</h3>
            <p className="text-xs text-slate-600 mt-1 line-clamp-2">{m.acceptance_criteria}</p>
            <div className="text-xs mt-2 text-slate-500">
              {m.tasks.length} tasks · forecast ${m.forecast_cost.toFixed(4)}
            </div>
          </Link>
        ))}
        {data.milestones.length === 0 && (
          <div className="text-slate-500">No milestones yet — click "Generate plan".</div>
        )}
      </div>
    </div>
  );
}