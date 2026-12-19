import { useRef, useState } from "react";
import { downloadFile } from "../api";

const OPTIONS: { label: string; hint: string; params: Record<string, string | boolean> }[] = [
  { label: "Everything (JSON)", hint: "Projects, milestones, tasks, comments, document list", params: { format: "json" } },
  { label: "Everything + files (JSON)", hint: "Also embeds uploaded documents (can be large)", params: { format: "json", include_files: true } },
  { label: "Tasks (CSV)", hint: "One row per task, opens in Excel or Sheets", params: { format: "csv", kind: "tasks" } },
  { label: "Comments (CSV)", hint: "One row per comment", params: { format: "csv", kind: "comments" } },
];

/** Dropdown that downloads project data. `path` is "/export" (all) or `/projects/:id/export`. */
export default function ExportMenu({ path, label = "Export" }: { path: string; label?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(params: Record<string, string | boolean>) {
    setBusy(true); setErr(null);
    try { await downloadFile(path, params); ref.current?.removeAttribute("open"); }
    catch { setErr("Export failed. Check the backend is running and try again."); }
    finally { setBusy(false); }
  }

  return (
    <details ref={ref} className="relative inline-block text-sm">
      <summary className="list-none cursor-pointer px-3 py-2 btn btn-soft select-none">
        {busy ? "Preparing…" : `${label} ▾`}
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-72 p-1 rounded card shadow-lg">
        {OPTIONS.map(o => (
          <button key={o.label} disabled={busy} onClick={() => run(o.params)}
            className="block w-full text-left px-3 py-2 rounded hover:bg-slate-50 disabled:opacity-50">
            <span className="font-semibold">{o.label}</span>
            <span className="block text-xs text-slate-500">{o.hint}</span>
          </button>
        ))}
        {err && <p className="err m-1">{err}</p>}
      </div>
    </details>
  );
}
