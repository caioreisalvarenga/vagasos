import { useState } from "react";
import { Link } from "react-router-dom";
import { useRemoteJobs } from "../../controllers/useRemoteJobs";
import { useAtsPdf } from "../../controllers/useAtsPdf";
import { useProfile } from "../../controllers/useProfile";
import type { RemoteJobFilter } from "../../models/types";

const initialFilter: RemoteJobFilter = {
  workMode: "REMOTE",
  includeUndisclosedSalary: true,
  sort: "recent"
};

export function RemoteJobsPage() {
  const [filter, setFilter] = useState<RemoteJobFilter>(initialFilter);
  const { data, isLoading, error } = useRemoteJobs(filter);
  const ats = useAtsPdf();
  const profile = useProfile();
  const hasCv = Boolean(
    profile.data?.profile.baseResume?.trim() || profile.data?.profile.baseResumeEn?.trim()
  );

  const inputCls = "h-9 w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40";
  const selectCls = `${inputCls} cursor-pointer`;
  const labelCls = "text-[11px] font-medium uppercase tracking-wide text-slate-500";

  const set = (patch: Partial<RemoteJobFilter>) => setFilter((f) => ({ ...f, ...patch }));

  const parseSalary = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">Encontre sua próxima vaga</h1>
          <p className="text-slate-400 text-sm mt-1">Salve seu currículo no menu <span className="text-indigo-300 font-medium">Currículos</span> pra poder se candidatar às vagas. Sem currículo cadastrado, não é possível se candidatar a nenhuma vaga.</p>
        </div>
        {data && <span className="text-xs text-slate-400">{data.total} vagas</span>}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 backdrop-blur p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-200">Filtros</h2>
          <div className="flex items-center gap-3">
            <label
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer select-none transition-colors ${
                filter.includeUndisclosedSalary
                  ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                  : "border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={filter.includeUndisclosedSalary}
                onChange={(e) => set({ includeUndisclosedSalary: e.target.checked })}
              />
              <span className={`h-1.5 w-1.5 rounded-full ${filter.includeUndisclosedSalary ? "bg-indigo-400" : "bg-slate-600"}`} />
              Sem salário informado
            </label>
            <button
              onClick={() => setFilter(initialFilter)}
              className="text-xs font-medium text-slate-400 hover:text-indigo-400 transition-colors"
            >
              Limpar filtros
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <label className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <span className={labelCls}>Busca</span>
            <input className={inputCls} placeholder="Cargo, empresa ou tecnologia..." value={filter.query ?? ""} onChange={(e) => set({ query: e.target.value || undefined })} />
          </label>

          <label className="space-y-1.5 lg:col-span-3">
            <span className={labelCls}>Plataforma</span>
            <select className={selectCls} value={filter.source ?? ""} onChange={(e) => set({ source: e.target.value || undefined })}>
              <option value="">Todas as plataformas</option>
              <option value="indeed">Indeed</option>
              <option value="linkedin">LinkedIn</option>
              <option value="glassdoor">Glassdoor</option>
              <option value="google">Google Jobs</option>
              <option value="gupy">Gupy</option>
            </select>
          </label>

          <label className="space-y-1.5 lg:col-span-2">
            <span className={labelCls}>Ordenação</span>
            <select className={selectCls} value={filter.sort} onChange={(e) => set({ sort: e.target.value as any })}>
              <option value="recent">Prioridade + Recentes</option>
              <option value="atsCompatibility">Compatibilidade ATS</option>
            </select>
          </label>

          <label className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <span className={labelCls}>Data da vaga</span>
            <select className={selectCls} value={filter.postedWithinHours?.toString() ?? ""} onChange={(e) => set({ postedWithinHours: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">Todas as datas</option>
              <option value="24">Últimas 24h</option>
              <option value="72">Últimas 72h</option>
              <option value="168">Últimos 7 dias</option>
              <option value="720">Últimos 30 dias</option>
            </select>
          </label>

          <label className="space-y-1.5 lg:col-span-4">
            <span className={labelCls}>Salário mínimo</span>
            <input className={inputCls} type="number" min={0} placeholder="Ex: 5000" value={filter.minSalary ?? ""} onChange={(e) => set({ minSalary: parseSalary(e.target.value) })} />
          </label>

          <label className="space-y-1.5 lg:col-span-4">
            <span className={labelCls}>Salário máximo</span>
            <input className={inputCls} type="number" min={0} placeholder="Ex: 20000" value={filter.maxSalary ?? ""} onChange={(e) => set({ maxSalary: parseSalary(e.target.value) })} />
          </label>

          <label className="space-y-1.5 lg:col-span-2">
            <span className={labelCls}>Moeda</span>
            <select className={selectCls} value={filter.currency ?? ""} onChange={(e) => set({ currency: (e.target.value || undefined) as any })}>
              <option value="">Todas</option>
              <option value="BRL">BRL</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>

          <label className="space-y-1.5 lg:col-span-2">
            <span className={labelCls}>Periodicidade</span>
            <select className={selectCls} value={filter.periodicity ?? ""} onChange={(e) => set({ periodicity: (e.target.value || undefined) as any })}>
              <option value="">Todas</option>
              <option value="MONTHLY">Mensal</option>
              <option value="HOURLY">Hora</option>
              <option value="YEARLY">Anual</option>
            </select>
          </label>
        </div>
      </section>

      {profile.isSuccess && !hasCv && (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2">
            <span aria-hidden>⚠️</span>
            Cadastre seu currículo para poder se candidatar às vagas.
          </span>
          <Link
            to="/cv"
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-400"
          >
            Cadastrar currículo
          </Link>
        </div>
      )}

      {isLoading && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-slate-400">Buscando vagas remotas...</div>
      )}
      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300 text-sm">{(error as Error).message}</div>}
      {ats.error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300 text-sm">ATS/PDF: {(ats.error as Error).message}</div>}
      {ats.data && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300 text-sm">Análise concluída. Score: {ats.data.analysis.score}. PDF pronto nas candidaturas.</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data?.items.map((job) => {
          const salary = job.salaryDisclosed
            ? `${job.salaryCurrency ?? ""} ${job.salaryMin ?? "?"}-${job.salaryMax ?? "?"} ${job.salaryPeriodicity ?? ""}`.trim()
            : "Salário não informado";
          return (
            <article
              key={job.id}
              onClick={() => window.open(job.sourceUrl, "_blank", "noopener,noreferrer")}
              className="group relative cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/55 hover:bg-slate-900/80 hover:border-indigo-500/40 hover:shadow-glow transition p-5 flex flex-col min-h-[220px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold text-slate-100 group-hover:text-slate-100 leading-snug line-clamp-2">{job.title}</h2>
                  <p className="text-sm text-slate-400 mt-1 truncate">{job.company}</p>
                </div>
                <div className="shrink-0 flex flex-col items-end gap-2">
                  <span className="rounded-md bg-slate-800 px-2 py-1 text-[11px] text-slate-300 uppercase">{job.source}</span>
                  {typeof job.atsScore === "number" ? (
                    <span className={`rounded-md px-2 py-1 text-[11px] font-semibold border ${
                      job.atsScore >= 70 ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" :
                      job.atsScore >= 40 ? "bg-amber-500/15 text-amber-300 border-amber-500/30" :
                      "bg-red-500/15 text-red-300 border-red-500/30"
                    }`}>
                      ATS {job.atsScore}/100
                    </span>
                  ) : (
                    <span className="rounded-md px-2 py-1 text-[11px] text-slate-400 border border-slate-700 bg-slate-800/60">ATS --</span>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-300">Remoto</span>
                <span className="rounded-full bg-slate-800/80 border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300">{salary}</span>
                {typeof job.atsScore === "number" && (
                  <span className="rounded-full bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 text-[11px] text-indigo-300">
                    Aderência currículo {job.atsCvLang === "en" ? "EN" : "PT"}: {job.atsScore}/100
                  </span>
                )}
              </div>

              <p className="mt-3 text-sm text-slate-400 line-clamp-3 whitespace-pre-line">{job.description?.slice(0, 220)}</p>

              <div className="mt-auto pt-4 flex items-end justify-between gap-3">
                <span className="text-xs text-slate-500">
                  {job.postedAt ? `Publicada em ${new Date(job.postedAt).toLocaleDateString("pt-BR")}` : "Data não informada"}
                </span>
                {hasCv ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      ats.mutate(job.id);
                    }}
                    disabled={ats.isPending}
                    className="shrink-0 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium px-3 py-2 transition shadow-lg shadow-indigo-900/20"
                  >
                    {ats.isPending ? "Analisando..." : "Analisar ATS + PDF"}
                  </button>
                ) : (
                  <Link
                    to="/cv"
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20"
                  >
                    Cadastre um currículo para se candidatar
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {!isLoading && data?.items.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <p className="text-slate-300 font-medium">Nenhuma vaga encontrada</p>
          <p className="text-slate-500 text-sm mt-1">Tente ampliar os filtros ou remover restrições de data/salário.</p>
        </div>
      )}
    </div>
  );
}
