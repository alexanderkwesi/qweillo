import Hero from "../components/Impact";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, errorText, Project } from "../api";

export default function Projects() {
  const qc = useQueryClient();
  const { data: projects, error } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: async () => (await api.get("/projects")).data,
  });
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");

  const create = useMutation({
    mutationFn: async () => (await api.post("/projects", { name, brief })).data,
    onSuccess: () => {
      setName(""); setBrief("");
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="md:col-span-2"><Hero title="Projects" /></div>
      <div>
        <h2 className="text-xl font-semibold mb-3">New project</h2>
        <input className="w-full p-2 mb-2 rounded input"
          placeholder="Name" value={name} onChange={e => setName(e.target.value)} />
        <textarea className="w-full p-2 mb-2 h-40 rounded input"
          placeholder="Brief" value={brief} onChange={e => setBrief(e.target.value)} />
        <button
          className="px-4 py-2 btn btn-primary disabled:opacity-50"
          disabled={!name || !brief || create.isPending}
          onClick={() => create.mutate()}>
          {create.isPending ? "Creating…" : "Create project"}
        </button>
        {create.error && <p className="err">{errorText(create.error)}</p>}
      </div>
      <div>
        
        {error && <p className="err">{errorText(error)}</p>}
        {projects?.length === 0 && <p className="text-slate-600 text-sm">No projects yet. Create your first one with the form.</p>}
        <ul className="space-y-2">
          {projects?.map(p => (
            <li key={p.id} className="p-3 rounded card">
              <Link to={`/projects/${p.id}`} className="font-medium hover:underline">
                {p.name}
              </Link>
              <span className="ml-2 text-xs text-slate-500">{p.status}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}