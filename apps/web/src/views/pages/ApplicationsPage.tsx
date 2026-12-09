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
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Candidaturas</h1>
          <p className="text-slate-400 text-sm mt-1">Marque as vagas em que você já se candidatou.</p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2">
            <Metric label="Total" value={counts.total} />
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
      {updateStatus.error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{updateStatus.error.message}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((app) => {
          const applied = isApplied(app);
          const salary = formatSalary(app);
          const appliedAt = formatDate(app.appliedAt);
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

              <div className="mt-auto flex items-center justify-end pt-4">
                {applied ? (
                  <span className="text-xs text-emerald-300">✓ Candidatura registrada</span>
                ) : (
                  <button
                    onClick={() => updateStatus.mutate({ id: app.id, status: "APPLIED" })}
                    disabled={updateStatus.isPending}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-emerald-900/20 transition-colors hover:bg-emerald-500 disabled:opacity-50"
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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <p className="font-medium text-slate-300">Nenhuma candidatura ainda</p>
          <p className="mt-1 text-sm text-slate-500">Analise uma vaga para iniciar o acompanhamento.</p>
        </div>
      )}

      {!isLoading && !error && (data?.items.length ?? 0) > 0 && items.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <p className="font-medium text-slate-300">Nenhuma candidatura encontrada</p>
          <p className="mt-1 text-sm text-slate-500">Tente outro filtro ou limpe a busca.</p>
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
