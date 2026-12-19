import Hero from "../components/Impact";
import { useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";

const TABS = { gantt: "Gantt chart", usecase: "Use case", collaboration: "Collaboration", tests: "Test cases" };
const cut = (s: string, n = 28) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export default function Diagrams() {
  const pid = Number(useParams().id);
  const [tab, setTab] = useState<keyof typeof TABS>("gantt");
  const qc = useQueryClient();
  const box = useRef<HTMLDivElement>(null);
  const url = tab === "gantt" ? `/projects/${pid}/gantt` : `/projects/${pid}/analysis/${tab}`;
  const q = useQuery({ queryKey: ["diagram", pid, tab], queryFn: async () => (await api.get(url)).data });
  const act = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["diagram", pid] }),
  });
  const data = tab === "gantt" ? q.data : q.data?.data;

  const download = () => {
    const svg = box.current?.querySelector("svg");
    if (!svg) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    a.download = `${tab}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <Link to={`/projects/${pid}`} className="text-sm text-violet-700">← back to project</Link>
      <Hero>
        {Object.entries(TABS).map(([k, label]) => (
          <button key={k} onClick={() => { setTab(k as keyof typeof TABS); act.reset(); }}
            className={`px-3 py-2 btn ${k === tab ? "btn-primary" : "btn-soft"}`}>{label}</button>
        ))}
        {tab !== "gantt" && (
          <button className="ml-auto px-3 py-2 btn btn-gold" disabled={act.isPending}
            onClick={() => act.mutate(() => api.post(url))}>
            {act.isPending ? "Working…" : data ? "Regenerate" : "Generate"}
          </button>
        )}
        {tab !== "tests" && data && <button className="px-3 py-2 btn btn-soft" onClick={download}>Download SVG</button>}
      </Hero>
      {(q.error || act.error) && <p className="err">{errorText(q.error || act.error)}</p>}
      <div ref={box} className="card rounded p-4 overflow-x-auto">
        {q.isLoading ? "Loading…" : !data ? "Nothing yet. Click Generate." :
          tab === "gantt" ? <Gantt {...data} onDays={(id: number, days: number) => act.mutate(() => api.put(`/tasks/${id}/schedule`, { days }))} /> :
          tab === "usecase" ? <UseCases {...data} /> :
          tab === "collaboration" ? <Collab {...data} /> :
          <Tests cases={data.cases} milestones={q.data.milestones}
            onStatus={(i: number, status: string) => act.mutate(() => api.patch(`/projects/${pid}/tests/${i}`, { status }))} />}
      </div>
    </div>
  );
}

function Gantt({ rows, start_date, onDays }: any) {
  if (!rows.length) return <p>Generate a project plan first.</p>;
  const total = Math.max(...rows.map((r: any) => r.start + r.days));
  const day = Math.max(24, 640 / total), W = 260 + total * day + 40;
  const date = (n: number) => new Date(Date.parse(start_date) + n * 86400000)
    .toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  const step = Math.ceil(60 / day);
  return (
    <>
      <svg xmlns="http://www.w3.org/2000/svg" width={W} height={rows.length * 30 + 40} fontSize="12" fill="#0A0F2C">
        {Array.from({ length: Math.ceil(total / step) }, (_, i) => (
          <g key={i}>
            <text x={260 + i * step * day} y={14}>{date(i * step)}</text>
            <line x1={260 + i * step * day} x2={260 + i * step * day} y1={20} y2={rows.length * 30 + 30} stroke="#e2e8f0" />
          </g>
        ))}
        {rows.map((r: any, i: number) => (
          <g key={r.task_id} transform={`translate(0 ${30 + i * 30})`}>
            <text y={15}>M{r.milestone} · {cut(r.title, 32)}</text>
            <rect x={260 + r.start * day} width={r.days * day - 2} height={20} rx={5} fill={r.status === "done" ? "#10A760" : "#5B21F5"}>
              <title>{`${r.title}: ${r.assignee}, ${date(r.start)}, ${r.days} days`}</title>
            </rect>
            <text x={266 + r.start * day} y={14} fill="#fff">{cut(r.assignee, Math.floor(r.days * day / 8))}</text>
          </g>
        ))}
      </svg>
      <details className="mt-3 text-sm">
        <summary>Edit durations (days)</summary>
        {rows.map((r: any) => (
          <label key={r.task_id} className="flex gap-2 mt-1">
            <input type="number" min={1} max={90} defaultValue={r.days} className="w-16 p-1 rounded input"
              onBlur={e => Number(e.target.value) !== r.days && onDays(r.task_id, Number(e.target.value) || 1)} />
            {r.title}
          </label>
        ))}
      </details>
    </>
  );
}

function UseCases({ system, actors, use_cases }: any) {
  const H = Math.max(use_cases.length * 70, actors.length * 110) + 60;
  const ay = (i: number) => ((i + 0.5) * (H - 40)) / actors.length + 10;
  const uy = (i: number) => 75 + i * 70;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={700} height={H} fontSize="12" textAnchor="middle" fill="#0A0F2C">
      <rect x={260} y={5} width={420} height={H - 10} fill="none" stroke="#0A0F2C" />
      <text x={470} y={25} fontWeight="bold">{system}</text>
      {use_cases.map((u: any, i: number) => u.actors.map((n: string) => actors.includes(n) && (
        <line key={i + n} x1={100} y1={ay(actors.indexOf(n))} x2={340} y2={uy(i)} stroke="#64748b" />
      )))}
      {use_cases.map((u: any, i: number) => (
        <g key={i}>
          <ellipse cx={470} cy={uy(i)} rx={130} ry={28} fill="#F1EDFF" stroke="#5B21F5" />
          <text x={470} y={uy(i) + 4}>{cut(u.name, 36)}</text>
        </g>
      ))}
      {actors.map((a: string, i: number) => (
        <g key={a} transform={`translate(70 ${ay(i)})`}>
          <circle cy={-22} r={9} fill="none" stroke="#0A0F2C" />
          <path d="M0 -13V10M-15 -5H15M0 10L-12 28M0 10L12 28" stroke="#0A0F2C" fill="none" />
          <text y={44}>{cut(a, 18)}</text>
        </g>
      ))}
    </svg>
  );
}

function Collab({ objects, messages }: any) {
  const all: string[] = Array.from(new Set([...objects, ...messages.flatMap((m: any) => [m.source, m.target])]));
  const pos = (n: string) => {
    const a = (all.indexOf(n) / all.length) * 2 * Math.PI - Math.PI;
    return [450 + 330 * Math.cos(a), 320 + 250 * Math.sin(a)];
  };
  const pairs: Record<string, any[]> = {};
  messages.forEach((m: any, i: number) => (pairs[[m.source, m.target].sort().join("|")] ||= []).push({ ...m, n: i + 1 }));
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={900} height={640} fontSize="12" textAnchor="middle" fill="#0A0F2C">
      {Object.entries(pairs).map(([k, list]) => {
        const [a, b] = k.split("|").map(pos);
        const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
        return (
          <g key={k}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#94a3b8" />
            {list.map((m, i) => (
              <text key={m.n} x={x} y={y + i * 15} stroke="#fff" strokeWidth={4} paintOrder="stroke">
                {m.n}: {cut(m.label, 22)} → {cut(m.target, 12)}
              </text>
            ))}
          </g>
        );
      })}
      {all.map(n => {
        const [x, y] = pos(n);
        return (
          <g key={n}>
            <rect x={x - 70} y={y - 18} width={140} height={36} fill="#F1EDFF" stroke="#5B21F5" />
            <text x={x} y={y + 4} textDecoration="underline">:{cut(n, 18)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Tests({ cases, milestones, onStatus }: any) {
  const count = (s: string) => cases.filter((c: any) => c.status === s).length;
  const run = count("passed") + count("failed");
  const missing = milestones.filter((m: number) => !cases.some((c: any) => c.milestone === m));
  return (
    <div className="space-y-3 text-sm">
      <p><b>{cases.length}</b> cases · {count("passed")} passed · {count("failed")} failed · {count("blocked")} blocked · {count("not run")} not run · pass rate {run ? Math.round((count("passed") / run) * 100) + "%" : "—"}</p>
      <p>{missing.length ? `Coverage gap: no tests for milestone ${missing.join(", ")}.` : "Every milestone has at least one test."}</p>
      {cases.map((c: any, i: number) => (
        <details key={i} className="border-t border-slate-100 pt-2">
          <summary>TC-{i + 1} · M{c.milestone} · {c.title} <span className="text-slate-500">({c.type}, {c.priority}, {c.status})</span></summary>
          <ol className="list-decimal ml-6 my-2">{c.steps.map((s: string, j: number) => <li key={j}>{s}</li>)}</ol>
          <p className="mb-2">Expected: {c.expected}</p>
          <select className="p-1 rounded input" value={c.status} onChange={e => onStatus(i, e.target.value)}>
            {["not run", "passed", "failed", "blocked"].map(s => <option key={s}>{s}</option>)}
          </select>
        </details>
      ))}
    </div>
  );
}
