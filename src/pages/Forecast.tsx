import Hero from "../components/Impact";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { api, ForecastReport, errorText } from "../api";

export default function ForecastPage() {
  const { id } = useParams();
  const pid = Number(id);

  const { data, error } = useQuery<ForecastReport>({
    queryKey: ["forecast", pid],
    queryFn: async () => (await api.get(`/projects/${pid}/forecast`)).data,
  });

  if (error) return <p className="err">{errorText(error)}</p>;
  if (!data) return <div>Loading…</div>;

  const chartData = data.lines.map(l => ({
    name: `#${l.milestone_id} ${l.title.slice(0, 20)}`,
    forecast: Number(l.forecast_cost.toFixed(6)),
    actual: Number(l.actual_cost.toFixed(6)),
  }));

  return (
    <div>
      <Hero title={<>Cost Forecast</>} />

      <div className="grid md:grid-cols-4 gap-4 mb-6">
        <Card label="Forecast" value={`$${data.total_forecast.toFixed(6)}`} />
        <Card label="Actual" value={`$${data.total_actual.toFixed(6)}`} />
        <Card label="Variance" value={`$${data.total_variance.toFixed(6)}`} />
        <Card label="Cloud-equiv" value={`$${data.cloud_equiv_forecast.toFixed(6)}`} />
      </div>

      <div className="h-96 bg-[#0A0F2C] rounded-3xl p-5 shadow-2xl shadow-violet-900/25">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <Tooltip
              contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12 }}
            />
            <Legend />
            <Bar dataKey="forecast" fill="#5B21F5" />
            <Bar dataKey="actual" fill="#10b981" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table className="mt-6 w-full text-sm">
        <thead className="text-slate-600 border-b border-slate-200">
          <tr>
            <th className="text-left p-2">Milestone</th>
            <th className="text-left p-2">Status</th>
            <th className="text-right p-2">Forecast</th>
            <th className="text-right p-2">Actual</th>
            <th className="text-right p-2">Variance</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map(l => (
            <tr key={l.milestone_id} className="border-b border-slate-100">
              <td className="p-2">{l.title}</td>
              <td className="p-2 text-slate-600">{l.status}</td>
              <td className="p-2 text-right">${l.forecast_cost.toFixed(6)}</td>
              <td className="p-2 text-right">${l.actual_cost.toFixed(6)}</td>
              <td className={`p-2 text-right ${l.variance > 0 ? "text-red-600" : "text-emerald-700"}`}>
                ${l.variance.toFixed(6)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 rounded card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold mt-1">{value}</div>
    </div>
  );
}