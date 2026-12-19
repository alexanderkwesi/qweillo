import Hero from "../components/Impact";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText } from "../api";

const EMPTY = { name: "", email: "", subject: "", message: "", website: "" };

export default function Contact() {
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("busy"); setErr("");
    try {
      await api.post("/support/contact", form);
      setForm(EMPTY); setState("sent");
    } catch (error) {
      setErr(errorText(error)); setState("idle");
    }
  };
  const field = (key: keyof typeof EMPTY, label: string, extra: object = {}) => {
    const Tag: any = key === "message" ? "textarea" : "input";
    return (
      <label className="block text-sm font-semibold">{label}
        <Tag className={`mt-1 w-full p-2 rounded input font-normal ${key === "message" ? "h-36" : ""}`} required
          value={form[key]} onChange={(e: any) => setForm({ ...form, [key]: e.target.value })} {...extra} />
      </label>
    );
  };
  return (
    <>
      <Hero tone="violet" title={<>Contact us</>} sub={<>Questions about your account, billing or data? Send us a message.</>} />
      {state === "sent" ? (
        <p role="status" className="text-emerald-700">Message received. We'll reply by email. <Link to="/" className="underline">Back to home</Link></p>
      ) : (
        <form onSubmit={submit} className="space-y-4 card rounded p-6">
          {field("name", "Your name", { maxLength: 100 })}
          {field("email", "Email", { type: "email" })}
          {field("subject", "Subject", { maxLength: 150 })}
          {field("message", "Message", { minLength: 10, maxLength: 4000 })}
          <input className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website}
            onChange={e => setForm({ ...form, website: e.target.value })} />
          {err && <p className="err">{err}</p>}
          <button className="px-5 py-3 btn btn-primary disabled:opacity-50" disabled={state === "busy"}>
            {state === "busy" ? "Sending…" : "Send message"}
          </button>
        </form>
      )}
    </>
  );
}
