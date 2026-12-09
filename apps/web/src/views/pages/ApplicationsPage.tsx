import { useMemo, useState } from "react";
import { useApplications } from "../../controllers/useApplications";
import { downloadFile } from "../../models/api";
import type { ApplicationStatus } from "../../models/types";

const STATUSES: ApplicationStatus[] = [
  "NEW", "ANALYZED", "PDF_READY", "QUEUED_APPLY", "NEEDS_USER_ACTION",
  "APPLIED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN", "FAILED"
];

const STATUS_LABEL: Record<ApplicationStatus, string> = {
  NEW: "Nova",
  ANALYZED: "Analisada",
  PDF_READY: "PDF pronto",
  QUEUED_APPLY: "Na fila",
  NEEDS_USER_ACTION: "Ação necessária",
  APPLIED: "Aplicada",
  INTERVIEW: "Entrevista",
  OFFER: "Oferta",
  REJECTED: "Rejeitada",
  WITHDRAWN: "Retirada",
  FAILED: "Falhou"
};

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

const IN_PROGRESS: ApplicationStatus[] = [
  "NEW", "ANALYZED", "PDF_READY", "QUEUED_APPLY", "NEEDS_USER_ACTION", "APPLIED", "INTERVIEW"
];

const ALLOWED_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  NEW: ["ANALYZED", "WITHDRAWN", "FAILED"],
  ANALYZED: ["PDF_READY", "WITHDRAWN", "FAILED"],
  PDF_READY: ["QUEUED_APPLY", "WITHDRAWN", "FAILED"],
  QUEUED_APPLY: ["APPLIED", "NEEDS_USER_ACTION", "FAILED", "WITHDRAWN"],
  NEEDS_USER_ACTION: ["QUEUED_APPLY", "APPLIED", "WITHDRAWN", "FAILED"],
  APPLIED: ["INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["OFFER", "REJECTED", "WITHDRAWN"],
  OFFER: ["WITHDRAWN"],
  REJECTED: [],
  WITHDRAWN: [],
  FAILED: ["QUEUED_APPLY", "WITHDRAWN"]
};

const FILTER_OPTIONS: Array<{ value: "" | ApplicationStatus; label: string }> = [
  { value: "", label: "Todos os status" },
  ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))
];

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString("pt-BR") : null;
}

function formatSalary(app: { salaryExpected?: number | null }) {
  if (typeof app.salaryExpected !== "number") return null;
  return app.salaryExpected.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function ApplicationsPage() {
  const { data, isLoading, error, refetch, updateStatus } = useApplications();
  const [statusFilter, setStatusFilter] = useState<"" | ApplicationStatus>("");
  const [query, setQuery] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const byStatus = new Map<ApplicationStatus, number>();
    for (const item of data?.items ?? []) {
      byStatus.set(item.status, (byStatus.get(item.status) ?? 0) + 1);
    }
    const total = data?.metrics?.total ?? data?.items.length ?? 0;
    const applied = byStatus.get("APPLIED") ?? 0;
    const interviews = byStatus.get("INTERVIEW") ?? 0;
    const offers = byStatus.get("OFFER") ?? 0;
    const inProgress = IN_PROGRESS.reduce((acc, s) => acc + (byStatus.get(s) ?? 0), 0);
    return { total, applied, interviews, offers, inProgress };
  }, [data]);

  const items = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (data?.items ?? []).filter((app) => {
      if (statusFilter && app.status !== statusFilter) return false;
      if (!term) return true;
      return `${app.job.title} ${app.job.company} ${app.sourcePortal}`.toLowerCase().includes(term);
    });
  }, [data, query, statusFilter]);

  const handleDownload = async (resumeId: string, fileName?: string) => {
    setActionError(null);
    setDownloadingId(resumeId);
    try {
      await downloadFile(`/api/ats/resumes/${resumeId}/download`, fileName);
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-indigo-400 text-sm font-medium">Acompanhamento</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Candidaturas</h1>
          <p className="text-slate-400 text-sm mt-1">Gerencie o andamento de cada candidatura e baixe o PDF gerado.</p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2">
            <Metric label="Total" value={counts.total} />
            <Metric label="Em andamento" value={counts.inProgress} tone="text-amber-300" />
            <Metric label="Aplicadas" value={counts.applied} tone="text-indigo-300" />
            <Metric label="Entrevistas" value={counts.interviews} tone="text-violet-300" />
            <Metric label="Ofertas" value={counts.offers} tone="text-emerald-300" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center">
        <input
          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 sm:max-w-sm"
          placeholder="Buscar por vaga, empresa ou portal..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 sm:w-56"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "" | ApplicationStatus)}
        >
          {FILTER_OPTIONS.map((option) => (
            <option key={option.value || "all"} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {(query || statusFilter) && (
          <button
            onClick={() => { setQuery(""); setStatusFilter(""); }}
            className="text-xs font-medium text-slate-400 hover:text-indigo-400 transition-colors sm:ml-auto"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {isLoading && <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-slate-400">Carregando candidaturas...</div>}

      {error && (
        <div className="flex flex-col items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300 sm:flex-row sm:items-center sm:justify-between">
          <span>{(error as Error).message}</span>
          <button
            onClick={() => refetch()}
            className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/15 transition-colors"
          >
            Tentar novamente
          </button>
        </div>
      )}
      {actionError && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{actionError}</div>}
      {updateStatus.error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{updateStatus.error.message}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((app) => {
          const salary = formatSalary(app);
          const appliedAt = formatDate(app.appliedAt);
          const nextStepAt = formatDate(app.nextStepAt);
          return (
            <article
              key={app.id}
              className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/55 p-5 transition-colors hover:border-indigo-500/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold leading-snug text-slate-100 line-clamp-2">{app.job.title}</h2>
                  <p className="mt-1 truncate text-sm text-slate-400">{app.job.company} · {app.sourcePortal}</p>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusStyle[app.status] ?? "bg-slate-800 text-slate-300 border-slate-700"}`}>
                  {STATUS_LABEL[app.status] ?? app.status}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                {salary && <span>{salary}</span>}
                <span>{appliedAt ? `Aplicada em ${appliedAt}` : "Ainda não aplicada"}</span>
                {nextStepAt && <span>Próxima etapa: {nextStepAt}</span>}
              </div>

              {app.notes && <p className="mt-2 text-sm text-slate-400 line-clamp-2">{app.notes}</p>}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                <label className="flex items-center gap-2">
                  <span className="sr-only">Status da candidatura</span>
                  <select
                    className="h-9 cursor-pointer rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-50"
                    value={app.status}
                    disabled={updateStatus.isPending}
                    onChange={(e) => {
                      setActionError(null);
                      updateStatus.mutate({ id: app.id, status: e.target.value as ApplicationStatus });
                    }}
                  >
                    {[app.status, ...ALLOWED_TRANSITIONS[app.status]].map((s) => (
                      <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center gap-2">
                  {app.resume && (
                    <button
                      type="button"
                      onClick={() => handleDownload(app.resume!.id, app.resume!.fileName)}
                      disabled={downloadingId === app.resume.id}
                      className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
                    >
                      {downloadingId === app.resume.id ? "Baixando..." : "Baixar PDF"}
                    </button>
                  )}
                  <a
                    href={app.job.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-indigo-900/20 transition-colors hover:bg-indigo-500"
                  >
                    Abrir vaga
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {!isLoading && !error && (data?.items.length ?? 0) === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <p className="font-medium text-slate-300">Nenhuma candidatura ainda</p>
          <p className="mt-1 text-sm text-slate-500">Analise uma vaga e gere o PDF para iniciar o acompanhamento.</p>
        </div>
      )}

      {!isLoading && !error && (data?.items.length ?? 0) > 0 && items.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <p className="font-medium text-slate-300">Nenhuma candidatura encontrada</p>
          <p className="mt-1 text-sm text-slate-500">Tente outro status ou limpe os filtros.</p>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, tone = "text-white" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`text-lg font-semibold ${tone}`}>{value}</div>
    </div>
  );
}
