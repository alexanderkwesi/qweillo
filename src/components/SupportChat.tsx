import { useState } from "react";
import { api, errorText } from "../api";

type Turn = { role: "user" | "assistant"; text: string };

export default function SupportChat() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Turn[] = [...turns, { role: "user", text: text.trim() }];
    setTurns(next); setText(""); setBusy(true); setErr("");
    try {
      const { data } = await api.post("/support/chat", { messages: next.slice(-6).map(t => ({ ...t, text: t.text.slice(0, 2000) })) });
      setTurns([...next, { role: "assistant", text: data.reply }]);
    } catch (error) {
      setErr(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-20 flex flex-col items-end gap-2">
      {open && (
        <div className="w-[min(22rem,calc(100vw-2rem))] card rounded shadow-xl p-3 text-sm">
          <p className="font-bold">Qweillo support <span className="font-normal text-slate-500">(AI assistant)</span></p>
          <div className="h-72 overflow-y-auto my-2 space-y-2" aria-live="polite">
            <p className="p-2 rounded-lg bg-slate-100">Hi! Ask me how to use Qweillo. Please don't share passwords or payment details.</p>
            {turns.map((t, i) => (
              <p key={i} className={`p-2 rounded-lg whitespace-pre-wrap ${t.role === "user" ? "bg-violet-100 ml-8" : "bg-slate-100 mr-8"}`}>{t.text}</p>
            ))}
            {busy && <p className="text-slate-500">Typing…</p>}
            {err && <p className="err">{err}</p>}
          </div>
          <form onSubmit={send} className="flex gap-2">
            <input aria-label="Your question" className="flex-1 p-2 rounded input" maxLength={1000} value={text} onChange={e => setText(e.target.value)} />
            <button className="px-3 py-2 btn btn-primary" disabled={busy || !text.trim()}>Send</button>
          </form>
          <a href="https://www.qweillo.app/contact" className="block mt-2 text-violet-700 underline">Contact a person</a>
        </div>
      )}
      <button className="px-4 py-3 btn btn-primary shadow-lg" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Close chat" : "Help"}
      </button>
    </div>
  );
}
