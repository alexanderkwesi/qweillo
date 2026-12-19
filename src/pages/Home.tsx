import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Footer } from "../components/PublicShell";

const primary = "px-5 py-3 btn btn-primary";
const wrap = "max-w-6xl mx-auto px-5";

const VIOLET = "#5B21F5";
const GREEN = "#10A760";
const BLUE = "#0A7CFF";
const AMBER = "#FFA90A";
const NAVY = "#0A0F2C";
const ORANGE = "#FF6A3D";

// Polygon frames: every picture on the page is cut into one of these
const HEX = "polygon(25% 3%,75% 3%,100% 50%,75% 97%,25% 97%,0 50%)";
const HERO = "polygon(9% 0,100% 0,100% 86%,91% 100%,0 100%,0 14%)";
const CUT = "polygon(0 0,90% 0,100% 11%,100% 100%,10% 100%,0 89%)";
const SHARD = "polygon(14% 0,100% 0,86% 100%,0 100%)";
const CHEVRON = "polygon(0 0,62% 0,100% 50%,62% 100%,0 100%,38% 50%)";
const SLANT = "polygon(0 4vw,100% 0,100% calc(100% - 4vw),0 100%)";
const WINDOW = "polygon(0 0,100% 2.5%,100% 100%,0 97.5%)";

// Plan, Organize, Collaborate, Deliver: the four words in the logo
const STAGES = [
  ["Plan", "#5B21F5", "Describe your project in plain words and get milestones and tasks back. Changed your mind? Redo it as a new version or replace the plan."],
  ["Organize", "#10A760", "Split work into DevOps sprints, from plan and code through deploy and monitor, and see it all on a Gantt chart."],
  ["Collaborate", "#0A7CFF", "Build frontend and backend teams, assign tasks, let people delegate them, and follow who is doing what."],
  ["Deliver", "#FFA90A", "Submit documents to a task, have a lead or project manager sign them off, then approve the milestone."],
];

const TOOLS = [
  ["Gantt chart", "A timeline of every task and its owner, with durations you can edit."],
  ["Use case diagrams", "Actors and use cases drafted from your brief."],
  ["Collaboration diagrams", "The objects in your main scenario and the messages between them."],
  ["Test case analysis", "Generated test cases, pass and fail tracking, and coverage gaps."],
];

const ROLES = [
  ["Project manager", "Owns the project, picks team leads, links the team and signs off work."],
  ["Team lead", "Adds members, assigns tasks, generates plans and sprints, and approves."],
  ["Team member", "Updates their tasks, delegates them and submits documents for sign-off."],
];

const BARS = [["Design the sign-up flow", "Ada", 0, 45, "#5B21F5"], ["Build the accounts API", "Tunde", 22, 50, "#10A760"],
  ["Connect the screens", "Zainab", 55, 32, "#0A7CFF"], ["Sign-off and release", "Lead", 80, 20, "#FFA90A"]] as const;

const INCLUDED = [
  "Projects, milestones, forecasts, diagrams and sprints",
  "Task board, comments and data export",
  "Teams, shared projects and workload view",
  "Token allowance resets every billing period",
];

const PLANS = [
  ["Pro", "$19", "1,000,000", VIOLET],
  ["Enterprise", "$79", "5,000,000", "#B8B3D6"],
] as const;

const CSS = `
@keyframes qw-grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes qw-rise{from{transform:translateY(22px);opacity:0}to{transform:none;opacity:1}}
.qw-grow{transform-origin:left;animation:qw-grow .9s cubic-bezier(.2,.8,.2,1) both}
.qw-rise{animation:qw-rise .9s cubic-bezier(.2,.8,.2,1) both}
@media (prefers-reduced-motion:reduce){.qw-grow,.qw-rise{animation:none}}
`;

/* ---------- picture helpers ---------- */

function Poly({ shape, label, className = "", style, children }: {
  shape: string; label: string; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  return (
    <div role="img" aria-label={label} className={`overflow-hidden ${className}`} style={{ clipPath: shape, ...style }}>
      {children}
    </div>
  );
}

function Person({ x, y, c, s = 1, hair = NAVY, skin = "#F4C7A1" }: {
  x: number; y: number; c: string; s?: number; hair?: string; skin?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-26 0a26 30 0 0 1 52 0v12h-52z" fill={c} />
      <circle cx="0" cy="-40" r="15" fill={skin} />
      <path d="M-15 -42a15 15 0 0 1 30 0z" fill={hair} />
    </g>
  );
}

const svgCls = "w-full h-full block";

function SceneTeam() {
  return (
    <svg viewBox="0 0 560 440" className={svgCls} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="g-team" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6D3BFF" /><stop offset="1" stopColor="#2A0E9E" />
        </linearGradient>
      </defs>
      <rect width="560" height="440" fill="url(#g-team)" />
      <path d="M0 340L560 170V440H0Z" fill="#fff" opacity=".07" />
      <rect x="60" y="44" width="440" height="232" rx="18" fill="#fff" />
      {[VIOLET, GREEN, AMBER].map((c, i) => (
        <g key={c} transform={`translate(${86 + i * 140} 68)`}>
          <rect width="116" height="14" rx="7" fill={c} />
          <rect y="28" width="116" height="52" rx="10" fill="#F1EDFF" />
          <rect y="92" width="116" height="52" rx="10" fill="#F1EDFF" />
          {i !== 2 && <rect y="156" width="116" height="52" rx="10" fill="#F1EDFF" />}
        </g>
      ))}
      <Person x={408} y={440} c={GREEN} s={1.6} />
      <Person x={462} y={448} c={AMBER} s={1.8} hair="#3A2410" skin="#C98F63" />
      <circle cx="486" cy="64" r="34" fill={AMBER} />
      <path d="M470 64l12 12 22-25" stroke="#fff" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SceneStage({ kind, c }: { kind: string; c: string }) {
  return (
    <svg viewBox="0 0 200 200" className={svgCls} aria-hidden="true">
      <rect width="200" height="200" fill={c} />
      <path d="M0 150L200 90V200H0Z" fill="#fff" opacity=".14" />
      {kind === "Plan" && (
        <g>
          <rect x="52" y="34" width="94" height="124" rx="10" fill="#fff" />
          {[56, 76, 96, 116].map((y, i) => <rect key={y} x="66" y={y} width={i === 0 ? 50 : 66} height="8" rx="4" fill={c} opacity={i === 0 ? 1 : 0.35} />)}
          <path d="M152 24l6 18 18 6-18 6-6 18-6-18-18-6 18-6z" fill="#FFE29A" />
        </g>
      )}
      {kind === "Organize" && (
        <g>
          {[28, 76, 124].map((x, i) => (
            <g key={x}>
              <rect x={x} y="36" width="48" height="128" rx="10" fill="#fff" />
              <rect x={x + 8} y="48" width="32" height="10" rx="5" fill={c} />
              <rect x={x + 8} y="68" width="32" height="26" rx="6" fill={c} opacity=".25" />
              {i !== 2 && <rect x={x + 8} y="102" width="32" height="26" rx="6" fill={c} opacity=".25" />}
            </g>
          ))}
        </g>
      )}
      {kind === "Collaborate" && (
        <g>
          <path d="M62 96Q100 40 138 96" stroke="#fff" strokeWidth="5" strokeDasharray="2 10" strokeLinecap="round" fill="none" />
          <Person x={62} y={168} c="#fff" s={1.3} hair="#0A0F2C" />
          <Person x={138} y={168} c="#fff" s={1.3} hair="#6B3A1E" skin="#C98F63" />
          <circle cx="100" cy="52" r="16" fill="#fff" />
          <path d="M92 52l6 6 11-12" stroke={c} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {kind === "Deliver" && (
        <g>
          <path d="M70 130l-14 44 28-10 14 22 20-46z" fill="#fff" opacity=".85" />
          <path d="M130 130l14 44-28-10-14 22-20-46z" fill="#fff" opacity=".6" />
          <circle cx="100" cy="92" r="52" fill="#fff" />
          <circle cx="100" cy="92" r="40" fill="none" stroke={c} strokeWidth="5" />
          <path d="M80 92l14 14 28-32" stroke={c} strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

function SceneRole({ c, hair, skin, mark }: { c: string; hair: string; skin: string; mark: string }) {
  return (
    <svg viewBox="0 0 200 200" className={svgCls} aria-hidden="true">
      <rect width="200" height="200" fill={c} opacity=".18" />
      <circle cx="100" cy="200" r="86" fill={c} opacity=".28" />
      <Person x={100} y={206} c={c} s={2.5} hair={hair} skin={skin} />
      {mark === "flag" && <g><path d="M138 30v52" stroke={NAVY} strokeWidth="5" strokeLinecap="round" /><path d="M141 32h34l-9 12 9 12h-34z" fill={AMBER} /></g>}
      {mark === "star" && <path d="M148 28l7 16 17 2-13 12 4 17-15-9-15 9 4-17-13-12 17-2z" fill={AMBER} />}
      {mark === "check" && <g><circle cx="152" cy="52" r="22" fill="#fff" /><path d="M142 52l8 8 15-17" stroke={c} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>}
    </svg>
  );
}

function SceneWorkload() {
  const rows = [["A", VIOLET, 0.55], ["T", ORANGE, 0.97], ["Z", BLUE, 0.35], ["L", GREEN, 0.7]] as const;
  return (
    <svg viewBox="0 0 520 400" className={svgCls} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="520" height="400" fill="#F1EDFF" />
      <path d="M0 400L520 250V400Z" fill={VIOLET} opacity=".07" />
      {rows.map(([n, c, v], i) => {
        const y = 62 + i * 78;
        return (
          <g key={n}>
            <circle cx="50" cy={y + 20} r="24" fill={c} />
            <text x="50" y={y + 28} textAnchor="middle" fontSize="22" fontWeight="700" fill="#fff">{n}</text>
            <rect x="92" y={y + 6} width="380" height="28" rx="14" fill="#fff" />
            <rect x="92" y={y + 6} width={380 * v} height="28" rx="14" fill={c} />
          </g>
        );
      })}
      <path d="M396 44V366" stroke={NAVY} strokeWidth="3" strokeDasharray="7 7" />
      <text x="396" y="30" textAnchor="middle" fontSize="15" fontWeight="600" fill={NAVY}>Capacity</text>
      <path d="M452 152C500 180 500 236 420 262" stroke={NAVY} strokeWidth="4" strokeDasharray="2 9" strokeLinecap="round" fill="none" />
      <path d="M432 250l-16 13 20 8z" fill={NAVY} />
      <rect x="318" y="238" width="86" height="28" rx="8" fill={AMBER} />
    </svg>
  );
}

function SceneCampus() {
  return (
    <svg viewBox="0 0 560 440" className={svgCls} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="g-campus" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1B1450" /><stop offset="1" stopColor="#6D3BFF" />
        </linearGradient>
      </defs>
      <rect width="560" height="440" fill="url(#g-campus)" />
      <rect x="44" y="40" width="310" height="196" rx="16" fill="#fff" />
      {[[0, 120, VIOLET], [50, 150, GREEN], [110, 130, BLUE], [170, 100, AMBER]].map(([l, w, c], i) => (
        <rect key={i} x={70 + Number(l)} y={66 + i * 40} width={Number(w)} height="16" rx="8" fill={String(c)} />
      ))}
      <rect x="380" y="56" width="140" height="156" rx="14" fill="#fff" />
      <rect x="380" y="56" width="140" height="30" rx="14" fill={AMBER} />
      {Array.from({ length: 9 }).map((_, i) => (
        <rect key={i} x={396 + (i % 3) * 40} y={102 + Math.floor(i / 3) * 34} width="28" height="22" rx="6" fill={[1, 4, 6].includes(i) ? GREEN : "#E9E6F7"} />
      ))}
      <Person x={280} y={440} c={AMBER} s={1.7} hair="#3A2410" skin="#C98F63" />
      <Person x={365} y={446} c={GREEN} s={1.6} />
      <Person x={448} y={446} c={BLUE} s={1.6} hair="#6B3A1E" />
      <Person x={528} y={446} c="#9A7BFF" s={1.6} hair="#0A0F2C" skin="#C98F63" />
    </svg>
  );
}

function SceneSignoff() {
  return (
    <svg viewBox="0 0 400 300" className={svgCls} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="300" fill={AMBER} />
      <path d="M0 240L400 140V300H0Z" fill="#fff" opacity=".18" />
      <rect x="96" y="26" width="178" height="236" rx="12" fill="#fff" />
      {[56, 80, 104, 128].map((y, i) => <rect key={y} x="116" y={y} width={i === 0 ? 70 : 138} height="10" rx="5" fill="#E4E1F5" />)}
      <path d="M118 214q14-22 26 0t26 0 26 0" stroke={NAVY} strokeWidth="4" fill="none" strokeLinecap="round" />
      <g transform="rotate(-14 276 200)">
        <circle cx="276" cy="200" r="52" fill="#fff" fillOpacity=".92" />
        <circle cx="276" cy="200" r="52" fill="none" stroke={GREEN} strokeWidth="7" />
        <path d="M254 200l16 16 32-36" stroke={GREEN} strokeWidth="10" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/* ---------- dashboard in use ---------- */

const PROJECTS = [
  ["Student room booking app", "Ada", 68, VIOLET, "On track"],
  ["Accounts API", "Tunde", 82, GREEN, "On track"],
  ["Campus events portal", "Zainab", 41, BLUE, "Needs attention"],
  ["Final-year report", "Lead", 23, AMBER, "Starting"],
] as const;

const SIGNOFFS = [["Wireframes v2", "Ada"], ["API documentation", "Tunde"], ["Test report", "Zainab"]];

function DashboardPreview() {
  return (
    <div className="relative" style={{ filter: "drop-shadow(0 40px 70px rgba(91,33,245,.55))" }}>
      <div className="bg-white text-slate-900" style={{ clipPath: WINDOW }}>
        <div className="flex items-center gap-2 px-4 py-3 bg-slate-100">
          <span className="w-3 h-3 rounded-full bg-[#FF6A3D]" /><span className="w-3 h-3 rounded-full bg-[#FFA90A]" /><span className="w-3 h-3 rounded-full bg-[#10A760]" />
          <span className="ml-3 text-xs text-slate-500 bg-white rounded-full px-4 py-1">qweillo.app/dashboard</span>
        </div>
        <div className="flex items-center gap-5 px-5 py-3 border-b border-slate-200 text-sm">
          <b className="text-[#5B21F5] text-base">Qweillo</b>
          {["Dashboard", "Projects", "Teams", "Workload", "Billing", "Settings"].map((n, i) => (
            <span key={n} className={`hidden md:inline px-3 py-1 rounded-lg ${i === 0 ? "bg-[#F1EDFF] text-[#5B21F5] font-semibold" : "text-slate-600"}`}>{n}</span>
          ))}
          <span className="ml-auto w-8 h-8 rounded-full bg-[#5B21F5] text-white font-bold grid place-items-center">A</span>
        </div>

        <div className="p-5 md:p-7 pb-12 grid lg:grid-cols-3 gap-6 bg-[#FAFAFE]">
          <div className="lg:col-span-2">
            <h3 className="text-2xl font-extrabold tracking-tight">Good morning, Ada</h3>
            <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
              {[["Active projects", "4", "across 3 teams"], ["Due this week", "12", "tasks"], ["Awaiting sign-off", "3", "documents"], ["Tokens left", "842,310", "of 1,000,000"]].map(([l, v, s], i) => (
                <div key={l} className="bg-white rounded-xl p-3 border border-slate-200 border-t-4" style={{ borderTopColor: [VIOLET, GREEN, AMBER, BLUE][i] }}>
                  <div className="text-xs text-slate-500">{l}</div>
                  <div className="text-2xl font-extrabold">{v}</div>
                  <div className="text-xs text-slate-500">{s}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {PROJECTS.map(([name, who, pct, color, status]) => (
                <div key={name} className="px-4 py-3">
                  <div className="flex justify-between text-sm">
                    <b>{name}</b>
                    <span className="text-slate-500">{who} · {status}</span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full" style={{ width: `${pct}%`, background: color }} /></div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h4 className="font-bold">Waiting for your sign-off</h4>
              <ul className="mt-3 space-y-3">
                {SIGNOFFS.map(([doc, who], i) => (
                  <li key={doc} className={`flex items-center justify-between gap-2 rounded-lg p-2 ${i === 0 ? "bg-[#F1EDFF] ring-2 ring-[#5B21F5]" : ""}`}>
                    <div className="text-sm"><div className="font-semibold">{doc}</div><div className="text-xs text-slate-500">from {who}</div></div>
                    <span className={`text-xs font-bold px-3 py-1.5 rounded-lg ${i === 0 ? "bg-[#5B21F5] text-white" : "bg-slate-100 text-slate-700"}`}>Approve</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-4 rounded-xl p-4 text-white" style={{ background: NAVY }}>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <span className="w-6 h-6 rounded-full bg-[#10A760] grid place-items-center text-xs">&#10003;</span>
                Milestone approved
              </div>
              <div className="mt-1 text-xs text-slate-300">Sign-off recorded. Next up: Connect the screens.</div>
            </div>
            <svg className="absolute hidden md:block" style={{ right: 18, top: 100 }} width="30" height="34" viewBox="0 0 30 34" aria-hidden="true">
              <path d="M3 2l22 14-10 2-5 10z" fill="#0A0F2C" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- page ---------- */

export default function Home() {
  return (
    <div className="bg-white overflow-x-hidden">
      <style>{CSS}</style>
      <header className={`${wrap} py-4 flex items-center gap-4`}>
        <img src="../../../../public/logo.png" alt="" style={{ height: "106px" }} />
        <Link to="/demo" className="ml-auto font-semibold text-[#5B21F5]">Demo</Link>
        <Link to="/login" className="font-semibold">Log in</Link>
        <Link to="/signup" className="px-4 py-2 btn btn-primary text-sm">Sign up</Link>
      </header>

      <section className={`${wrap} py-14 grid lg:grid-cols-2 gap-10 items-center`}>
        <div>
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.02]">
            Project management, <span className="text-[#5B21F5]">made simple.</span>
          </h1>
          <p className="mt-6 text-xl text-slate-600">
            Turn a short brief into a working plan, give every task an owner and get the finished work signed off.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/signup" className={primary}>Start your first project</Link>
            <Link to="/demo" className="px-5 py-3 btn btn-soft">Try the live demo</Link>
            <a href="#how" className="px-5 py-3 btn btn-soft">See how it works</a>
          </div>
        </div>
        <div className="relative h-[440px] sm:h-[500px]">
          <Poly shape={HERO} label="A team moving tasks across a project board" className="qw-rise absolute right-0 top-0 w-[88%] h-[82%]">
            <SceneTeam />
          </Poly>
          <figure className="qw-rise absolute left-0 bottom-0 w-[86%] sm:w-[72%] rounded-3xl bg-[#F1EDFF] p-5 shadow-2xl shadow-violet-900/25" style={{ animationDelay: "250ms" }}>
            {BARS.map(([task, who, left, width, color], i) => (
              <div key={task} className="bg-white rounded-xl p-3 mb-3">
                <div className="flex justify-between text-sm"><b>{task}</b><span className="text-slate-500">{who}</span></div>
                <div className="mt-2 h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full qw-grow" style={{ marginLeft: `${left}%`, width: `${width}%`, background: color, animationDelay: `${600 + i * 140}ms` }} />
                </div>
              </div>
            ))}
            <figcaption className="text-xs text-slate-600">Example project timeline</figcaption>
          </figure>
        </div>
      </section>

      <section id="how" className={`${wrap} py-14`}>
        <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight">From idea to sign-off</h2>
        <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {STAGES.map(([name, color, text]) => (
            <li key={name} className="border-t-4 pt-5" style={{ borderColor: color }}>
              <Poly shape={HEX} label={`${name} illustration`} className="w-28 h-28 -mt-1">
                <SceneStage kind={name} c={color} />
              </Poly>
              <h3 className="mt-4 text-2xl font-bold">{name}</h3>
              <p className="mt-2 text-slate-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="relative text-white py-32 px-5" style={{ background: NAVY, clipPath: SLANT }}>
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "radial-gradient(60% 50% at 70% 60%, rgba(91,33,245,.45), transparent 70%)" }} />
        <div className={`${wrap} relative`}>
          <h2 className="text-4xl md:text-6xl font-extrabold tracking-tight max-w-3xl leading-[1.05]">Your whole project on one screen</h2>
          <p className="mt-5 text-xl text-slate-300 max-w-2xl">Open Qweillo and see what is due, who owns it and what is waiting for your approval.</p>
          <div className="mt-12"><DashboardPreview /></div>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <p className="text-sm text-slate-400">Sample data shown.</p>
            <Link to="/demo" className={primary}>Try it yourself, no sign-up</Link>
          </div>
        </div>
      </section>

      <section className={`${wrap} py-20`}>
        <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight max-w-3xl leading-[1.05]">Type the brief. <span className="text-[#5B21F5]">Get the plan.</span></h2>
        <div className="mt-12 grid lg:grid-cols-[1fr_auto_1.15fr] gap-6 items-center">
          <div className="rounded-3xl border-2 border-slate-200 p-7">
            <div className="text-sm font-semibold text-slate-500">Your brief</div>
            <p className="mt-3 text-2xl font-semibold leading-snug">
              A mobile app where students book study rooms. A frontend team and a backend team, six weeks to launch.
            </p>
          </div>
          <div aria-hidden="true" className="hidden lg:block w-14 h-24" style={{ background: VIOLET, clipPath: CHEVRON }} />
          <div className="rounded-3xl bg-[#F1EDFF] p-7">
            {[["Accounts and sign-in", GREEN, ["Design the sign-up flow", "Build the accounts API"]],
              ["Room booking", BLUE, ["Availability calendar", "Booking and cancellation"]],
              ["Launch", AMBER, ["Test the main scenarios", "Final sign-off"]]].map(([m, c, tasks]) => (
              <div key={String(m)} className="bg-white rounded-xl p-4 mb-3 border-l-8" style={{ borderLeftColor: String(c) }}>
                <b>{String(m)}</b>
                <ul className="mt-1 text-sm text-slate-600 list-disc pl-5">
                  {(tasks as string[]).map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
            ))}
            <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
              <span className="rounded-lg bg-[#5B21F5] text-white px-4 py-2">Redo as a new version</span>
              <span className="rounded-lg bg-white text-slate-800 px-4 py-2">Replace the plan</span>
            </div>
            <div className="mt-3 text-xs text-slate-600">Example plan</div>
          </div>
        </div>
      </section>

      <section className="bg-[#F7F7FC] py-14">
        <div className={wrap}>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight">Analysis tools for software teams</h2>
          <div className="mt-8 grid sm:grid-cols-2 gap-5">
            {TOOLS.map(([name, text], i) => (
              <div key={name} className="card rounded p-6 bg-white" style={{ borderLeftStyle: "solid", borderLeftWidth: 8, borderLeftColor: [VIOLET, GREEN, BLUE, AMBER][i] }}>
                <h3 className="text-xl font-bold">{name}</h3>
                <p className="mt-1 text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${wrap} py-24 grid lg:grid-cols-2 gap-12 items-center`}>
        <Poly shape={CUT} label="Bars showing how much work each person carries, with one person over capacity" className="h-[340px] sm:h-[420px] order-2 lg:order-1">
          <SceneWorkload />
        </Poly>
        <div className="order-1 lg:order-2">
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.05]">See who is stretched before a deadline slips</h2>
          <p className="mt-5 text-xl text-slate-600">
            The workload view shows what each person carries across every shared project, so a lead can move work early. Forecasts tell you whether the milestone date still holds.
          </p>
        </div>
      </section>

      <section className="relative text-white py-32 px-5" style={{ background: VIOLET, clipPath: SLANT }}>
        <div className={`${wrap} grid lg:grid-cols-2 gap-12 items-center`}>
          <div>
            <h2 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.05]">Group projects without the chasing</h2>
            <p className="mt-5 text-xl text-violet-100">
              Built for schools, universities and student teams as much as for companies.
            </p>
            <ul className="mt-8 space-y-4 text-lg">
              {["One project per assignment, one team per group.", "Milestones students can see and lecturers can approve.", "Documents submitted against the task they belong to."].map((t) => (
                <li key={t} className="flex gap-3"><span aria-hidden="true" className="mt-2 w-3 h-3 shrink-0 bg-[#FFA90A]" style={{ clipPath: "polygon(50% 0,100% 50%,50% 100%,0 50%)" }} />{t}</li>
              ))}
            </ul>
          </div>
          <div className="relative h-[380px] sm:h-[460px]">
            <Poly shape={HERO} label="A lecturer and three students around a shared timeline" className="absolute right-0 top-0 w-[92%] h-[84%]">
              <SceneCampus />
            </Poly>
            <Poly shape={SHARD} label="A document stamped as signed off" className="absolute left-0 bottom-0 w-[46%] h-[44%] shadow-2xl">
              <SceneSignoff />
            </Poly>
          </div>
        </div>
      </section>

      <section className={`${wrap} py-20`}>
        <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight">Clear roles for everyone</h2>
        <dl className="mt-8 divide-y divide-slate-200">
          {ROLES.map(([role, text], i) => (
            <div key={role} className="py-5 grid sm:grid-cols-[112px_1fr_2fr] gap-4 items-center">
              <Poly shape={HEX} label={`${role} illustration`} className="w-24 h-24">
                <SceneRole c={[VIOLET, GREEN, BLUE][i]} hair={["#0A0F2C", "#6B3A1E", "#3A2410"][i]} skin={["#F4C7A1", "#C98F63", "#F4C7A1"][i]} mark={["flag", "star", "check"][i]} />
              </Poly>
              <dt className="font-bold text-lg">{role}</dt>
              <dd className="text-slate-600">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-[#F1EDFF] py-20">
        <div className={`${wrap} grid lg:grid-cols-2 gap-12 items-center`}>
          <div>
            <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.05]">Every plan includes all features</h2>
            <p className="mt-4 text-lg text-slate-600">Plans differ only in monthly tokens. Pay monthly through PayPal and cancel whenever you like.</p>
            <ul className="mt-6 space-y-3">
              {INCLUDED.map((f) => (
                <li key={f} className="flex gap-3 text-slate-800"><span className="text-[#5B21F5] font-bold">&#10003;</span>{f}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-5">
            {PLANS.map(([name, price, tokens, edge]) => (
              <div key={name} style={{ background: edge, clipPath: CUT, padding: 3 }}>
                <div className="bg-white p-6 flex items-center justify-between gap-4" style={{ clipPath: CUT }}>
                  <div>
                    <div className="text-2xl font-bold">{name}</div>
                    <div className="text-slate-600">{tokens} tokens each month</div>
                  </div>
                  <div className="text-4xl md:text-5xl font-extrabold">{price}<span className="text-base font-normal text-slate-500"> / month</span></div>
                </div>
              </div>
            ))}
            <Link to="/signup" className={`inline-block ${primary}`}>Start your first project</Link>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden text-white text-center py-20 px-5" style={{ background: NAVY }}>
        <div aria-hidden="true" className="absolute -left-10 -top-10 w-56 h-56 opacity-90" style={{ background: VIOLET, clipPath: "polygon(0 0,100% 0,0 100%)" }} />
        <div aria-hidden="true" className="absolute right-0 bottom-0 w-64 h-40" style={{ background: AMBER, clipPath: "polygon(100% 0,100% 100%,0 100%)" }} />
        <div aria-hidden="true" className="absolute right-24 top-8 w-16 h-16" style={{ background: GREEN, clipPath: HEX }} />
        <div aria-hidden="true" className="absolute left-24 bottom-6 w-12 h-12" style={{ background: BLUE, clipPath: HEX }} />
        <h2 className="relative text-4xl md:text-5xl font-extrabold">Plan. Organize. Collaborate. Deliver.</h2>
        <p className="relative mt-3 text-slate-300">The plans include AI tokens a month.</p>
        <Link to="/signup" className={`relative inline-block mt-6 ${primary}`}>Create your account</Link>
      </section>

      <Footer />
    </div>
  );
}
