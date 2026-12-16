import { useMemo, useState } from "react";
import { useApplications } from "../../controllers/useApplications";
import { downloadFile } from "../../models/api";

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
  const [view, setView] = useState<"list" | "kanban">("list");
  const [messageFor, setMessageFor] = useState<string | null>(null);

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
        <div className="flex items-center gap-2 self-start">
          {data && (
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 text-sm font-medium text-indigo-200">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
              {counts.total} {counts.total === 1 ? "candidatura" : "candidaturas"}
            </span>
          )}
          <button onClick={() => downloadFile("/api/applications/export.csv", "candidaturas-vagaos.csv")}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">Exportar CSV</button>
          <button onClick={() => setView(view === "list" ? "kanban" : "list")}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">{view === "list" ? "Kanban" : "Lista"}</button>
        </div>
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
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((option) => (
            <button key={option.value} type="button" onClick={() => setStatusFilter(option.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${statusFilter === option.value ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-200" : "border-slate-700 text-slate-400 hover:text-slate-200"}`}>
              {option.label}
            </button>
          ))}
        </div>
        {(query || statusFilter !== "all") && (
          <button
            onClick={() => { setQuery(""); setStatusFilter("all"); }}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors sm:ml-auto"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {data?.metrics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-xs text-slate-500">Total</p><p className="mt-1 text-2xl font-semibold text-slate-100">{data.metrics.total}</p></div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-xs text-slate-500">Aplicadas</p><p className="mt-1 text-2xl font-semibold text-emerald-300">{data.metrics.applied}</p></div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-xs text-slate-500">Em andamento</p><p className="mt-1 text-2xl font-semibold text-indigo-300">{Math.max(0, data.metrics.total - data.metrics.applied)}</p></div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-xs text-slate-500">Taxa</p><p className="mt-1 text-2xl font-semibold text-amber-300">{data.metrics.total ? Math.round((data.metrics.applied / data.metrics.total) * 100) : 0}%</p></div>
        </div>
      )}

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

      {view === "kanban" && (
        <div className="grid gap-3 overflow-x-auto md:grid-cols-4">
          {(["NEW","ANALYZED","APPLIED","INTERVIEW"] as const).map((st) => (
            <div key={st} className="min-w-[220px] rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{st}</div>
              <div className="space-y-2">
                {items.filter((a)=> (st==="NEW" ? (a.status==="NEW"||a.status==="PDF_READY"||a.status==="QUEUED_APPLY") : a.status===st)).map((a)=> (
                  <div key={a.id} className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-sm">
                    <p className="font-medium text-slate-200 line-clamp-2">{a.job.title}</p>
                    <p className="text-xs text-slate-500 mt-1">{a.job.company}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {["NEW","ANALYZED","APPLIED","INTERVIEW","OFFER","REJECTED"].map((ns)=> (
                        <button key={ns} onClick={()=>updateStatus.mutate({id:a.id,status:ns as any})} className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800">{ns}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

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
              {messageFor===app.id && (
                <div className="mt-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500 mb-2">Template (copiar/editar)</p>
                  <textarea readOnly className="w-full rounded-md border border-slate-700 bg-slate-950/60 p-2 text-xs text-slate-200" rows={5}
                    value={`Olá, equipe ${app.job.company}.

Tenho interesse na vaga ${app.job.title} (${app.sourcePortal}). Tenho experiência alinhada aos requisitos da posição e posso contribuir rapidamente em formato remoto.

Fico à disposição para uma conversa.
Obrigado.`} />
                </div>
              )}
              {app.events && app.events.length > 0 && (
                <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
                  <p className="mb-2 text-[11px] uppercase tracking-wide text-slate-500">Timeline</p>
                  <div className="space-y-1.5">
                    {app.events.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>{ev.fromStatus ? `${ev.fromStatus} → ` : ""}{ev.toStatus}{ev.reason ? ` · ${ev.reason}` : ""}</span>
                        <span className="shrink-0 text-slate-500">{new Date(ev.createdAt).toLocaleDateString("pt-BR")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <div className="flex gap-2">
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
                <button onClick={() => setMessageFor(messageFor===app.id?null:app.id)} className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">Mensagem</button>
                </div>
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
