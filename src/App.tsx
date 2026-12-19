import { Routes, Route, Link, NavLink, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import ProtectedRoute from "./components/Protected_Route";
import PaidRoute from "./components/PaidRoute";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Forgot from "./pages/Forgot";
import Reset from "./pages/Reset";
import Dashboard from "./pages/Dashboard";
import Settings from "./pages/Settings";
import Projects from "./pages/Projects";
import ProjectPage from "./pages/Project";
import MilestonePage from "./pages/Milestone";
import Diagrams from "./pages/Diagrams";
import Sprints from "./pages/Sprints";
import Home from "./pages/Home";
import Legal from "./pages/Legal";
import Contact from "./pages/Contact";
import PublicShell from "./components/PublicShell";
import Teams from "./pages/Teams";
import ForecastPage from "./pages/Forecast";
import Billing from "./pages/Billing";
import Workload from "./pages/Workload";
import DemoDashboard from "./pages/DemoDashboard";

export default function App() {
  const { user, token, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const isAuth = ["/login", "/signup", "/forgot", "/reset"].includes(pathname);
  const tab = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1.5 rounded-lg font-semibold ${isActive ? "bg-violet-100 text-violet-800" : "text-slate-600 hover:bg-slate-100"}`;

  if (pathname === "/" && !token) return <Home />;
  const open: Record<string, JSX.Element> = {
    "/terms": <Legal doc="terms" />, "/privacy": <Legal doc="privacy" />,
    "/refunds": <Legal doc="refunds" />, "/contact": <Contact />,
  };
  if (open[pathname]) return <PublicShell>{open[pathname]}</PublicShell>;

  return (
    <div className="min-h-screen">
      {!isAuth && (
        <header className="sticky top-0 z-10 bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-2 text-sm">
            <Link to="/dashboard" className="flex items-center gap-2 mr-4">
              <img src="/public/logo.png" alt="" style={{ height: "76px" }} />
            </Link>
            <NavLink to="/dashboard" className={tab}>Dashboard</NavLink>
            <NavLink to="/projects" className={tab}>Projects</NavLink>
            <NavLink to="/teams" className={tab}>Teams</NavLink>
            <NavLink to="/workload" className={tab}>Workload</NavLink>
            <NavLink to="/billing" className={tab}>Billing</NavLink>
            <NavLink to="/settings" className={tab}>Settings</NavLink>
            <span className="ml-auto text-slate-500 hidden md:inline">{user?.email}</span>
            <button className="ml-auto md:ml-2 px-3 py-1.5 btn btn-soft"
              onClick={() => { logout(); nav("/login"); }}>Log out</button>
          </div>
        </header>
      )}
      <main className={isAuth ? "min-h-screen grid lg:grid-cols-2" : "max-w-6xl mx-auto px-4 py-8"}>
        {isAuth && (
          <aside className="flex items-center justify-center p-6 lg:bg-[#F1EDFF]">
            <Link to="/" className="w-full max-w-lg"><img src="/logo.png" alt="Qweillo home" className="w-full lg:bg-white lg:p-8 lg:rounded-3xl" /></Link>
          </aside>
        )}
        <div>
          { !isAuth && (
          <Routes>
            <Route path="/demo" element={<DemoDashboard />} />
          </Routes>
          )}
        </div>
        <div className={isAuth ? "self-center w-full px-6 pb-12" : ""}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot" element={<Forgot />} />
          <Route path="/reset" element={<Reset />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
          <Route path="/dashbard" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<PaidRoute><Dashboard /></PaidRoute>} />
          <Route path="/projects/:id/diagrams" element={<PaidRoute><Diagrams /></PaidRoute>} />
          <Route path="/projects/:id/sprints" element={<PaidRoute><Sprints /></PaidRoute>} />
          <Route path="/teams" element={<PaidRoute><Teams /></PaidRoute>} />
          <Route path="/workload" element={<PaidRoute><Workload /></PaidRoute>} />
          <Route path="/settings" element={<PaidRoute><Settings /></PaidRoute>} />
          <Route path="/projects" element={<PaidRoute><Projects /></PaidRoute>} />
          <Route path="/projects/:id" element={<PaidRoute><ProjectPage /></PaidRoute>} />
          <Route path="/projects/:id/forecast" element={<PaidRoute><ForecastPage /></PaidRoute>} />
          <Route path="/milestones/:id" element={<PaidRoute><MilestonePage /></PaidRoute>} />
          
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </div>
      </main>
    </div>
  );
}
