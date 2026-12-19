import Hero from "../components/Impact";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";

const ROLES = ["frontend", "backend", "fullstack", "other"];

export default function Teams() {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<number>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [disc, setDisc] = useState("frontend");

  const teams = useQuery<any[]>({ queryKey: ["teams"], queryFn: async () => (await api.get("/teams")).data });
  const tid = picked ?? teams.data?.[0]?.id;
  const team = useQuery({
    queryKey: ["team", tid], enabled: !!tid,
    queryFn: async () => (await api.get(`/teams/${tid}`)).data,
  });
  const act = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["teams"] }); qc.invalidateQueries({ queryKey: ["team"] }); },
  });
  const t = team.data;
  const manager = t && t.my_role !== "member";
  const error = act.error || teams.error || team.error;

  return (
    <div className="space-y-6">
      <Hero title={<>Teams</>} />
      <div className="flex flex-wrap gap-2">
        {teams.data?.map(x => (
          <button key={x.id} onClick={() => { setPicked(x.id); act.reset(); }}
            className={`px-3 py-2 btn ${x.id === tid ? "btn-primary" : "btn-soft"}`}>{x.name}</button>
        ))}
        <input className="p-2 rounded input" placeholder="New team name" value={name} onChange={e => setName(e.target.value)} />
        <button className="px-3 py-2 btn btn-soft" disabled={!name.trim() || act.isPending}
          onClick={() => act.mutate(async () => { const r = await api.post("/teams", { name }); setPicked(r.data.id); setName(""); })}>
          Create team
        </button>
      </div>
      {error && <p className="err">{errorText(error)}</p>}
      {t && (
        <>
          {manager && (
            <div className="flex flex-wrap gap-2">
              <input className="p-2 rounded input" type="email" placeholder="Member's account email" value={email} onChange={e => setEmail(e.target.value)} />
              <select className="p-2 rounded input" value={disc} onChange={e => setDisc(e.target.value)}>
                {ROLES.map(r => <option key={r}>{r}</option>)}
              </select>
              <button className="px-3 py-2 btn btn-primary" disabled={!email || act.isPending}
                onClick={() => act.mutate(async () => { await api.post(`/teams/${tid}/members`, { email, discipline: disc }); setEmail(""); })}>
                Add member
              </button>
            </div>
          )}
          <div className="card rounded overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>{["Member", "Discipline", "Role", "Open", "Done", ""].map((h, i) => <th key={i} className="p-3">{h}</th>)}</tr>
              </thead>
              <tbody>
                {t.members.map((m: any) => {
                  const url = `/teams/${tid}/members/${m.user_id}`;
                  return (
                    <tr key={m.user_id} className="border-t border-slate-100">
                      <td className="p-3"><b>{m.name}</b><div className="text-slate-500">{m.email}</div></td>
                      <td className="p-3">
                        {manager ? (
                          <select className="p-1 rounded input" value={m.discipline}
                            onChange={e => act.mutate(() => api.patch(url, { discipline: e.target.value }))}>
                            {ROLES.map(r => <option key={r}>{r}</option>)}
                          </select>
                        ) : m.discipline}
                      </td>
                      <td className="p-3">
                        {t.my_role === "owner" && m.role !== "owner" ? (
                          <select className="p-1 rounded input" value={m.role}
                            onChange={e => act.mutate(() => api.patch(url, { role: e.target.value }))}>
                            <option>member</option><option>admin</option>
                          </select>
                        ) : m.role}
                      </td>
                      <td className="p-3">{m.open}</td>
                      <td className="p-3">{m.done}</td>
                      <td className="p-3">
                        {m.role !== "owner" && (t.my_role === "owner" || (manager && m.role === "member")) && (
                          <button className="text-red-600" onClick={() => act.mutate(() => api.delete(url))}>Remove</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div>
            <h2 className="font-semibold mb-2">Recent activity</h2>
            <ul className="text-sm text-slate-600 space-y-1">
              {t.activity.map((a: string, i: number) => <li key={i}>{a}</li>)}
              {!t.activity.length && <li>No activity yet.</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
