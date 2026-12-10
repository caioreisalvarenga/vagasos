import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "../../controllers/useTheme";

export function AuthLayout({ title, subtitle, children }: { title?: string; subtitle?: string; children: ReactNode }) {
  const { theme, toggle } = useTheme();
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-slate-950 text-slate-100 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.16),_transparent_45%),radial-gradient(ellipse_at_bottom,_rgba(14,165,233,0.08),_transparent_40%)]" />
      <div className="absolute top-4 right-4">
        <button
          onClick={toggle}
          className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-900 hover:text-slate-100 transition"
          aria-label="Alternar tema"
        >
          {theme === "dark" ? "Claro" : "Escuro"}
        </button>
      </div>
      <div className="relative w-full max-w-md bg-slate-900/70 border border-slate-800 rounded-2xl shadow-glow backdrop-blur p-6 sm:p-8">
        <Link to="/" className="mb-6 flex flex-col items-center gap-3 text-center font-bold text-xl text-slate-100">
          <img src="/favicon.svg" alt="Logo do VagaOS" className="h-14 w-14 rounded-2xl shadow-glow" />
          <span>
            Vaga<span className="text-indigo-400">OS</span>
          </span>
        </Link>
        {title && <h1 className="text-2xl font-semibold text-center">{title}</h1>}
        {subtitle && <p className="mt-2 text-center text-sm text-slate-400">{subtitle}</p>}
        <div className={title || subtitle ? "mt-6" : "mt-2"}>{children}</div>
      </div>
    </div>
  );
}
