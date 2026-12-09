import { useMemo, useState } from "react";
import { useApplications } from "../../controllers/useApplications";

type StatusFilter = "all" | "applied" | "pending";

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "applied", label: "Candidatou" },
  { value: "pending", label: "Não candidatou" }
];

function isApplied(app: { status: string; appliedAt?: string | null }) {
  return app.status === "APPLIED" || !!app.appliedAt;
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString("pt-BR") : null;
}

function formatSalary(app: { salaryExpected?: number | null }) {
  if (typeof app.salaryExpected !== "number") return null;
  return app.salaryExpected.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function ApplicationsPage() {
  const { data, isLoading, error, refetch, updateStatus } = useApplications();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const items = data?.items ?? [];
    return { total: data?.metrics?.total ?? items.length ?? 0 };
  }, [data]);

  const items = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (data?.items ?? []).filter((app) => {
      if (statusFilter === "applied" && !isApplied(app)) return false;
      if (statusFilter === "pending" && isApplied(app)) return false;
      if (!term) return true;
      return `${app.job.title} ${app.job.company} ${app.sourcePortal}`.toLowerCase().includes(term);
    });
  }, [data, query, statusFilter]);

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-indigo-400 text-sm font-medium">Acompanhamento</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">Candidaturas</h1>
          <p className="text-slate-400 text-sm mt-1">Veja as vagas que você já se candidatou</p>
        </div>
        {data && (
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 text-sm font-medium text-indigo-200">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
            {counts.total} {counts.total === 1 ? "candidatura" : "candidaturas"}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950/60 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            placeholder="Buscar por vaga, empresa ou portal..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 sm:w-48"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
        >
          {FILTERS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        {(query || statusFilter !== "all") && (
          <button
            onClick={() => { setQuery(""); setStatusFilter("all"); }}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors sm:ml-auto"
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
      {updateStatus.error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{updateStatus.error.message}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((app) => {
          const applied = isApplied(app);
          const salary = formatSalary(app);
          const appliedAt = formatDate(app.appliedAt);
          return (
            <article
              key={app.id}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/55 p-5 transition-all hover:-translate-y-0.5 hover:border-indigo-500/40 hover:bg-slate-900/80 hover:shadow-glow"
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold leading-snug text-slate-100 line-clamp-2 group-hover:text-slate-100">{app.job.title}</h2>
                  <p className="mt-1 truncate text-sm text-slate-400">{app.job.company} · {app.sourcePortal}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    applied
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : "bg-slate-800 text-slate-300 border-slate-700"
                  }`}
                >
                  {applied ? "Candidatou" : "Não candidatou"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                {salary && <span>{salary}</span>}
                {applied && appliedAt && <span>Candidatou em {appliedAt}</span>}
              </div>

              {app.notes && <p className="mt-2 text-sm text-slate-400 line-clamp-2">{app.notes}</p>}

              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <a
                  href={app.job.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 transition-colors hover:bg-slate-800 hover:text-slate-100"
                >
                  Abrir vaga
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 17 17 7" />
                    <path d="M7 7h10v10" />
                  </svg>
                </a>
                {applied ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                    Candidatura registrada
                  </span>
                ) : (
                  <button
                    onClick={() => updateStatus.mutate({ id: app.id, status: "APPLIED" })}
                    disabled={updateStatus.isPending}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-emerald-900/20 transition-colors hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {updateStatus.isPending ? "Salvando..." : "Candidatou"}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {!isLoading && !error && (data?.items.length ?? 0) === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/10 text-xl">🗂️</div>
          <p className="font-medium text-slate-200">Nenhuma candidatura ainda</p>
          <p className="mt-1 text-sm text-slate-500">Analise uma vaga para iniciar o acompanhamento.</p>
        </div>
      )}

      {!isLoading && !error && (data?.items.length ?? 0) > 0 && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-xl">🔎</div>
          <p className="font-medium text-slate-200">Nenhuma candidatura encontrada</p>
          <p className="mt-1 text-sm text-slate-500">Tente outro filtro ou limpe a busca.</p>
        </div>
      )}
    </div>
  );
}
