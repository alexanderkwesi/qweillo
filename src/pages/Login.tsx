import Hero from "../components/Impact";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { errorText } from "../api";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      await login(email, password);
      nav("/dashboard");
    } catch (e: any) {
      setErr(errorText(e, "Login failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto">
      <Hero tone="violet" title={<>Log in</>} />
      <form onSubmit={submit} className="space-y-3 card rounded p-6">
        <input className="w-full p-2 rounded input"
          placeholder="Email" type="email" value={email}
          onChange={e => setEmail(e.target.value)} required />
        <input className="w-full p-2 rounded input"
          placeholder="Password" type="password" value={password}
          onChange={e => setPassword(e.target.value)} required />
        {err && <div className="text-red-600 text-sm">{err}</div>}
        <button disabled={busy}
          className="w-full py-2 btn btn-primary disabled:opacity-50">
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <div className="mt-3 text-sm text-slate-600 flex justify-between">
        <Link to="/forgot" className="hover:underline">Forgot password?</Link>
        <Link to="/signup" className="hover:underline">Create an account</Link>
      </div>
    </div>
  );
}