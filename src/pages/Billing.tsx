import Hero from "../components/Impact";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "../api";
import { useAccess } from "../components/PaidRoute";
import BillingPlans from "../components/BillingPlans";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Billing() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();

  const access = useAccess();
  // PayPal sends the customer back here with ?paypal=success&subscription_id=...
  const subId = params.get("paypal") === "success" ? params.get("subscription_id") : null;
  const confirm = useQuery({
    queryKey: ["confirm", subId],
    enabled: !!subId,
    retry: false,
    queryFn: async () => (await api.post("/billing/confirm", { subscription_id: subId })).data as { status: string },
    // PayPal can take a few seconds to mark a new subscription ACTIVE
    refetchInterval: q =>
      q.state.status === "error" || q.state.data?.status === "ACTIVE" || q.state.dataUpdateCount >= 10 ? false : 3000,
  });

  useEffect(() => {
    if (confirm.data?.status === "ACTIVE") qc.invalidateQueries({ queryKey: ["access"] });
  }, [confirm.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (access.data?.paid && subId) setParams({}, { replace: true });
  }, [access.data?.paid, subId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (access.isLoading) return <p className="text-slate-500">Loading…</p>;

  // ---- already paid ----
  if (access.data?.paid) {
    const a = access.data;
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <div className="mx-auto w-14 h-14 rounded-full bg-violet-100 text-violet-700 grid place-items-center">
          <svg viewBox="0 0 20 20" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 10.5l4 4 8-9" /></svg>
        </div>
        <Hero tone="violet" title={<>You're on {cap(a.plan)}</>} sub={<>{a.status === "canceled" && a.until
            ? `Your subscription is cancelled. You keep access until ${new Date(a.until + "Z").toLocaleDateString()}.`
            : "Your subscription is active. PayPal bills you monthly until you cancel."}</>} />
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/dashboard" className="btn btn-primary px-4 py-2 font-semibold">Go to dashboard</Link>
          <Link to="/settings" className="btn btn-soft px-4 py-2 font-semibold">Manage plan</Link>
        </div>
      </div>
    );
  }

  // ---- returned from PayPal, waiting for it to confirm ----
  if (subId) {
    const failed = confirm.isError;
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <Hero tone="violet" title={<>{failed ? "We couldn't confirm your payment" : "Confirming your payment"}</>} sub={<>{failed
            ? errorText(confirm.error)
            : confirm.data && confirm.data.status !== "ACTIVE"
              ? `PayPal reports the subscription as ${confirm.data.status.toLowerCase().replace(/_/g, " ")}. This usually clears within a minute.`
              : "This takes a few seconds. Please keep this page open."}</>} />
        <button className="btn btn-soft mt-6 px-4 py-2 font-semibold" onClick={() => confirm.refetch()}>Check again</button>
      </div>
    );
  }

  // ---- choose a plan (plans are fetched and displayed by BillingPlans) ----
  return (
    <div className="max-w-5xl mx-auto">
      <Hero tone="violet" title={<>Choose a plan to start using Qweillo</>} sub={<>Every plan includes all features. Plans differ only in monthly tokens. Pay monthly through PayPal and cancel whenever you like.</>} />
      <BillingPlans variant="checkout" />
    </div>
  );
}
