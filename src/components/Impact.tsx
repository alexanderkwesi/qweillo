import type { ReactNode } from "react";

// Shared visual language from Home.tsx: navy/violet bands, cut polygons, colour accents
const CUT = "polygon(0 0,94% 0,100% 14%,100% 100%,6% 100%,0 86%)";
const HEX = "polygon(25% 3%,75% 3%,100% 50%,75% 97%,25% 97%,0 50%)";

const CSS = `
@keyframes qw-rise{from{transform:translateY(22px);opacity:0}to{transform:none;opacity:1}}
.qw-rise{animation:qw-rise .9s cubic-bezier(.2,.8,.2,1) both}
@media (prefers-reduced-motion:reduce){.qw-rise{animation:none}}
.card{border-radius:1.25rem!important;border-top:5px solid #5B21F5!important;box-shadow:0 18px 40px -24px rgba(91,33,245,.45)}
.card:nth-child(4n+2){border-top-color:#10A760!important}
.card:nth-child(4n+3){border-top-color:#0A7CFF!important}
.card:nth-child(4n){border-top-color:#FFA90A!important}
h2{font-size:1.6rem!important;line-height:1.2!important;font-weight:800!important;letter-spacing:-.025em}
.input{border-radius:.75rem!important}
.btn{font-weight:700}
thead{background:#F1EDFF;color:#0A0F2C}
`;

export default function Hero({ title, sub, tone = "navy", children }: {
  title?: ReactNode; sub?: ReactNode; tone?: "navy" | "violet"; children?: ReactNode;
}) {
  const shape = (cls: string, background: string, clipPath: string) =>
    <div aria-hidden="true" className={`absolute ${cls}`} style={{ background, clipPath }} />;
  return (
    <>
      <style>{CSS}</style>
      <header className="qw-rise relative overflow-hidden text-white text-left px-6 py-10 md:px-10 md:py-12 mb-6"
        style={{ background: tone === "navy" ? "#0A0F2C" : "#5B21F5", clipPath: CUT }}>
        {shape("inset-0", "radial-gradient(60% 80% at 85% 20%, rgba(154,123,255,.45), transparent 70%)", "none")}
        {shape("right-0 bottom-0 w-32 h-20", "#FFA90A", "polygon(100% 0,100% 100%,0 100%)")}
        {shape("right-8 top-6 w-12 h-12", "#10A760", HEX)}
        {shape("right-24 top-16 w-7 h-7", "#0A7CFF", HEX)}
        <div className="relative">
          {title && <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.05] pr-16 break-words">{title}</h1>}
          {sub && <p className="mt-4 text-lg text-slate-200 max-w-2xl">{sub}</p>}
          {children && <div className={`flex flex-wrap gap-2 ${title ? "mt-6" : ""}`}>{children}</div>}
        </div>
      </header>
    </>
  );
}
