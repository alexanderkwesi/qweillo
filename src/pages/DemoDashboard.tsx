import { useState } from "react";
import { Link } from "react-router-dom";
import Hero from "../components/Impact";

/* Public, no-login demo of the Dashboard. All data is local sample data; nothing hits the API. */

type DemoProject = { id: number; name: string; status: string; owner: string; pct: number; milestones?: string[] };
type DemoMention = { id: number; task: string; project: string; author: string; body: string };
type SignOff = { id: number; doc: string; from: string; approved: boolean };

const QUOTA = 1_000_000;
const START_USED = 157_690;
const PLAN_COST = 12_000;

const START_PROJECTS: DemoProject[] = [
  { id: 1, name: "Student room booking app", status: "On track", owner: "Ada", pct: 68 },
  { id: 2, name: "Accounts API", status: "On track", owner: "Tunde", pct: 82 },
  { id: 3, name: "Campus events portal", status: "Needs attention", owner: "Zainab", pct: 41 },
];

const START_MENTIONS: DemoMention[] = [
  { id: 1, task: "Connect the screens", project: "Student room booking app", author: "Zainab",
    body: "@Ada the booking screen is ready for review. Can you check the cancellation flow?" },
  { id: 2, task: "Build the accounts API", project: "Accounts API", author: "Tunde",
    body: "@Ada I have delegated the token refresh task to Lead. Docs are attached." },
];

const START_SIGNOFFS: SignOff[] = [
  { id: 1, doc: "Wireframes v2", from: "Ada", approved: false },
  { id: 2, doc: "API documentation", from: "Tunde", approved: false },
  { id: 3, doc: "Test report", from: "Zainab", approved: false },
];

const CANNED_PLAN = ["Research and requirements", "Build the core features", "Test and launch"];

export default function DemoDashboard() {
  const [projects, setProjects] = useState(START_PROJECTS);
  const [signoffs, setSignoffs] = useState(START_SIGNOFFS);
  const [used, setUsed] = useState(START_USED);
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const usedPct = Math.min(100, (used / QUOTA) * 100);
  const pending = signoffs.filter(s => !s.approved).length;

  function generate() {
    const text = brief.trim();
    if (!text || busy) return;
    if (used + PLAN_COST > QUOTA) { setNote("Out of demo tokens. Reset the demo to try again."); return; }
    setBusy(true); setNote(null);
    // Fake a short AI delay so it feels like the real thing
    setTimeout(() => {
      const name = text.length > 48 ? text.slice(0, 45).trimEnd() + "…" : text;
      setProjects(p => [{ id: Date.now(), name, status: "Planning", owner: "You", pct: 0, milestones: CANNED_PLAN }, ...p]);
      setUsed(u => u + PLAN_COST);
      setBrief(""); setBusy(false);
      setNote(`Plan created with ${CANNED_PLAN.length} milestones. ${PLAN_COST.toLocaleString()} tokens used.`);
    }, 900);
  }

  function approve(id: number) {
    setSignoffs(s => s.map(x => x.id === id ? { ...x, approved: true } : x));
  }

  function reset() {
    setProjects(START_PROJECTS); setSignoffs(START_SIGNOFFS);
    setUsed(START_USED); setBrief(""); setNote(null);
  }

  return (
    <div className="max-w-6xl mx-auto px-5 py-6 space-y-6">
      {/* demo banner */}
      <div className="rounded-xl bg-[#F1EDFF] border border-[#5B21F5]/20 px-4 py-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold text-[#5B21F5]">Live demo</span>
        <span className="text-slate-700">Sample data only. Try generating a plan or approving a document.</span>
        <button onClick={reset} className="ml-auto px-3 py-1.5 btn btn-soft text-xs">Reset demo</button>
        <Link to="/signup" className="px-3 py-1.5 btn btn-primary text-xs">Sign up free</Link>
      </div>

      <Hero title={<>Welcome, Ada</>} sub={<>ada@example.com</>} />

      <div className="grid md:grid-cols-3 gap-4">
        <Stat label="Projects" value={projects.length} />
        <Stat label="Plan" value="Pro (demo)" />
        <Stat label="Tokens used" value={`${used.toLocaleString()} / ${QUOTA.toLocaleString()}`} />
      </div>

      <div>
        <div className="text-xs text-slate-600 mb-1">Monthly token usage ({usedPct.toFixed(1)}%)</div>
        <div className="h-2 rounded bg-slate-100 overflow-hidden">
          <div className="h-full bg-[#5B21F5] transition-all duration-700" style={{ width: `${usedPct}%` }} />
        </div>
        <div className="text-xs text-slate-500 mt-1">Renews on the 1st of next month</div>
      </div>

      {/* try-it panel */}
      <div className="p-4 rounded card">
        <h2 className="text-lg font-semibold">Try it: describe a project</h2>
        <p className="text-sm text-slate-600 mt-1">Type a short brief and Qweillo turns it into milestones.</p>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            value={brief}
            onChange={e => setBrief(e.target.value)}
            onKeyDown={e => e.key === "Enter" && generate()}
            placeholder="e.g. A mobile app where students book study rooms"
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
            aria-label="Project brief"
          />
          <button onClick={generate} disabled={busy || !brief.trim()} className="px-4 py-2 btn btn-primary text-sm disabled:opacity-50">
            {busy ? "Planning…" : "Generate plan"}
          </button>
        </div>
        {note && <p role="status" className="mt-2 text-sm text-[#10A760] font-medium">{note}</p>}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div>
            <h2 className="text-lg font-semibold mb-2">Mentions</h2>
            <ul className="space-y-2">
              {START_MENTIONS.map(m => (
                <li key={m.id} className="p-3 rounded card text-sm">
                  <span className="font-semibold">{m.task}</span>
                  <span className="text-xs text-slate-500"> · {m.project} · {m.author}</span>
                  <p className="text-slate-600 line-clamp-2">{m.body}</p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold">Recent projects</h2>
              <Link to="/signup" className="px-3 py-2 btn btn-primary text-sm">Manage projects</Link>
            </div>
            <ul className="space-y-2">
              {projects.slice(0, 6).map(p => (
                <li key={p.id} className="p-3 rounded card">
                  <div className="flex justify-between">
                    <span>{p.name}</span>
                    <span className="text-xs text-slate-500">{p.owner} · {p.status}</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#10A760]" style={{ width: `${p.pct}%` }} />
                  </div>
                  {p.milestones && (
                    <ul className="mt-2 text-sm text-slate-600 list-disc pl-5">
                      {p.milestones.map(m => <li key={m}>{m}</li>)}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside>
          <div className="p-4 rounded card">
            <h2 className="font-bold">Waiting for your sign-off ({pending})</h2>
            <ul className="mt-3 space-y-3">
              {signoffs.map(s => (
                <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-semibold">{s.doc}</div>
                    <div className="text-xs text-slate-500">from {s.from}</div>
                  </div>
                  {s.approved ? (
                    <span className="text-xs font-bold text-[#10A760]">&#10003; Approved</span>
                  ) : (
                    <button onClick={() => approve(s.id)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#5B21F5] text-white">
                      Approve
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {pending === 0 && <p className="mt-3 text-xs text-slate-500">All caught up. Use Reset demo to start again.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="p-4 rounded card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold mt-1">{value}</div>
    </div>
  );
}
