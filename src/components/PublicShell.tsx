import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="max-w-6xl mx-auto px-5 py-6 flex flex-wrap gap-4 text-sm text-slate-500">
      <span className="mr-auto">© {new Date().getFullYear()} Qweillo</span>
      <Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link>
      <Link to="/refunds">Refunds</Link><Link to="/contact">Contact us</Link>
    </footer>
  );
}

export default function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="max-w-6xl w-full mx-auto px-5 py-4">
        <Link to="/" className="flex items-center gap-2 text-xl font-extrabold">
          <img src="/public/logo.png" alt="" style={{ height: "76px" }} />
        </Link>
      </header>
      <main className="flex-1 w-full max-w-2xl mx-auto px-5 py-8">{children}</main>
      <Footer />
    </div>
  );
}
