import Hero from "../components/Impact";
import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { api, errorText } from "../api";

export default function Reset() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw !== pw2) { setErr("Passwords do not match"); return; }
    setBusy(true);
    try {
      await api.post("/auth/reset", { token, new_password: pw });
      nav("/login");
    } catch (e: any) {
      setErr(errorText(e, "Reset failed"));
    } finally {
      setBusy(false);
    }
  };

  if (!token) return <div className="text-red-600">Missing token.</div>;

  return (
    <div className="max-w-md mx-auto">
      <Hero tone="violet" title={<>Set a new password</>} />
      <form onSubmit={submit} className="space-y-3 card rounded p-6">
        <input className="w-full p-2 rounded input"
          placeholder="New password (min 8)" type="password" value={pw}
          onChange={e => setPw(e.target.value)} required minLength={8} />
        <input className="w-full p-2 rounded input"
          placeholder="Confirm new password" type="password" value={pw2}
          onChange={e => setPw2(e.target.value)} required minLength={8} />
        {err && <div className="text-red-600 text-sm">{err}</div>}
        <button disabled={busy}
          className="w-full py-2 btn btn-primary disabled:opacity-50">
          {busy ? "Saving…" : "Update password"}
        </button>
      </form>
      <div className="mt-3 text-sm">
        <Link to="/login" className="text-violet-700 hover:underline">← Back to login</Link>
      </div>
    </div>
  );
}