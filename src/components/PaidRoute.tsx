import { Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ProtectedRoute from "./Protected_Route";
import { api, errorText } from "../api";

export type Access = { paid: boolean; plan: string; status: string; until: string | null };

// Cheap check (no PayPal call). The server enforces the same rule on every API route.
export function useAccess() {
  return useQuery({
    queryKey: ["access"],
    queryFn: async () => (await api.get("/billing/access")).data as Access,
    staleTime: 30_000,
  });
}

function Gate({ children }: { children: React.ReactNode }) {
  const q = useAccess();
  if (q.isLoading) return <p className="text-slate-500">Checking your subscription…</p>;
  if (q.isError) {
    return (
      <p role="alert" className="text-red-700">
        {errorText(q.error)} <button className="underline" onClick={() => q.refetch()}>Try again</button>
      </p>
    );
  }
  if (!q.data?.paid) return <Navigate to="/billing" replace />;
  return <>{children}</>;
}

/** Login required, plus an active paid plan. */
export default function PaidRoute({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute><Gate>{children}</Gate></ProtectedRoute>;
}