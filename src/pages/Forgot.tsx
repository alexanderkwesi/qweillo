import Hero from "../components/Impact";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText } from "../api";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await api.post("/auth/forgot", { email });
      setSent(true);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto">
      <Hero tone="violet" title={<>Forgot password</>} />
      {sent ? (
        <div className="text-emerald-700 text-sm">
          If an account exists for {email}, a reset link is on its way.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3 card rounded p-6">
          <input className="w-full p-2 rounded input"
            placeholder="Email" type="email" value={email}
            onChange={e => setEmail(e.target.value)} required />
          {err && <p className="err">{err}</p>}
          <button disabled={busy}
            className="w-full py-2 btn btn-primary disabled:opacity-50">
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
      <div className="mt-3 text-sm">
        <Link to="/login" className="text-violet-700 hover:underline">← Back to login</Link>
      </div>
    </div>
  );
}