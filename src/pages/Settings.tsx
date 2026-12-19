import Hero from "../components/Impact";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";
import BillingPlans from "../components/BillingPlans";
import { useAuth } from "../auth";
import ExportMenu from "../components/ExportMenu";

type Billing = {
  plan: string; status: string;
  monthly_token_quota: number; monthly_token_used: number;
  current_period_end: string | null;
};

export default function Settings() {
  const { user, refresh } = useAuth();
  const qc = useQueryClient();

  const [name, setName] = useState(user?.name || "");
  useEffect(() => { setName(user?.name || ""); }, [user]);

  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data: billing } = useQuery<Billing>({
    queryKey: ["billing"],
    queryFn: async () => (await api.get("/auth/me/billing")).data,
  });

  const saveName = useMutation({
    mutationFn: async () => (await api.patch("/auth/me", { name })).data,
    onSuccess: async () => {
      setMsg("Profile updated"); setErr(null);
      await refresh();
      qc.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e) => { setErr(errorText(e, "Profile update failed")); setMsg(null); },
  });

  const changePw = useMutation({
    mutationFn: async () =>
      (await api.post("/auth/me/password", {
        current_password: curPw, new_password: newPw,
      })).data,
    onSuccess: () => {
      setMsg("Password updated"); setErr(null);
      setCurPw(""); setNewPw("");
    },
    onError: (e: any) => {
      setErr(errorText(e, "Password change failed"));
      setMsg(null);
    },
  });

  return (
    <div className="max-w-2xl space-y-8">
      <Hero title={<>Settings</>} />

      <section>
        <h2 className="text-lg font-semibold mb-2">Profile</h2>
        <label className="block text-xs text-slate-500 mb-1">Email</label>
        <input disabled value={user?.email || ""}
          className="w-full p-2 mb-3 rounded input opacity-60" />
        <label className="block text-xs text-slate-500 mb-1">Display name</label>
        <input value={name} onChange={e => setName(e.target.value)}
          className="w-full p-2 mb-3 rounded input" />
        <button onClick={() => saveName.mutate()}
          disabled={saveName.isPending}
          className="px-3 py-2 btn btn-primary text-sm disabled:opacity-50">
          Save profile
        </button>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-2">Change password</h2>
        <input type="password" placeholder="Current password" value={curPw}
          onChange={e => setCurPw(e.target.value)}
          className="w-full p-2 mb-2 rounded input" />
        <input type="password" placeholder="New password (min 8)" value={newPw}
          onChange={e => setNewPw(e.target.value)}
          className="w-full p-2 mb-2 rounded input" />
        <button onClick={() => changePw.mutate()}
          disabled={changePw.isPending || !curPw || newPw.length < 8}
          className="px-3 py-2 btn btn-primary text-sm disabled:opacity-50">
          Update password
        </button>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-2">Billing</h2>
        {billing ? (
          <div className="p-4 rounded card space-y-2">
            <Row label="Plan" value={billing.plan} />
            <Row label="Status" value={billing.status} />
            <Row label="Tokens used"
              value={`${billing.monthly_token_used.toLocaleString()} / ${billing.monthly_token_quota.toLocaleString()}`} />
            {billing.current_period_end && (
              <Row label="Renews"
                value={new Date(billing.current_period_end).toLocaleDateString()} />
            )}
            <BillingPlans />
          </div>
        ) : <div className="text-slate-500 text-sm">Loading…</div>}
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-1">Your data</h2>
        <p className="text-sm text-slate-600 mb-3">
          Download every project you can access — milestones, tasks, priorities, due dates,
          assignees and comments — in an open format, any time.
        </p>
        <ExportMenu path="/export" label="Export all data" />
      </section>

      {(msg || err) && (
        <div className={`text-sm ${err ? "text-red-600" : "text-emerald-700"}`}>
          {err || msg}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-600">{label}</span>
      <span>{value}</span>
    </div>
  );
}