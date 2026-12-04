import { useApplications } from "../../controllers/useApplications";
import type { ApplicationStatus } from "../../models/types";

const STATUSES: ApplicationStatus[] = [
  "NEW", "ANALYZED", "PDF_READY", "QUEUED_APPLY", "NEEDS_USER_ACTION",
  "APPLIED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN", "FAILED"
];

const statusStyle: Record<string, string> = {
  NEW: "bg-slate-700/50 text-slate-200 border-slate-600",
  ANALYZED: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  PDF_READY: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  QUEUED_APPLY: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  NEEDS_USER_ACTION: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  APPLIED: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  INTERVIEW: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  OFFER: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  REJECTED: "bg-red-500/15 text-red-300 border-red-500/30",
  WITHDRAWN: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
  FAILED: "bg-rose-500/15 text-rose-300 border-rose-500/30"
};

export function ApplicationsPage() {
  const { data, isLoading, error, updateStatus } = useApplications();
  const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-indigo-400 text-sm font-medium">Acompanhamento</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Candidaturas</h1>
        </div>
        {data && (
          <div className="flex gap-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2">
              <div className="text-xs text-slate-400">Total</div>
              <div className="text-lg font-semibold text-white">{data.metrics.total}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2">
              <div className="text-xs text-slate-400">Aplicadas</div>
              <div className="text-lg font-semibold text-indigo-300">{data.metrics.applied}</div>
            </div>
          </div>
        )}
      </div>

      {isLoading && <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-slate-400">Carregando candidaturas...</div>}
      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300 text-sm">{(error as Error).message}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data?.items.map((app) => (
          <article
            key={app.id}
            onClick={() => window.open(app.job.sourceUrl, "_blank", "noopener,noreferrer")}
            className="group cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/55 hover:bg-slate-900/80 hover:border-indigo-500/40 transition p-5 flex flex-col"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold text-slate-100 group-hover:text-white line-clamp-2">{app.job.title}</h2>
                <p className="text-sm text-slate-400 mt-1">{app.job.company} · {app.sourcePortal}</p>
              </div>
              <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusStyle[app.status] ?? "bg-slate-800 text-slate-300 border-slate-700"}`}>
                {app.status}
              </span>
            </div>

            <div className="mt-3 text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
              <span>Remoto</span>
              <span>{app.appliedAt ? `Aplicada em ${new Date(app.appliedAt).toLocaleDateString("pt-BR")}` : "Não aplicada"}</span>
              {app.nextStepAt && <span>Próxima etapa: {new Date(app.nextStepAt).toLocaleDateString("pt-BR")}</span>}
            </div>
            {app.notes && <p className="text-sm text-slate-400 mt-2 line-clamp-2">{app.notes}</p>}

            <div className="mt-auto pt-4 flex items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
              <select
                className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                value={app.status}
                onChange={(e) => updateStatus.mutate({ id: app.id, status: e.target.value as ApplicationStatus })}
              >
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {app.resume && (
                <a
                  className="rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-sm px-3 py-2 transition"
                  href={`${apiBase}/api/ats/resumes/${app.resume.id}/download`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Baixar PDF
                </a>
              )}
            </div>
          </article>
        ))}
      </div>

      {!isLoading && data?.items.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <p className="text-slate-300 font-medium">Nenhuma candidatura ainda</p>
          <p className="text-slate-500 text-sm mt-1">Analise uma vaga e gere o PDF para iniciar o acompanhamento.</p>
        </div>
      )}
    </div>
  );
}
