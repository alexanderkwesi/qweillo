import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from "recharts";
import Hero from "../components/Impact";

/* ============================================================
   Qweillo live demo. Public, no login, no API calls.
   Mirrors: Dashboard, Projects, Project, Milestone, Diagrams,
   Forecast, Sprints, Teams, Workload, Settings/Billing, Contact.
   All data lives in React state and resets with "Reset demo".
   ============================================================ */

type Status = "pending" | "running" | "done";
type Priority = "normal" | "high" | "urgent";
type Role = "owner" | "admin" | "member";
type Doc = { id: number; name: string; by: string; state: "submitted" | "approved" };
type Comment = { id: number; author: string; body: string };
type Task = {
  id: number; pid: number; m: number; title: string; status: Status; assignee: string;
  days: number; priority: Priority; due: number; comments: Comment[]; docs: Doc[];
};
type Milestone = { id: number; pid: number; order: number; title: string; criteria: string; approved: boolean };
type Project = { id: number; name: string; brief: string; actors: string[]; objects: string[] };
type Member = { id: number; name: string; email: string; discipline: string; role: Role };
type TestCase = { id: number; pid: number; m: number; title: string; type: string; priority: string; status: string; steps: string[]; expected: string };
type Sprint = { start: string; end: string; goal: string; tasks: string[]; task_ids: number[]; phases: Record<string, string> };
type Nav = { view: string; pid: number; tab: string; mid: number };
type Tab = "overview" | "gantt" | "usecase" | "collab" | "tests" | "forecast" | "sprints";

const ME = "Ada";
const PLANS: Record<string, { price: string; quota: number }> = {
  Pro: { price: "$19", quota: 1_000_000 },
  Enterprise: { price: "$79", quota: 5_000_000 },
};
const COST = { plan: 12_000, diagram: 4_000, sprints: 3_000 };
const ROLE_LABEL: Record<Role, string> = { owner: "Project manager", admin: "Team lead", member: "Team member" };
const DISCIPLINES = ["frontend", "backend", "fullstack", "other"];
const STATUS_LABEL: Record<Status, string> = { pending: "To do", running: "In progress", done: "Done" };
const TABS: [Tab, string][] = [
  ["overview", "Overview"], ["gantt", "Gantt chart"], ["usecase", "Use case"], ["collab", "Collaboration"],
  ["tests", "Test cases"], ["forecast", "Forecast"], ["sprints", "Sprints"],
];
const VIEWS: [string, string][] = [
  ["dashboard", "Dashboard"], ["projects", "Projects"], ["teams", "Teams"], ["workload", "Workload"],
  ["settings", "Settings & billing"], ["contact", "Contact"],
];

let _id = 1000;
const nid = () => ++_id;
const cut = (s: string, n = 28) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

/* ---------------- seed data ---------------- */

const SEED_PROJECTS: Project[] = [
  {
    id: 1, name: "Student room booking app",
    brief: "A mobile app where students book study rooms. A frontend team and a backend team, six weeks to launch.",
    actors: ["Student", "Lecturer", "Admin"], objects: ["Student", "Booking screen", "Bookings API", "Database"],
  },
];
const SEED_MILESTONES: Milestone[] = [
  { id: 1, pid: 1, order: 1, title: "Accounts and sign-in", criteria: "Students can create an account, sign in and reset a password.", approved: false },
  { id: 2, pid: 1, order: 2, title: "Room booking", criteria: "Students can see free rooms and book or cancel a slot without clashes.", approved: false },
  { id: 3, pid: 1, order: 3, title: "Launch", criteria: "Main scenarios pass testing and the lead signs off the release.", approved: false },
];
const t = (id: number, m: number, title: string, status: Status, assignee: string, days: number, priority: Priority, due: number,
  comments: Comment[] = [], docs: Doc[] = []): Task => ({ id, pid: 1, m, title, status, assignee, days, priority, due, comments, docs });
const SEED_TASKS: Task[] = [
  t(1, 1, "Design the sign-up flow", "done", "Ada", 4, "high", -3, [], [{ id: 1, name: "Wireframes v2", by: "Ada", state: "submitted" }]),
  t(2, 1, "Build the accounts API", "running", "Tunde", 6, "urgent", -1,
    [{ id: 1, author: "Tunde", body: "@Ada I have delegated the token refresh task to Lead. Docs are attached." }],
    [{ id: 2, name: "API documentation", by: "Tunde", state: "submitted" }]),
  t(3, 2, "Availability calendar", "running", "Zainab", 5, "normal", 4,
    [{ id: 2, author: "Zainab", body: "@Ada the booking screen is ready for review. Can you check the cancellation flow?" }]),
  t(4, 2, "Booking and cancellation", "pending", "Tunde", 7, "high", 6),
  t(5, 2, "Connect the screens", "pending", "Zainab", 4, "normal", 9),
  t(6, 3, "Test the main scenarios", "pending", "Lead", 3, "normal", 12),
  t(7, 3, "Final sign-off", "pending", "Lead", 2, "normal", 14),
  t(8, 3, "Write the release notes", "pending", "", 2, "normal", 13),
];
const SEED_MEMBERS: Member[] = [
  { id: 1, name: "Ada", email: "ada@example.com", discipline: "frontend", role: "owner" },
  { id: 2, name: "Tunde", email: "tunde@example.com", discipline: "backend", role: "member" },
  { id: 3, name: "Zainab", email: "zainab@example.com", discipline: "fullstack", role: "member" },
  { id: 4, name: "Lead", email: "lead@example.com", discipline: "other", role: "admin" },
];

/* ---------------- pure helpers ---------------- */

function schedule(ms: Milestone[], ts: Task[]) {
  let cursor = 0;
  const rows: { task: Task; m: Milestone; start: number; days: number }[] = [];
  for (const m of [...ms].sort((a, b) => a.order - b.order)) {
    let end = cursor;
    ts.filter(x => x.m === m.id).forEach((task, i) => {
      const start = cursor + i;
      rows.push({ task, m, start, days: task.days });
      end = Math.max(end, start + task.days);
    });
    cursor = end;
  }
  return { rows, total: cursor };
}

function msStatus(m: Milestone, ts: Task[]) {
  const mine = ts.filter(x => x.m === m.id);
  if (m.approved) return "done";
  if (mine.length && mine.every(x => x.status === "done")) return "ready to approve";
  if (mine.some(x => x.status !== "pending")) return "in progress";
  return "pending";
}

function packSprints(ms: Milestone[], ts: Task[], form: { weeks: number; capacity: number; start: string }): Sprint[] {
  const ordered = [...ms].sort((a, b) => a.order - b.order).flatMap(m => ts.filter(x => x.m === m.id));
  const out: Sprint[] = [];
  let cur: Task[] = [], load = 0;
  const flush = () => {
    if (!cur.length) return;
    const i = out.length, start = addDays(form.start, i * form.weeks * 7);
    out.push({
      start, end: addDays(start, form.weeks * 7 - 1), task_ids: cur.map(x => x.id), tasks: cur.map(x => x.title),
      goal: `Deliver ${cur[0].title.toLowerCase()}${cur.length > 1 ? ` and ${cur.length - 1} more` : ""}`,
      phases: {
        plan: `Agree scope and owners for ${cur.length} task${cur.length === 1 ? "" : "s"}.`,
        code: `Build: ${cur.slice(0, 2).map(x => x.title).join("; ")}.`,
        deploy: "Release to staging, then production once checks pass.",
        monitor: "Watch errors and usage; log follow-ups for the next sprint.",
      },
    });
    cur = []; load = 0;
  };
  for (const task of ordered) {
    if (cur.length && load + task.days > form.capacity) flush();
    cur.push(task); load += task.days;
  }
  flush();
  return out;
}

/* ---------------- store ---------------- */

function useStore() {
  const [projects, setProjects] = useState(SEED_PROJECTS);
  const [milestones, setMilestones] = useState(SEED_MILESTONES);
  const [tasks, setTasks] = useState(SEED_TASKS);
  const [members, setMembers] = useState(SEED_MEMBERS);
  const [tests, setTests] = useState<TestCase[]>([]);
  const [sprints, setSprints] = useState<Record<number, Sprint[]>>({});
  const [gen, setGen] = useState<Record<string, boolean>>({});
  const [activity, setActivity] = useState<string[]>(["Lead was added to Group 7", "Tunde was assigned “Build the accounts API”"]);
  const [used, setUsed] = useState(157_690);
  const [plan, setPlan] = useState("Pro");
  const [name, setName] = useState(ME);
  const [role, setRole] = useState<Role>("owner");
  const [nav, setNav] = useState<Nav>({ view: "dashboard", pid: 1, tab: "overview", mid: 1 });
  const [openTask, setOpenTask] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; bad: boolean } | null>(null);

  const quota = PLANS[plan].quota;
  const manager = role !== "member";
  const say = (msg: string, bad = false) => setToast({ msg, bad });
  const log = (m: string) => setActivity(a => [m, ...a].slice(0, 12));
  const go = (patch: Partial<Nav>) => { setNav(n => ({ ...n, ...patch })); setToast(null); };
  const spend = (n: number) => {
    if (used + n > quota) { say("Out of demo tokens. Switch plan in Settings or reset the demo.", true); return false; }
    setUsed(u => u + n); return true;
  };
  const needManager = () => { if (!manager) { say("Only a project manager or team lead can do that. Change “Viewing as” at the top.", true); return true; } return false; };
  const patchTask = (id: number, p: Partial<Task>) => setTasks(ts => ts.map(x => x.id === id ? { ...x, ...p } : x));
  const taskOf = (id: number) => tasks.find(x => x.id === id);

  const buildPlan = (p: Project) => {
    if (!spend(COST.plan)) return;
    const subject = p.brief.split(/\s+/).slice(0, 4).join(" ").replace(/[.,;:]$/, "").toLowerCase();
    const who = members.map(m => m.name);
    const ids = [nid(), nid(), nid()];
    const newMs: Milestone[] = [
      { id: ids[0], pid: p.id, order: 1, title: "Plan and requirements", criteria: "Scope, users and success measures are written down and agreed.", approved: false },
      { id: ids[1], pid: p.id, order: 2, title: "Build the core", criteria: `The main features of ${subject} work end to end.`, approved: false },
      { id: ids[2], pid: p.id, order: 3, title: "Test and launch", criteria: "Main scenarios pass testing and the release is signed off.", approved: false },
    ];
    const spec: [number, string, number, Priority][] = [
      [0, "Write the requirements", 3, "high"], [0, "Design the main screens", 4, "normal"],
      [1, `Build the core of ${subject}`, 6, "high"], [1, "Connect the pieces", 4, "normal"],
      [2, "Test the main scenarios", 3, "normal"], [2, "Final sign-off", 2, "normal"],
    ];
    let due = 0;
    const newTasks: Task[] = spec.map(([mi, title, days, priority], i) => {
      due += days;
      return { id: nid(), pid: p.id, m: ids[mi], title, status: "pending", assignee: who[i % who.length], days, priority, due, comments: [], docs: [] };
    });
    setMilestones(ms => [...ms.filter(x => x.pid !== p.id), ...newMs]);
    setTasks(ts => [...ts.filter(x => x.pid !== p.id), ...newTasks]);
    setTests(x => x.filter(c => c.pid !== p.id));
    setSprints(x => { const { [p.id]: _drop, ...rest } = x; return rest; });
    setGen(g => Object.fromEntries(Object.entries(g).filter(([k]) => !k.startsWith(`${p.id}:`))));
    log(`Plan generated for “${p.name}”`);
    say(`Plan created: 3 milestones, 6 tasks. ${COST.plan.toLocaleString()} tokens used.`);
  };

  return {
    projects, milestones, tasks, members, tests, sprints, gen, activity, used, plan, name, role, nav, openTask, toast,
    quota, manager, say, go, setName, setRole, setOpenTask, taskOf, log,
    setPlan: (p: string) => { setPlan(p); say(`Switched to ${p}. No payment is taken in the demo.`); },

    createProject(pname: string, brief: string, withPlan: boolean) {
      const p: Project = { id: nid(), name: pname, brief, actors: ["User", "Admin"], objects: ["User", "Interface", "Server", "Database"] };
      setProjects(x => [p, ...x]);
      log(`Project “${pname}” created`);
      setNav(n => ({ ...n, view: "project", pid: p.id, tab: "overview" }));
      if (withPlan) { if (manager) buildPlan(p); else say("Project created. Only a lead can generate the plan.", true); }
      else say("Project created. Click “Generate plan” to get milestones.");
    },
    generatePlan(pid: number) {
      if (needManager()) return;
      const p = projects.find(x => x.id === pid); if (p) buildPlan(p);
    },
    setStatus(id: number, status: Status) { patchTask(id, { status }); const x = taskOf(id); if (x) log(`“${x.title}” moved to ${STATUS_LABEL[status].toLowerCase()}`); },
    setDays: (id: number, days: number) => patchTask(id, { days: Math.min(90, Math.max(1, days || 1)) }),
    setAssignee(id: number, assignee: string) { patchTask(id, { assignee }); const x = taskOf(id); if (x) log(`“${x.title}” assigned to ${assignee || "nobody"}`); },
    setPriority: (id: number, priority: Priority) => patchTask(id, { priority }),
    addComment(id: number, body: string) {
      const x = taskOf(id); if (!x || !body.trim()) return;
      patchTask(id, { comments: [...x.comments, { id: nid(), author: name, body: body.trim() }] });
    },
    submitDoc(id: number, doc: string) {
      const x = taskOf(id); if (!x || !doc.trim()) return;
      patchTask(id, { docs: [...x.docs, { id: nid(), name: doc.trim(), by: name, state: "submitted" }] });
      log(`${name} submitted “${doc.trim()}” for sign-off`);
    },
    approveDoc(tid: number, did: number) {
      if (needManager()) return;
      const x = taskOf(tid); if (!x) return;
      patchTask(tid, { docs: x.docs.map(d => d.id === did ? { ...d, state: "approved" as const } : d) });
      const d = x.docs.find(y => y.id === did);
      log(`${d?.name} signed off`); say(`Signed off “${d?.name}”.`);
    },
    approveMilestone(mid: number) {
      if (needManager()) return;
      setMilestones(ms => ms.map(m => m.id === mid ? { ...m, approved: true } : m));
      const m = milestones.find(x => x.id === mid);
      log(`Milestone “${m?.title}” approved`); say(`Milestone “${m?.title}” approved.`);
    },
    generateDiagram(pid: number, tab: Tab) {
      if (!spend(COST.diagram)) return;
      if (tab === "tests") {
        const ms = milestones.filter(m => m.pid === pid);
        const pool = tasks.filter(x => x.pid === pid);
        const started = pool.filter(x => x.status !== "pending");
        const base = started.length ? started : pool;
        const cases: TestCase[] = base.map((task, i) => ({
          id: nid(), pid, m: ms.find(m => m.id === task.m)?.order ?? 1, title: `${task.title} works as described`,
          type: ["functional", "integration", "regression"][i % 3], priority: task.priority === "normal" ? "medium" : "high", status: "not run",
          steps: [`Open the area for “${task.title}”`, "Follow the main scenario with valid data", "Repeat with invalid or missing data"],
          expected: "The result matches the milestone's acceptance criteria and errors are clear.",
        }));
        setTests(x => [...x.filter(c => c.pid !== pid), ...cases]);
      }
      setGen(g => ({ ...g, [`${pid}:${tab}`]: true }));
      say(`Generated. ${COST.diagram.toLocaleString()} tokens used.`);
    },
    setTestStatus: (id: number, status: string) => setTests(x => x.map(c => c.id === id ? { ...c, status } : c)),
    generateSprints(pid: number, form: { weeks: number; capacity: number; start: string }) {
      if (!spend(COST.sprints)) return;
      setSprints(x => ({ ...x, [pid]: packSprints(milestones.filter(m => m.pid === pid), tasks.filter(y => y.pid === pid), form) }));
      say(`Sprints generated. ${COST.sprints.toLocaleString()} tokens used.`);
    },
    addMember(mname: string, email: string, discipline: string) {
      if (needManager()) return;
      setMembers(ms => [...ms, { id: nid(), name: mname.trim(), email, discipline, role: "member" }]);
      log(`${mname.trim()} was added to Group 7`);
    },
    updateMember(id: number, p: Partial<Member>) { if (needManager()) return; setMembers(ms => ms.map(m => m.id === id ? { ...m, ...p } : m)); },
    removeMember(id: number) {
      if (needManager()) return;
      const m = members.find(x => x.id === id);
      setMembers(ms => ms.filter(x => x.id !== id));
      setTasks(ts => ts.map(x => x.assignee === m?.name ? { ...x, assignee: "" } : x));
      log(`${m?.name} was removed from Group 7`);
    },
    exportData() {
      const blob = new Blob([JSON.stringify({ projects, milestones, tasks, members }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "qweillo-demo-export.json"; a.click(); URL.revokeObjectURL(a.href);
    },
  };
}
type Store = ReturnType<typeof useStore>;

/* ---------------- small UI bits ---------------- */

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return <div className="p-4 rounded card"><div className="text-xs text-slate-500">{label}</div><div className="text-lg font-semibold mt-1">{value}</div></div>;
}
function Bar2({ pct, color = "#5B21F5" }: { pct: number; color?: string }) {
  return <div className="h-2 rounded bg-slate-100 overflow-hidden"><div className="h-full transition-all duration-500" style={{ width: `${Math.min(100, pct)}%`, background: color }} /></div>;
}
const progress = (ts: Task[]) => (ts.length ? Math.round((ts.filter(x => x.status === "done").length / ts.length) * 100) : 0);

/* ---------------- root ---------------- */

export default function Demo() {
  const [k, setK] = useState(0);
  return <DemoInner key={k} onReset={() => setK(k + 1)} />;
}

function DemoInner({ onReset }: { onReset: () => void }) {
  const s = useStore();
  const { view } = s.nav;
  const openT = s.openTask !== null ? s.taskOf(s.openTask) : undefined;
  const pct = Math.min(100, (s.used / s.quota) * 100);
  return (
    <div className="max-w-6xl mx-auto px-5 py-6 space-y-5">
      <div className="rounded-xl bg-[#F1EDFF] border border-[#5B21F5]/20 px-4 py-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold text-[#5B21F5]">Live demo</span>
        <span className="text-slate-700">Sample data. Nothing is saved.</span>
        <label className="flex items-center gap-2 ml-auto">Viewing as
          <select className="p-1 rounded input" value={s.role} onChange={e => s.setRole(e.target.value as Role)}>
            {(Object.keys(ROLE_LABEL) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </label>
        <span className="text-xs text-slate-600" title="Monthly tokens used">{s.used.toLocaleString()} tokens ({pct.toFixed(1)}%)</span>
        <button onClick={onReset} className="px-3 py-1.5 btn btn-soft text-xs">Reset demo</button>
        <Link to="/signup" className="px-3 py-1.5 btn btn-primary text-xs">Sign up free</Link>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Demo sections">
        {VIEWS.map(([v, label]) => {
          const on = view === v || (v === "projects" && (view === "project" || view === "milestone"));
          return <button key={v} onClick={() => s.go({ view: v })} className={`px-3 py-2 btn ${on ? "btn-primary" : "btn-soft"}`}>{label}</button>;
        })}
      </nav>

      {s.toast && <p role="status" className={`text-sm font-medium ${s.toast.bad ? "text-red-600" : "text-emerald-700"}`}>{s.toast.msg}</p>}

      {view === "dashboard" && <DashboardView s={s} />}
      {view === "projects" && <ProjectsView s={s} />}
      {view === "project" && <ProjectView s={s} />}
      {view === "milestone" && <MilestoneView s={s} />}
      {view === "teams" && <TeamsView s={s} />}
      {view === "workload" && <WorkloadView s={s} />}
      {view === "settings" && <SettingsView s={s} />}
      {view === "contact" && <ContactView />}

      {openT && <TaskDetail s={s} task={openT} />}
    </div>
  );
}

/* ---------------- dashboard ---------------- */

function DashboardView({ s }: { s: Store }) {
  const [brief, setBrief] = useState("");
  const pct = Math.min(100, (s.used / s.quota) * 100);
  const mentions = s.tasks.flatMap(x => x.comments.filter(c => c.body.includes(`@${ME}`)).map(c => ({ c, x })));
  const signoffs = s.tasks.flatMap(x => x.docs.filter(d => d.state === "submitted").map(d => ({ d, x })));
  const start = () => {
    const text = brief.trim(); if (!text) return;
    s.createProject(cut(text, 46), text, true); setBrief("");
  };
  return (
    <div className="space-y-6">
      <Hero title={<>Welcome, {s.name}</>} sub={<>ada@example.com</>} />
      <div className="grid md:grid-cols-3 gap-4">
        <Stat label="Projects" value={s.projects.length} />
        <Stat label="Plan" value={s.plan} />
        <Stat label="Tokens used" value={`${s.used.toLocaleString()} / ${s.quota.toLocaleString()}`} />
      </div>
      <div>
        <div className="text-xs text-slate-600 mb-1">Monthly token usage ({pct.toFixed(1)}%)</div>
        <Bar2 pct={pct} />
        <div className="text-xs text-slate-500 mt-1">Renews on the 1st of next month</div>
      </div>

      <div className="p-4 rounded card">
        <h2 className="text-lg font-semibold">Quick start: describe a project</h2>
        <p className="text-sm text-slate-600 mt-1">Type a short brief. Qweillo creates the project and its plan.</p>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input className="flex-1 p-2 rounded input" aria-label="Project brief" value={brief} onChange={e => setBrief(e.target.value)}
            onKeyDown={e => e.key === "Enter" && start()} placeholder="e.g. A campus events portal with ticketing" />
          <button className="px-4 py-2 btn btn-primary disabled:opacity-50" disabled={!brief.trim()} onClick={start}>Generate plan</button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {mentions.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold mb-2">Mentions</h2>
              <ul className="space-y-2">
                {mentions.map(({ c, x }) => (
                  <li key={c.id} className="p-3 rounded card text-sm">
                    <button className="font-semibold hover:underline" onClick={() => s.setOpenTask(x.id)}>{x.title}</button>
                    <span className="text-xs text-slate-500"> · {s.projects.find(p => p.id === x.pid)?.name} · {c.author}</span>
                    <p className="text-slate-600 line-clamp-2">{c.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold">Recent projects</h2>
              <button className="px-3 py-2 btn btn-primary text-sm" onClick={() => s.go({ view: "projects" })}>Manage projects</button>
            </div>
            <ul className="space-y-2">
              {s.projects.slice(0, 5).map(p => (
                <li key={p.id} className="p-3 rounded card">
                  <div className="flex justify-between">
                    <button className="hover:underline text-left" onClick={() => s.go({ view: "project", pid: p.id, tab: "overview" })}>{p.name}</button>
                    <span className="text-xs text-slate-500">{progress(s.tasks.filter(x => x.pid === p.id))}% done</span>
                  </div>
                  <div className="mt-2"><Bar2 pct={progress(s.tasks.filter(x => x.pid === p.id))} color="#10A760" /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <aside className="space-y-4">
          <div className="p-4 rounded card">
            <h2 className="font-bold">Waiting for sign-off ({signoffs.length})</h2>
            <ul className="mt-3 space-y-3">
              {signoffs.map(({ d, x }) => (
                <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                  <div><div className="font-semibold">{d.name}</div><div className="text-xs text-slate-500">from {d.by}</div></div>
                  <button className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#5B21F5] text-white" onClick={() => s.approveDoc(x.id, d.id)}>Approve</button>
                </li>
              ))}
              {!signoffs.length && <li className="text-xs text-slate-500">All caught up. Submit a document from any task to see it here.</li>}
            </ul>
          </div>
          <div className="p-4 rounded card">
            <h2 className="font-bold">Recent activity</h2>
            <ul className="mt-2 text-sm text-slate-600 space-y-1">{s.activity.slice(0, 6).map((a, i) => <li key={i}>{a}</li>)}</ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ---------------- projects ---------------- */

function ProjectsView({ s }: { s: Store }) {
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="md:col-span-2"><Hero title="Projects" /></div>
      <div>
        <h2 className="text-xl font-semibold mb-3">New project</h2>
        <input className="w-full p-2 mb-2 rounded input" placeholder="Name" value={name} onChange={e => setName(e.target.value)} />
        <textarea className="w-full p-2 mb-2 h-40 rounded input" placeholder="Brief" value={brief} onChange={e => setBrief(e.target.value)} />
        <button className="px-4 py-2 btn btn-primary disabled:opacity-50" disabled={!name || !brief}
          onClick={() => { s.createProject(name, brief, false); setName(""); setBrief(""); }}>Create project</button>
      </div>
      <ul className="space-y-2">
        {s.projects.map(p => {
          const ts = s.tasks.filter(x => x.pid === p.id);
          return (
            <li key={p.id} className="p-3 rounded card">
              <button className="font-medium hover:underline" onClick={() => s.go({ view: "project", pid: p.id, tab: "overview" })}>{p.name}</button>
              <span className="ml-2 text-xs text-slate-500">{s.milestones.filter(m => m.pid === p.id).length} milestones · {ts.length} tasks</span>
              <div className="mt-2"><Bar2 pct={progress(ts)} color="#10A760" /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------- project (tabs) ---------------- */

function ProjectView({ s }: { s: Store }) {
  const p = s.projects.find(x => x.id === s.nav.pid);
  if (!p) return <p>Project not found.</p>;
  const tab = s.nav.tab as Tab;
  const ms = s.milestones.filter(m => m.pid === p.id);
  const ts = s.tasks.filter(x => x.pid === p.id);
  return (
    <div className="space-y-4">
      <button className="text-sm text-violet-700" onClick={() => s.go({ view: "projects" })}>← all projects</button>
      <Hero title={p.name} sub={p.brief.slice(0, 200)}>
        <button className="px-3 py-2 btn btn-primary" onClick={() => s.generatePlan(p.id)}>{ms.length ? "Replace the plan" : "Generate plan"}</button>
      </Hero>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([k, label]) => <button key={k} onClick={() => s.go({ tab: k })} className={`px-3 py-2 btn ${k === tab ? "btn-primary" : "btn-soft"}`}>{label}</button>)}
      </div>
      {!ms.length ? <p className="text-slate-500">No milestones yet. Click “Generate plan”.</p> : (
        <>
          {tab === "overview" && <Overview s={s} ms={ms} ts={ts} />}
          {tab === "gantt" && <GanttPanel s={s} ms={ms} ts={ts} />}
          {tab === "usecase" && <Diagram s={s} p={p} tab="usecase" ts={ts} />}
          {tab === "collab" && <Diagram s={s} p={p} tab="collab" ts={ts} />}
          {tab === "tests" && <Diagram s={s} p={p} tab="tests" ts={ts} />}
          {tab === "forecast" && <ForecastPanel ms={ms} ts={ts} />}
          {tab === "sprints" && <SprintsPanel s={s} p={p} ms={ms} ts={ts} />}
        </>
      )}
    </div>
  );
}

function Overview({ s, ms, ts }: { s: Store; ms: Milestone[]; ts: Task[] }) {
  const cols: Status[] = ["pending", "running", "done"];
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-semibold mb-2">Task board</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {cols.map(c => (
            <div key={c} className="rounded-xl bg-slate-50 p-3">
              <div className="text-sm font-semibold mb-2">{STATUS_LABEL[c]} <span className="text-slate-500 font-normal">({ts.filter(x => x.status === c).length})</span></div>
              <ul className="space-y-2">
                {ts.filter(x => x.status === c).map(x => (
                  <li key={x.id} className="p-2 rounded card text-sm">
                    <button className="font-medium text-left hover:underline" onClick={() => s.setOpenTask(x.id)}>{x.title}</button>
                    <div className="text-xs text-slate-500 mt-1">{x.assignee || "Unassigned"} · {x.days}d{x.priority !== "normal" && ` · ${x.priority}`}</div>
                    <div className="mt-2 flex gap-1">
                      {cols.filter(o => o !== c).map(o => (
                        <button key={o} className="px-2 py-0.5 btn btn-soft text-xs" onClick={() => s.setStatus(x.id, o)}>→ {STATUS_LABEL[o]}</button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 className="font-semibold mb-2">Milestones</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ms.map(m => (
            <button key={m.id} onClick={() => s.go({ view: "milestone", mid: m.id })} className="block text-left p-4 rounded card hover:border-violet-500 transition">
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500">#{m.order}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100">{msStatus(m, ts)}</span>
              </div>
              <h3 className="font-medium mt-2">{m.title}</h3>
              <p className="text-xs text-slate-600 mt-1 line-clamp-2">{m.criteria}</p>
              <div className="text-xs mt-2 text-slate-500">{ts.filter(x => x.m === m.id).length} tasks</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function GanttPanel({ s, ms, ts }: { s: Store; ms: Milestone[]; ts: Task[] }) {
  const box = useRef<HTMLDivElement>(null);
  const { rows, total } = schedule(ms, ts);
  const base = useRef(Date.now() - 8 * 86400000).current;
  const day = Math.max(24, 640 / Math.max(total, 1)), W = 260 + total * day + 40;
  const date = (n: number) => new Date(base + n * 86400000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const step = Math.ceil(60 / day);
  const download = () => {
    const svg = box.current?.querySelector("svg"); if (!svg) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    a.download = "gantt.svg"; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><button className="px-3 py-2 btn btn-soft" onClick={download}>Download SVG</button></div>
      <div ref={box} className="card rounded p-4 overflow-x-auto">
        <svg xmlns="http://www.w3.org/2000/svg" width={W} height={rows.length * 30 + 40} fontSize="12" fill="#0A0F2C">
          {Array.from({ length: Math.ceil(total / step) }, (_, i) => (
            <g key={i}>
              <text x={260 + i * step * day} y={14}>{date(i * step)}</text>
              <line x1={260 + i * step * day} x2={260 + i * step * day} y1={20} y2={rows.length * 30 + 30} stroke="#e2e8f0" />
            </g>
          ))}
          {rows.map((r, i) => (
            <g key={r.task.id} transform={`translate(0 ${30 + i * 30})`}>
              <text y={15}>M{r.m.order} · {cut(r.task.title, 32)}</text>
              <rect x={260 + r.start * day} width={r.days * day - 2} height={20} rx={5} fill={r.task.status === "done" ? "#10A760" : "#5B21F5"}>
                <title>{`${r.task.title}: ${r.task.assignee || "unassigned"}, ${date(r.start)}, ${r.days} days`}</title>
              </rect>
              <text x={266 + r.start * day} y={14} fill="#fff">{cut(r.task.assignee || "—", Math.max(2, Math.floor(r.days * day / 8)))}</text>
            </g>
          ))}
        </svg>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer">Edit durations (days)</summary>
          {rows.map(r => (
            <label key={r.task.id} className="flex items-center gap-2 mt-1">
              <input type="number" min={1} max={90} value={r.task.days} className="w-16 p-1 rounded input" onChange={e => s.setDays(r.task.id, Number(e.target.value))} />
              {r.task.title}
            </label>
          ))}
        </details>
      </div>
    </div>
  );
}

/* generated diagrams: use case, collaboration, tests */
function Diagram({ s, p, tab, ts }: { s: Store; p: Project; tab: "usecase" | "collab" | "tests"; ts: Task[] }) {
  const box = useRef<HTMLDivElement>(null);
  const done = !!s.gen[`${p.id}:${tab}`];
  const download = () => {
    const svg = box.current?.querySelector("svg"); if (!svg) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    a.download = `${tab}.svg`; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2 justify-end">
        <button className="px-3 py-2 btn btn-gold" onClick={() => s.generateDiagram(p.id, tab)}>{done ? "Regenerate" : "Generate"} ({COST.diagram.toLocaleString()} tokens)</button>
        {tab !== "tests" && done && <button className="px-3 py-2 btn btn-soft" onClick={download}>Download SVG</button>}
      </div>
      <div ref={box} className="card rounded p-4 overflow-x-auto">
        {!done ? "Nothing yet. Click Generate." :
          tab === "usecase" ? <UseCases p={p} ts={ts} /> :
          tab === "collab" ? <Collab p={p} /> :
          <Tests s={s} p={p} />}
      </div>
    </div>
  );
}

function UseCases({ p, ts }: { p: Project; ts: Task[] }) {
  const ucs = ts.slice(0, 6).map((x, i) => ({ name: x.title, actors: [p.actors[i % p.actors.length], p.actors[(i + 1) % p.actors.length]] }));
  const H = Math.max(ucs.length * 70, p.actors.length * 110) + 60;
  const ay = (i: number) => ((i + 0.5) * (H - 40)) / p.actors.length + 10;
  const uy = (i: number) => 75 + i * 70;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={700} height={H} fontSize="12" textAnchor="middle" fill="#0A0F2C">
      <rect x={260} y={5} width={420} height={H - 10} fill="none" stroke="#0A0F2C" />
      <text x={470} y={25} fontWeight="bold">{p.name}</text>
      {ucs.map((u, i) => u.actors.map(n => <line key={i + n} x1={100} y1={ay(p.actors.indexOf(n))} x2={340} y2={uy(i)} stroke="#64748b" />))}
      {ucs.map((u, i) => (
        <g key={i}>
          <ellipse cx={470} cy={uy(i)} rx={130} ry={28} fill="#F1EDFF" stroke="#5B21F5" />
          <text x={470} y={uy(i) + 4}>{cut(u.name, 36)}</text>
        </g>
      ))}
      {p.actors.map((a, i) => (
        <g key={a} transform={`translate(70 ${ay(i)})`}>
          <circle cy={-22} r={9} fill="none" stroke="#0A0F2C" />
          <path d="M0 -13V10M-15 -5H15M0 10L-12 28M0 10L12 28" stroke="#0A0F2C" fill="none" />
          <text y={44}>{cut(a, 18)}</text>
        </g>
      ))}
    </svg>
  );
}

function Collab({ p }: { p: Project }) {
  const o = p.objects;
  const messages = [
    { source: o[0], target: o[1], label: "opens the page" }, { source: o[1], target: o[2], label: "sends request" },
    { source: o[2], target: o[3], label: "reads and writes" }, { source: o[3], target: o[2], label: "returns data" },
    { source: o[2], target: o[1], label: "sends response" }, { source: o[1], target: o[0], label: "shows result" },
  ];
  const pos = (n: string) => {
    const a = (o.indexOf(n) / o.length) * 2 * Math.PI - Math.PI;
    return [450 + 330 * Math.cos(a), 320 + 250 * Math.sin(a)];
  };
  const pairs: Record<string, (typeof messages[number] & { n: number })[]> = {};
  messages.forEach((m, i) => (pairs[[m.source, m.target].sort().join("|")] ||= []).push({ ...m, n: i + 1 }));
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={900} height={640} fontSize="12" textAnchor="middle" fill="#0A0F2C">
      {Object.entries(pairs).map(([key, list]) => {
        const [a, b] = key.split("|").map(pos);
        const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
        return (
          <g key={key}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#94a3b8" />
            {list.map((m, i) => (
              <text key={m.n} x={x} y={y + i * 15} stroke="#fff" strokeWidth={4} paintOrder="stroke">{m.n}: {cut(m.label, 22)} → {cut(m.target, 12)}</text>
            ))}
          </g>
        );
      })}
      {o.map(n => {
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

function Tests({ s, p }: { s: Store; p: Project }) {
  const cases = s.tests.filter(c => c.pid === p.id);
  const count = (st: string) => cases.filter(c => c.status === st).length;
  const run = count("passed") + count("failed");
  const orders = s.milestones.filter(m => m.pid === p.id).map(m => m.order);
  const missing = orders.filter(o => !cases.some(c => c.m === o));
  return (
    <div className="space-y-3 text-sm">
      <p><b>{cases.length}</b> cases · {count("passed")} passed · {count("failed")} failed · {count("blocked")} blocked · {count("not run")} not run · pass rate {run ? Math.round((count("passed") / run) * 100) + "%" : "—"}</p>
      <p>{missing.length ? `Coverage gap: no tests for milestone ${missing.join(", ")}. Regenerate once that work is underway.` : "Every milestone has at least one test."}</p>
      {cases.map((c, i) => (
        <details key={c.id} className="border-t border-slate-100 pt-2">
          <summary className="cursor-pointer">TC-{i + 1} · M{c.m} · {c.title} <span className="text-slate-500">({c.type}, {c.priority}, {c.status})</span></summary>
          <ol className="list-decimal ml-6 my-2">{c.steps.map((st, j) => <li key={j}>{st}</li>)}</ol>
          <p className="mb-2">Expected: {c.expected}</p>
          <select className="p-1 rounded input" value={c.status} onChange={e => s.setTestStatus(c.id, e.target.value)}>
            {["not run", "passed", "failed", "blocked"].map(x => <option key={x}>{x}</option>)}
          </select>
        </details>
      ))}
    </div>
  );
}

function ForecastPanel({ ms, ts }: { ms: Milestone[]; ts: Task[] }) {
  const RATE = 0.00042;
  const lines = [...ms].sort((a, b) => a.order - b.order).map(m => {
    const mine = ts.filter(x => x.m === m.id);
    const forecast = mine.reduce((a, x) => a + x.days * RATE, 0);
    const actual = mine.reduce((a, x) => a + (x.status === "done" ? x.days * RATE * (0.9 + (x.id % 3) * 0.08) : x.status === "running" ? x.days * RATE * 0.4 : 0), 0);
    return { m, forecast, actual, variance: actual - forecast };
  });
  const sum = (k: "forecast" | "actual" | "variance") => lines.reduce((a, l) => a + l[k], 0);
  const chart = lines.map(l => ({ name: `#${l.m.order} ${l.m.title.slice(0, 20)}`, forecast: Number(l.forecast.toFixed(6)), actual: Number(l.actual.toFixed(6)) }));
  return (
    <div>
      <div className="grid md:grid-cols-4 gap-4 mb-6">
        <Stat label="Forecast" value={`$${sum("forecast").toFixed(6)}`} />
        <Stat label="Actual" value={`$${sum("actual").toFixed(6)}`} />
        <Stat label="Variance" value={`$${sum("variance").toFixed(6)}`} />
        <Stat label="Cloud-equiv" value={`$${(sum("forecast") * 3.2).toFixed(6)}`} />
      </div>
      <div className="h-96 bg-[#0A0F2C] rounded-3xl p-5 shadow-2xl shadow-violet-900/25">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart}>
            <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12 }} />
            <Legend />
            <Bar dataKey="forecast" fill="#5B21F5" />
            <Bar dataKey="actual" fill="#10b981" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="mt-6 w-full text-sm">
        <thead className="text-slate-600 border-b border-slate-200">
          <tr><th className="text-left p-2">Milestone</th><th className="text-left p-2">Status</th><th className="text-right p-2">Forecast</th><th className="text-right p-2">Actual</th><th className="text-right p-2">Variance</th></tr>
        </thead>
        <tbody>
          {lines.map(l => (
            <tr key={l.m.id} className="border-b border-slate-100">
              <td className="p-2">{l.m.title}</td>
              <td className="p-2 text-slate-600">{msStatus(l.m, ts.filter(x => x.m === l.m.id))}</td>
              <td className="p-2 text-right">${l.forecast.toFixed(6)}</td>
              <td className="p-2 text-right">${l.actual.toFixed(6)}</td>
              <td className={`p-2 text-right ${l.variance > 0 ? "text-red-600" : "text-emerald-700"}`}>${l.variance.toFixed(6)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-500">Demo costs are illustrative. Mark tasks done on the board to watch actuals change.</p>
    </div>
  );
}

function SprintsPanel({ s, p, ms, ts }: { s: Store; p: Project; ms: Milestone[]; ts: Task[] }) {
  const [form, setForm] = useState({ weeks: 2, capacity: 10, start: today() });
  const list = s.sprints[p.id];
  const done = new Set(ts.filter(x => x.status === "done").map(x => x.id));
  void ms;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>Start<input type="date" className="block p-2 rounded input" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></label>
        <label>Weeks each<input type="number" min={1} max={6} className="block w-24 p-2 rounded input" value={form.weeks} onChange={e => setForm({ ...form, weeks: Math.max(1, Number(e.target.value) || 1) })} /></label>
        <label>Capacity (task-days)<input type="number" min={1} className="block w-32 p-2 rounded input" value={form.capacity} onChange={e => setForm({ ...form, capacity: Math.max(1, Number(e.target.value) || 1) })} /></label>
        <button className="px-3 py-2 btn btn-primary" disabled={!form.start} onClick={() => s.generateSprints(p.id, form)}>{list ? "Regenerate" : "Generate sprints"} ({COST.sprints.toLocaleString()} tokens)</button>
      </div>
      {list?.map((sp, i) => (
        <section key={i} className="card rounded p-4">
          <h2 className="font-semibold">Sprint {i + 1} · {sp.start} to {sp.end}</h2>
          <p className="text-sm text-slate-600">{sp.goal}</p>
          <p className="text-xs text-slate-500 mt-1">{sp.task_ids.filter(id => done.has(id)).length} of {sp.task_ids.length} tasks done</p>
          <ul className="list-disc ml-5 my-2 text-sm">{sp.tasks.map((x, j) => <li key={j}>{x}{done.has(sp.task_ids[j]) && " ✓"}</li>)}</ul>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-sm">
            {Object.entries(sp.phases).map(([phase, what]) => (
              <div key={phase} className="p-2 rounded-lg bg-violet-50"><b className="capitalize">{phase}</b><p className="text-slate-700">{what}</p></div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ---------------- milestone + task detail ---------------- */

function MilestoneView({ s }: { s: Store }) {
  const m = s.milestones.find(x => x.id === s.nav.mid);
  if (!m) return <p>Milestone not found.</p>;
  const mine = s.tasks.filter(x => x.m === m.id);
  const ready = mine.length > 0 && mine.every(x => x.status === "done");
  return (
    <div className="max-w-3xl space-y-3">
      <button className="text-sm text-violet-700" onClick={() => s.go({ view: "project", pid: m.pid, tab: "overview" })}>← back to project</button>
      <Hero title={m.title} sub={<>status: <b>{msStatus(m, mine)}</b></>} />
      <p className="text-sm text-slate-700">{m.criteria}</p>
      <button className="px-3 py-2 btn btn-primary disabled:opacity-50" disabled={!ready || m.approved} onClick={() => s.approveMilestone(m.id)}>
        {m.approved ? "Approved" : "Approve milestone"}
      </button>
      {!ready && !m.approved && <p className="text-xs text-slate-500">Every task must be done before the milestone can be approved.</p>}
      <h3 className="font-semibold">Tasks</h3>
      <ul className="space-y-2">
        {mine.map(x => (
          <li key={x.id} className="p-2 rounded card text-sm">
            <select aria-label="Status" className="mr-2 p-1 rounded input" value={x.status} onChange={e => s.setStatus(x.id, e.target.value as Status)}>
              {(Object.keys(STATUS_LABEL) as Status[]).map(k => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
            </select>
            {x.title}
            <button className="ml-2 px-2 py-0.5 btn btn-soft text-xs" onClick={() => s.setOpenTask(x.id)}>Details &amp; comments</button>
            <span className="ml-2 text-xs text-slate-500">{x.assignee || "Unassigned"}</span>
            {x.docs.map(d => <span key={d.id} className={`ml-2 text-xs ${d.state === "approved" ? "text-emerald-700" : "text-amber-600"}`}>📄 {d.name} ({d.state})</span>)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TaskDetail({ s, task }: { s: Store; task: Task }) {
  const [text, setText] = useState("");
  const [doc, setDoc] = useState("");
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => s.setOpenTask(null)}>
      <aside role="dialog" aria-label="Task details" className="w-full max-w-md h-full bg-white p-5 overflow-y-auto space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-bold">{task.title}</h2>
          <button className="btn btn-soft px-3 py-1 text-sm" onClick={() => s.setOpenTask(null)}>Close</button>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label>Status
            <select className="block w-full p-2 rounded input" value={task.status} onChange={e => s.setStatus(task.id, e.target.value as Status)}>
              {(Object.keys(STATUS_LABEL) as Status[]).map(k => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
            </select>
          </label>
          <label>Assignee
            <select className="block w-full p-2 rounded input" value={task.assignee} onChange={e => s.setAssignee(task.id, e.target.value)}>
              <option value="">Unassigned</option>
              {s.members.map(m => <option key={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label>Priority
            <select className="block w-full p-2 rounded input" value={task.priority} onChange={e => s.setPriority(task.id, e.target.value as Priority)}>
              {["normal", "high", "urgent"].map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>Days
            <input type="number" min={1} max={90} className="block w-full p-2 rounded input" value={task.days} onChange={e => s.setDays(task.id, Number(e.target.value))} />
          </label>
        </div>

        <section>
          <h3 className="font-semibold mb-1">Documents</h3>
          <ul className="text-sm space-y-1">
            {task.docs.map(d => (
              <li key={d.id} className="flex items-center justify-between gap-2">
                <span>📄 {d.name} <span className="text-xs text-slate-500">by {d.by}</span></span>
                {d.state === "approved" ? <span className="text-xs font-bold text-emerald-700">✓ Signed off</span> :
                  <button className="text-xs font-bold px-2 py-1 rounded bg-[#5B21F5] text-white" onClick={() => s.approveDoc(task.id, d.id)}>Sign off</button>}
              </li>
            ))}
            {!task.docs.length && <li className="text-slate-500">Nothing submitted yet.</li>}
          </ul>
          <div className="mt-2 flex gap-2">
            <input className="flex-1 p-2 rounded input text-sm" placeholder="Document name, e.g. Test report" value={doc} onChange={e => setDoc(e.target.value)} />
            <button className="px-3 py-2 btn btn-soft text-sm" disabled={!doc.trim()} onClick={() => { s.submitDoc(task.id, doc); setDoc(""); }}>Submit</button>
          </div>
        </section>

        <section>
          <h3 className="font-semibold mb-1">Comments</h3>
          <ul className="space-y-2 text-sm">
            {task.comments.map(c => <li key={c.id} className="p-2 rounded bg-slate-50"><b>{c.author}</b><p className="text-slate-700">{c.body}</p></li>)}
            {!task.comments.length && <li className="text-slate-500">No comments yet. Mention someone with @Name.</li>}
          </ul>
          <div className="mt-2 flex gap-2">
            <input className="flex-1 p-2 rounded input text-sm" placeholder="Write a comment" value={text} onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { s.addComment(task.id, text); setText(""); } }} />
            <button className="px-3 py-2 btn btn-primary text-sm" disabled={!text.trim()} onClick={() => { s.addComment(task.id, text); setText(""); }}>Post</button>
          </div>
        </section>
      </aside>
    </div>
  );
}

/* ---------------- teams ---------------- */

function TeamsView({ s }: { s: Store }) {
  const [mname, setMname] = useState("");
  const [email, setEmail] = useState("");
  const [disc, setDisc] = useState("frontend");
  const isOwner = s.role === "owner";
  const count = (n: string, done: boolean) => s.tasks.filter(x => x.assignee === n && (x.status === "done") === done).length;
  return (
    <div className="space-y-6">
      <Hero title={<>Teams</>} />
      <div className="flex flex-wrap gap-2"><button className="px-3 py-2 btn btn-primary">Group 7</button></div>
      {s.manager && (
        <div className="flex flex-wrap gap-2">
          <input className="p-2 rounded input" placeholder="Member's name" value={mname} onChange={e => setMname(e.target.value)} />
          <input className="p-2 rounded input" type="email" placeholder="Member's account email" value={email} onChange={e => setEmail(e.target.value)} />
          <select className="p-2 rounded input" value={disc} onChange={e => setDisc(e.target.value)}>{DISCIPLINES.map(r => <option key={r}>{r}</option>)}</select>
          <button className="px-3 py-2 btn btn-primary" disabled={!mname.trim() || !email}
            onClick={() => { s.addMember(mname, email, disc); setMname(""); setEmail(""); }}>Add member</button>
        </div>
      )}
      <div className="card rounded overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500"><tr>{["Member", "Discipline", "Role", "Open", "Done", ""].map((h, i) => <th key={i} className="p-3">{h}</th>)}</tr></thead>
          <tbody>
            {s.members.map(m => (
              <tr key={m.id} className="border-t border-slate-100">
                <td className="p-3"><b>{m.name}</b><div className="text-slate-500">{m.email}</div></td>
                <td className="p-3">{s.manager ? (
                  <select className="p-1 rounded input" value={m.discipline} onChange={e => s.updateMember(m.id, { discipline: e.target.value })}>{DISCIPLINES.map(r => <option key={r}>{r}</option>)}</select>
                ) : m.discipline}</td>
                <td className="p-3">{isOwner && m.role !== "owner" ? (
                  <select className="p-1 rounded input" value={m.role} onChange={e => s.updateMember(m.id, { role: e.target.value as Role })}><option>member</option><option>admin</option></select>
                ) : m.role}</td>
                <td className="p-3">{count(m.name, false)}</td>
                <td className="p-3">{count(m.name, true)}</td>
                <td className="p-3">{m.role !== "owner" && (isOwner || (s.manager && m.role === "member")) && (
                  <button className="text-red-600" onClick={() => s.removeMember(m.id)}>Remove</button>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!s.manager && <p className="text-xs text-slate-500">Team members can see the team but not change it. Switch “Viewing as” to try the manager tools.</p>}
      <div>
        <h2 className="font-semibold mb-2">Recent activity</h2>
        <ul className="text-sm text-slate-600 space-y-1">{s.activity.map((a, i) => <li key={i}>{a}</li>)}</ul>
      </div>
    </div>
  );
}

/* ---------------- workload ---------------- */

const STATE = {
  over: { label: "Over capacity", chip: "bg-red-100 text-red-700", bar: "bg-red-500" },
  balanced: { label: "Balanced", chip: "bg-emerald-100 text-emerald-700", bar: "bg-[#5B21F5]" },
  under: { label: "Available", chip: "bg-sky-100 text-sky-700", bar: "bg-sky-400" },
} as const;

function WorkloadView({ s }: { s: Store }) {
  const [capacity, setCapacity] = useState(10);
  const cap = Math.min(Math.max(capacity || 1, 1), 200);
  const open = s.tasks.filter(x => x.status !== "done");
  const rows = s.members.map(m => {
    const mine = open.filter(x => x.assignee === m.name);
    const open_days = mine.reduce((a, x) => a + x.days, 0);
    const load = Math.round((open_days / cap) * 100);
    const state: keyof typeof STATE = load > 100 ? "over" : load < 40 ? "under" : "balanced";
    return {
      m, mine, open_days, load, state,
      urgent: mine.filter(x => x.priority !== "normal").length,
      overdue: mine.filter(x => x.due < 0).length,
      soon: mine.filter(x => x.due >= 0 && x.due <= 7).length,
    };
  });
  const unassigned = open.filter(x => !x.assignee);
  const over = rows.filter(r => r.state === "over"), free = rows.filter(r => r.state === "under");
  return (
    <div className="space-y-6">
      <Hero title={<>Workload</>} sub={<>Open work per person across the team's linked projects.</>} />
      <label className="text-sm block">Capacity (days of open work)<br />
        <input type="number" min={1} max={200} className="p-2 rounded input w-28" value={capacity} onChange={e => setCapacity(Number(e.target.value))} />
      </label>
      {over.length > 0 && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          <b>{over.length === 1 ? "1 person is" : `${over.length} people are`} over capacity:</b>{" "}
          {over.map(r => `${r.m.name} (${r.open_days}d of ${cap}d)`).join(", ")}.
          {free.length > 0 && <> Teammates with room: {free.map(r => r.m.name).join(", ")}. Open a task and reassign it to rebalance.</>}
        </div>
      )}
      <section>
        <h2 className="text-lg font-semibold mb-2">Group 7</h2>
        <div className="card rounded overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr>{["Member", "Load", "Open tasks", "High / urgent", "Overdue", "Due in 7 days", "Status"].map(h => <th key={h} className="p-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(r => {
                const st = STATE[r.state];
                return (
                  <tr key={r.m.id} className="border-t border-slate-100 align-top">
                    <td className="p-3"><b>{r.m.name}</b><div className="text-xs text-slate-500">{r.m.discipline}</div></td>
                    <td className="p-3 min-w-[12rem]">
                      <div className="h-2 rounded bg-slate-100 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(r.load, 100)} aria-label={`${r.m.name} load`}>
                        <div className={`h-full ${st.bar}`} style={{ width: `${Math.min(r.load, 100)}%` }} />
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{r.open_days}d of {cap}d · {r.load}%</div>
                    </td>
                    <td className="p-3" title={r.mine.map(x => x.title).join("\n")}>{r.mine.length}</td>
                    <td className="p-3">{r.urgent}</td>
                    <td className={`p-3 ${r.overdue ? "text-red-600 font-semibold" : ""}`}>{r.overdue}</td>
                    <td className="p-3">{r.soon}</td>
                    <td className="p-3"><span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${st.chip}`}>{st.label}</span></td>
                  </tr>
                );
              })}
              <tr className="border-t border-slate-100 bg-slate-50/60">
                <td className="p-3 text-slate-600" colSpan={2}><b>Unassigned</b></td>
                <td className="p-3">{unassigned.length}</td>
                <td className="p-3 text-slate-500" colSpan={4}>{unassigned.reduce((a, x) => a + x.days, 0)}d of open work nobody owns yet</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-slate-500">Days come from each task's schedule estimate, editable on the Gantt tab. Under 40% of capacity counts as available.</p>
    </div>
  );
}

/* ---------------- settings & billing ---------------- */

function SettingsView({ s }: { s: Store }) {
  const [name, setName] = useState(s.name);
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const pct = Math.min(100, (s.used / s.quota) * 100);
  return (
    <div className="max-w-2xl space-y-8">
      <Hero title={<>Settings</>} />
      <section>
        <h2 className="text-lg font-semibold mb-2">Profile</h2>
        <label className="block text-xs text-slate-500 mb-1">Email</label>
        <input disabled value="ada@example.com" className="w-full p-2 mb-3 rounded input opacity-60" />
        <label className="block text-xs text-slate-500 mb-1">Display name</label>
        <input value={name} onChange={e => setName(e.target.value)} className="w-full p-2 mb-3 rounded input" />
        <button className="px-3 py-2 btn btn-primary text-sm" onClick={() => { s.setName(name.trim() || ME); setMsg({ t: "Profile updated", bad: false }); }}>Save profile</button>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-2">Change password</h2>
        <input type="password" placeholder="Current password" value={cur} onChange={e => setCur(e.target.value)} className="w-full p-2 mb-2 rounded input" />
        <input type="password" placeholder="New password (min 8)" value={pw} onChange={e => setPw(e.target.value)} className="w-full p-2 mb-2 rounded input" />
        <button className="px-3 py-2 btn btn-primary text-sm disabled:opacity-50" disabled={!cur || pw.length < 8}
          onClick={() => { setCur(""); setPw(""); setMsg({ t: "Password updated (demo only)", bad: false }); }}>Update password</button>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-2">Billing</h2>
        <div className="p-4 rounded card space-y-3">
          <Row label="Plan" value={s.plan} /><Row label="Status" value="active" />
          <Row label="Tokens used" value={`${s.used.toLocaleString()} / ${s.quota.toLocaleString()}`} />
          <Bar2 pct={pct} />
          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            {Object.entries(PLANS).map(([n, p]) => (
              <div key={n} className={`p-4 rounded-xl border-2 ${n === s.plan ? "border-[#5B21F5] bg-[#F1EDFF]" : "border-slate-200"}`}>
                <div className="font-bold">{n}</div>
                <div className="text-2xl font-extrabold">{p.price}<span className="text-sm font-normal text-slate-500"> / month</span></div>
                <div className="text-sm text-slate-600">{p.quota.toLocaleString()} tokens each month</div>
                <button className="mt-3 px-3 py-1.5 btn btn-soft text-sm disabled:opacity-50" disabled={n === s.plan} onClick={() => s.setPlan(n)}>{n === s.plan ? "Current plan" : "Switch (demo)"}</button>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">Every plan includes all features. In the real app you pay monthly through PayPal and can cancel any time.</p>
        </div>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-1">Your data</h2>
        <p className="text-sm text-slate-600 mb-3">Download every project you can access in an open format, any time.</p>
        <button className="px-3 py-2 btn btn-soft text-sm" onClick={s.exportData}>Export all data (JSON)</button>
      </section>
      {msg && <div role="status" className={`text-sm ${msg.bad ? "text-red-600" : "text-emerald-700"}`}>{msg.t}</div>}
    </div>
  );
}
function Row({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex justify-between text-sm"><span className="text-slate-600">{label}</span><span>{value}</span></div>;
}

/* ---------------- contact ---------------- */

function ContactView() {
  const EMPTY = { name: "", email: "", subject: "", message: "" };
  const [form, setForm] = useState(EMPTY);
  const [sent, setSent] = useState(false);
  const field = (key: keyof typeof EMPTY, label: string, extra: object = {}) => {
    const Tag = (key === "message" ? "textarea" : "input") as "input";
    return (
      <label className="block text-sm font-semibold">{label}
        <Tag className={`mt-1 w-full p-2 rounded input font-normal ${key === "message" ? "h-36" : ""}`} required value={form[key]}
          onChange={e => setForm({ ...form, [key]: e.target.value })} {...extra} />
      </label>
    );
  };
  return (
    <>
      <Hero title={<>Contact us</>} sub={<>Questions about your account, billing or data? Send us a message.</>} />
      {sent ? (
        <p role="status" className="text-emerald-700">Message received (demo: nothing was sent). <button className="underline" onClick={() => { setSent(false); setForm(EMPTY); }}>Send another</button></p>
      ) : (
        <form onSubmit={e => { e.preventDefault(); setSent(true); }} className="space-y-4 card rounded p-6 mt-4">
          {field("name", "Your name", { maxLength: 100 })}
          {field("email", "Email", { type: "email" })}
          {field("subject", "Subject", { maxLength: 150 })}
          {field("message", "Message", { minLength: 10, maxLength: 4000 })}
          <button className="px-5 py-3 btn btn-primary">Send message</button>
        </form>
      )}
    </>
  );
}
