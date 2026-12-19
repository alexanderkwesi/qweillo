import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";

type Plan = { tier: string; tokens: number; price: string };

// backend sends e.g. "USD 19.00"
const money = (s: string) => {
  const [cur, val] = s.split(" ");
  return cur === "USD" && val ? `$${val}` : s;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const Tick = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 mt-0.5 shrink-0 text-violet-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 10.5l4 4 8-9" />
  </svg>
);

/**
 * The one place plans are fetched and displayed.
 *  - "compact":  one line per plan (Settings page). Also confirms a PayPal return.
 *  - "checkout": plan cards + order summary (Billing page). The Billing page itself
 *                confirms the PayPal return, so this variant does not.
 */
export default function BillingPlans({ variant = "compact" }: { variant?: "compact" | "checkout" }) {
  const checkout = variant === "checkout";
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [picked, setPicked] = useState("");
  const returned = !checkout && params.get("paypal") === "success" ? params.get("subscription_id") : null;

  const q = useQuery({ queryKey: ["plans"], queryFn: async () => (await api.get("/billing/plans")).data });
  const confirm = useQuery({
    queryKey: ["confirm", returned], enabled: !!returned,
    queryFn: async () => (await api.post("/billing/confirm", { subscription_id: returned })).data,
  });
  useEffect(() => {
    if (confirm.data?.status === "ACTIVE") {
      setParams({}, { replace: true });
      qc.invalidateQueries({ queryKey: ["plans"] });
      qc.invalidateQueries({ queryKey: ["billing"] });
    }
  }, [confirm.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => qc.invalidateQueries(),
  });
  const subscribe = (tier: string) => act.mutate(async () => {
    const { data } = await api.post("/billing/subscribe", { tier });
    window.location.href = data.url;       // PayPal approval page
    await new Promise(() => {});           // stay "pending" while the browser navigates away
  });

  const d = q.data;
  const list: Plan[] = d?.plans ?? [];
  const paid = d && d.current !== "free" && d.status === "active";
  const error = q.error || confirm.error || act.error;

  // ---------- checkout layout ----------
  if (checkout) {
    if (q.isLoading) return <p className="text-slate-500">Loading…</p>;
    const plan = list.find(p => p.tier === picked) ?? list[0];
    return (
      <div>
        {d?.sandbox && <p className="mt-2 text-sm text-slate-500">Test mode: no real money is charged.</p>}
        {q.isError && <p role="alert" className="mt-4 text-sm text-red-700">{errorText(q.error)}</p>}
        {!q.isError && !list.length && (
          <p role="alert" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Paid plans aren't available yet. Please check back soon.
          </p>
        )}

        {plan && (
          <div className="mt-8 grid lg:grid-cols-[1fr_380px] gap-8 items-start">
            <div className="grid gap-4" role="radiogroup" aria-label="Plan">
              {list.map(p => {
                const on = p.tier === plan.tier;
                return (
                  <button
                    key={p.tier}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPicked(p.tier)}
                    className={`text-left rounded-2xl border-2 p-6 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 ${
                      on ? "border-violet-600 bg-[#F1EDFF]" : "border-slate-200 bg-white hover:border-slate-300"}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-xl font-bold text-slate-900">{cap(p.tier)}</h2>
                        <p className="mt-1 text-sm text-slate-600">{p.tokens.toLocaleString()} tokens each month</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-3xl font-bold text-slate-900">{money(p.price)}</span>
                        <span className="text-sm text-slate-500"> / month</span>
                      </div>
                    </div>
                    <ul className="mt-4 text-sm text-slate-700 space-y-2">
                      <li className="flex gap-2"><Tick />Projects, milestones, forecasts, diagrams and sprints</li>
                      <li className="flex gap-2"><Tick />Task board, comments and data export</li>
                      <li className="flex gap-2"><Tick />Teams, shared projects and workload view</li>
                      <li className="flex gap-2"><Tick />Token allowance resets every billing period</li>
                    </ul>
                  </button>
                );
              })}
            </div>

            <aside className="rounded-2xl border border-slate-200 bg-white p-6 lg:sticky lg:top-28">
              <h2 className="text-lg font-bold text-slate-900">Order summary</h2>
              <dl className="mt-4 text-sm space-y-2">
                <div className="flex justify-between"><dt className="text-slate-600">Qweillo {cap(plan.tier)}</dt><dd className="font-semibold text-slate-900">{money(plan.price)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Billed</dt><dd className="text-slate-900">Monthly</dd></div>
                <div className="flex justify-between border-t border-slate-200 pt-3 mt-3 text-base">
                  <dt className="font-semibold text-slate-900">Due today</dt><dd className="font-bold text-slate-900">{money(plan.price)}</dd>
                </div>
              </dl>

              <button
                className="mt-6 w-full px-4 py-3 rounded-full bg-[#FFC439] hover:bg-[#f5b921] text-slate-900 font-bold disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
                disabled={act.isPending || !!paid}
                onClick={() => subscribe(plan.tier)}
              >
                {act.isPending ? "Opening PayPal…" : "Pay with PayPal"}
              </button>
              {act.isError && <p role="alert" className="mt-4 text-sm text-red-700">{errorText(act.error)}</p>}

              <p className="mt-6 text-xs text-slate-500 leading-relaxed">
                You'll finish payment on PayPal. We never see your card or bank details. By subscribing you agree to our{" "}
                <a href="/terms" className="underline">Terms</a> and <a href="/refunds" className="underline">Refund policy</a>.
              </p>
            </aside>
          </div>
        )}
      </div>
    );
  }

  // ---------- compact layout ----------
  return (
    <div className="pt-2 space-y-3 text-sm">
      {d?.sandbox && <p className="text-slate-500">Test mode: no real money is charged.</p>}
      {confirm.data && confirm.data.status !== "ACTIVE" && (
        <p>PayPal is still processing your payment. <button className="underline" onClick={() => confirm.refetch()}>Check again</button></p>
      )}
      {d && !list.length && <p className="text-slate-500">Paid plans are not available yet.</p>}
      {list.map(p => (
        <div key={p.tier} className="flex flex-wrap items-center gap-3">
          <b className="capitalize">{p.tier}</b>
          <span>{p.price} a month · {p.tokens.toLocaleString()} tokens</span>
          {d.current === p.tier && d.status === "active" ? (
            <span className="ml-auto text-emerald-700 font-semibold">Current plan</span>
          ) : (
            <button className="ml-auto px-3 py-2 btn btn-primary disabled:opacity-50" disabled={paid || act.isPending}
              onClick={() => subscribe(p.tier)}>
              Pay with PayPal
            </button>
          )}
        </div>
      ))}
      {paid && (
        <button className="text-red-600 underline" disabled={act.isPending}
          onClick={() => act.mutate(() => api.post("/billing/cancel"))}>
          Cancel subscription
        </button>
      )}
      {d?.status === "canceled" && d.until && (
        <p>Cancelled. Your plan stays active until {new Date(d.until + "Z").toLocaleDateString()}.</p>
      )}
      {error && <p className="err">{errorText(error)}</p>}
    </div>
  );
}
