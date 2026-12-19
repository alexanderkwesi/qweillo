import Hero from "../components/Impact";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { errorText } from "../api";

export default function Signup() {
  const { signup } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      await signup(email, name, password);
      nav("/dashboard");
    } catch (e: any) {
      setErr(errorText(e, "Signup failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto">
      <Hero tone="violet" title={<>Create account</>} />
      <form onSubmit={submit} className="space-y-3 card rounded p-6">
        <input className="w-full p-2 rounded input"
          placeholder="Name" value={name} onChange={e => setName(e.target.value)} />
        <input className="w-full p-2 rounded input"
          placeholder="Email" type="email" value={email}
          onChange={e => setEmail(e.target.value)} required />
        <input className="w-full p-2 rounded input"
          placeholder="Password (min 8)" type="password" value={password}
          onChange={e => setPassword(e.target.value)} required minLength={8} />
        {err && <div className="text-red-600 text-sm">{err}</div>}
        <button disabled={busy}
          className="w-full py-2 btn btn-primary disabled:opacity-50">
          {busy ? "Creating…" : "Sign up"}
        </button>
      </form>
      <div className="mt-3 text-sm text-slate-600">
        By signing up you accept our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.<br />
        Already have an account? <Link to="/login" className="hover:underline">Log in</Link>
      </div>
    </div>
  );
}