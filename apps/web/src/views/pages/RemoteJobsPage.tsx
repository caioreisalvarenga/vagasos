import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRemoteJobs } from "../../controllers/useRemoteJobs";
import { useAtsPdf } from "../../controllers/useAtsPdf";
import { useProfile } from "../../controllers/useProfile";
import { api } from "../../models/api";
import { useToast } from "../components/Toasts";
import type { Job, RemoteJobFilter } from "../../models/types";

const PAGE_SIZE_OPTIONS = [10];

const STORAGE_KEY = "vagaos.jobs.filters.v1";
const defaultFilter: RemoteJobFilter = {
  workMode: "REMOTE",
  includeUndisclosedSalary: true,
  sort: "recent",
  refresh: true,
  page: 1,
  pageSize: 10
};
const loadInitialFilter = (): RemoteJobFilter => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultFilter;
    const parsed = JSON.parse(raw);
    return { ...defaultFilter, ...parsed, workMode: "REMOTE", refresh: true, page: 1 };
  } catch { return defaultFilter; }
};

const SOURCE_LABELS: Record<string, string> = {
  indeed: "Indeed",
  linkedin: "LinkedIn",
  glassdoor: "Glassdoor",
  google: "Google Jobs",
  gupy: "Gupy"
};

function sourceLabel(source: string) {
  return SOURCE_LABELS[source?.toLowerCase?.()] ?? source ?? "Vaga";
}

function formatSalary(job: Job) {
  if (!job.salaryDisclosed || (job.salaryMin == null && job.salaryMax == null)) {
    return "Salário não informado";
  }
  const currency = job.salaryCurrency ?? "BRL";
  const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  const per =
    job.salaryPeriodicity === "HOURLY" ? "/h" : job.salaryPeriodicity === "YEARLY" ? "/ano" : "/mês";
  if (job.salaryMin != null && job.salaryMax != null) {
    return `${currency} ${fmt(job.salaryMin)} – ${fmt(job.salaryMax)}${per}`;
  }
  const single = (job.salaryMin ?? job.salaryMax) as number;
  return `${currency} ${fmt(single)}${per}`;
}

function timeAgo(iso?: string | null) {
  if (!iso) return "Data não informada";
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "Recém-publicada";
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return "há poucos minutos";
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "há 1 dia";
  if (days < 30) return `há ${days} dias`;
  const months = Math.floor(days / 30);
  return months <= 1 ? "há 1 mês" : `há ${months} meses`;
}

function stripHtml(text: string) {
  if (!text) return "";
  return text
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*\/\s*p\s*>/gi, "\n\n")
    .replace(/<\s*li\s*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function atsTone(score: number) {
  if (score >= 70) return "border-emerald-500/30 bg-emerald-500/15 text-emerald-300";
  if (score >= 40) return "border-amber-500/30 bg-amber-500/15 text-amber-300";
  return "border-red-500/30 bg-red-500/15 text-red-300";
}

function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const wanted = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...wanted].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const page of sorted) {
    if (prev && page - prev > 1) out.push("…");
    out.push(page);
    prev = page;
  }
  return out;
}

export function RemoteJobsPage() {
  const [filter, setFilter] = useState<RemoteJobFilter>(loadInitialFilter);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...filter, page: 1, refresh: false })); } catch {} }, [filter]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [profiles, setProfiles] = useState<Array<{name:string; filter: RemoteJobFilter}>>(() => { try { return JSON.parse(localStorage.getItem("vagaos.searchProfiles")||"[]"); } catch { return []; } });
  const [newProfile, setNewProfile] = useState("");
  const saveProfiles = (next:Array<{name:string; filter: RemoteJobFilter}>) => { setProfiles(next); localStorage.setItem("vagaos.searchProfiles", JSON.stringify(next)); };
  const [alerts, setAlerts] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("vagaos.alerts")||"[]"); } catch { return []; } });
  const addAlert = () => { const label = `${filter.query || "remoto"}${filter.source ? " · "+filter.source : ""}`; const next = Array.from(new Set([label, ...alerts])).slice(0,10); setAlerts(next); localStorage.setItem("vagaos.alerts", JSON.stringify(next)); toast.push("success","Alerta de vaga salvo."); };
  const listTopRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const { data, isLoading, error } = useRemoteJobs(filter);
  const ats = useAtsPdf();
  const profile = useProfile();
  const qc = useQueryClient();
  const toast = useToast();
  const prefMutation = useMutation({
    mutationFn: (input: { id: string; favorite?: boolean; hidden?: boolean }) =>
      api(`/api/jobs/${input.id}/preference`, { method: "PATCH", body: JSON.stringify({ favorite: input.favorite, hidden: input.hidden }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["remote-jobs"] }); toast.push("success", "Preferência atualizada."); },
    onError: (e: Error) => toast.push("error", e.message)
  });
  const quickApply = useMutation({
    mutationFn: (jobId: string) => api("/api/applications", { method: "POST", body: JSON.stringify({ jobId, status: "APPLIED" }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["remote-jobs"] }); qc.invalidateQueries({ queryKey: ["applications"] }); toast.push("success", "Candidatura marcada como aplicada."); },
    onError: (e: Error) => toast.push("error", e.message)
  });
  const hasCv = Boolean(
    profile.data?.profile.baseResume?.trim() || profile.data?.profile.baseResumeEn?.trim()
  );

  const getJobAtsScore = (job: Job) =>
    typeof job.analysisScore === "number" ? job.analysisScore : typeof job.atsScore === "number" ? job.atsScore : null;

  const getJobAtsLang = (job: Job) => (typeof job.analysisScore === "number" ? null : job.atsCvLang ?? null);

  const inputCls =
    "h-9 w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40";
  const selectCls = `${inputCls} cursor-pointer`;
  const labelCls = "text-[11px] font-medium uppercase tracking-wide text-slate-500";

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageSize = filter.pageSize ?? defaultFilter.pageSize!;
  const currentPage = data?.page ?? filter.page ?? 1;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const selected = items.find((job) => job.id === selectedId) ?? items[0] ?? null;

  useEffect(() => {
    if (items.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !items.some((job) => job.id === selectedId)) {
      const firstWithDescription =
        items.find((job) => stripHtml(job.description).length > 0) ?? items[0];
      setSelectedId(firstWithDescription.id);
    }
  }, [items, selectedId]);

  const updateFilter = (patch: Partial<RemoteJobFilter>) => {
    setFilter((f) => ({ ...f, page: 1, refresh: true, ...patch }));
    setMobileDetail(false);
  };

  const parseSalary = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const goToPage = (page: number) => {
    const next = Math.min(Math.max(1, page), totalPages);
    if (next === currentPage || isLoading) return;
    setFilter((f) => ({ ...f, page: next, refresh: false }));
    setMobileDetail(false);
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const selectJob = (job: Job) => {
    setSelectedId(job.id);
    setMobileDetail(true);
  };

  useEffect(() => {
    if (!showAlertsModal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowAlertsModal(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showAlertsModal]);

  useEffect(() => {
    if (!mobileDetail || window.innerWidth >= 1024) return;
    const el = detailRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top, behavior: "smooth" });
  }, [mobileDetail, selectedId]);

  const backToList = () => {
    setMobileDetail(false);
    requestAnimationFrame(() => {
      const el = listTopRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top, behavior: "smooth" });
    });
  };

  const renderPagination = () => {
    if (totalPages <= 1) return null;
    return (
      <div className="mt-2 border-t border-slate-800/80 pt-4">
        <nav className="flex items-center justify-between gap-3" aria-label="Paginação de vagas">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1 || isLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-200 transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
            Anterior
          </button>
          <span className="text-xs tabular-nums text-slate-500 sm:text-sm">
            {isLoading ? "Carregando..." : `Página ${currentPage} de ${totalPages}`}
          </span>
          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= totalPages || isLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-200 transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Próxima
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </nav>
      </div>
    );
  };

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      <div className="rounded-2xl border border-indigo-500/20 bg-gradient-to-r from-indigo-500/10 via-slate-900/60 to-emerald-500/10 p-5 sm:p-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300">Busca inteligente</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
            Encontre sua próxima vaga remota
          </h1>
          <p className="text-slate-400 text-sm mt-2 max-w-2xl">
            Salve seu currículo em <span className="text-indigo-300 font-medium">Currículos</span> para comparar vagas, gerar ATS e candidatar-se com mais rapidez.
          </p>
        </div>
        {data && (
          <div className="shrink-0 rounded-xl border border-slate-700 bg-slate-950/50 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">Resultados</p>
            <p className="text-lg font-semibold text-slate-100">{total.toLocaleString("pt-BR")} <span className="text-sm font-normal text-slate-400">{total === 1 ? "vaga" : "vagas"}</span></p>
          </div>
        )}
      </div>

      <section className="rounded-2xl border border-slate-700/80 bg-slate-900/80 backdrop-blur p-4 sm:p-5 space-y-4 shadow-lg shadow-black/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-200">Filtros</h2>
          <div className="flex items-center gap-3">
            <label
              className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                filter.includeUndisclosedSalary
                  ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                  : "border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={filter.includeUndisclosedSalary}
                onChange={(e) => updateFilter({ includeUndisclosedSalary: e.target.checked })}
              />
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  filter.includeUndisclosedSalary ? "bg-indigo-400" : "bg-slate-600"
                }`}
              />
              Sem salário informado
            </label>
            <button
              onClick={() => setFilter((f) => ({ ...f, refresh: true, page: 1 }))}
              className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200 transition-colors hover:bg-indigo-500/20"
            >
              ↻ Atualizar vagas
            </button>
            <button
              onClick={() => setShowAlertsModal(true)}
              className="text-xs font-medium text-slate-400 transition-colors hover:text-indigo-400"
            >
              Alertas de vaga
            </button>
            <button
              onClick={() => {
                setFilter(defaultFilter);
                setMobileDetail(false);
              }}
              className="text-xs font-medium text-slate-400 transition-colors hover:text-indigo-400"
            >
              Limpar filtros
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => updateFilter({ favoritesOnly: !filter.favoritesOnly })}
            className={`rounded-full border px-3 py-1 text-xs ${filter.favoritesOnly ? "border-amber-500/40 bg-amber-500/10 text-amber-300" : "border-slate-700 text-slate-400 hover:text-slate-200"}`}>
            ★ Favoritas
          </button>
          <button type="button" onClick={() => updateFilter({ showHidden: !filter.showHidden })}
            className={`rounded-full border px-3 py-1 text-xs ${filter.showHidden ? "border-slate-500 bg-slate-700/40 text-slate-200" : "border-slate-700 text-slate-400 hover:text-slate-200"}`}>
            {filter.showHidden ? "Mostrando ocultas" : "Mostrar ocultas"}
          </button>
          {filter.query && <button type="button" onClick={() => updateFilter({ query: undefined })} className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700">Busca: {filter.query} ×</button>}
          {filter.source && <button type="button" onClick={() => updateFilter({ source: undefined })} className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700">Fonte: {sourceLabel(filter.source)} ×</button>}
          {filter.minSalary && <button type="button" onClick={() => updateFilter({ minSalary: undefined })} className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700">Min: {filter.minSalary} ×</button>}
          {filter.maxSalary && <button type="button" onClick={() => updateFilter({ maxSalary: undefined })} className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700">Max: {filter.maxSalary} ×</button>}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <label className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <span className={labelCls}>Busca</span>
            <input
              className={inputCls}
              placeholder="Cargo, empresa ou tecnologia..."
              value={filter.query ?? ""}
              onChange={(e) => updateFilter({ query: e.target.value || undefined })}
            />
          </label>

          <label className="space-y-1.5 lg:col-span-3">
            <span className={labelCls}>Plataforma</span>
            <select
              className={selectCls}
              value={filter.source ?? ""}
              onChange={(e) => updateFilter({ source: e.target.value || undefined })}
            >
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
            <select
              className={selectCls}
              value={filter.sort}
              onChange={(e) => updateFilter({ sort: e.target.value as RemoteJobFilter["sort"] })}
            >
              <option value="recent">Prioridade + Recentes</option>
              <option value="atsCompatibility">Compatibilidade ATS</option>
            </select>
          </label>

          <label className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <span className={labelCls}>Data da vaga</span>
            <select
              className={selectCls}
              value={filter.postedWithinHours?.toString() ?? ""}
              onChange={(e) =>
                updateFilter({ postedWithinHours: e.target.value ? Number(e.target.value) : undefined })
              }
            >
              <option value="">Todas as datas</option>
              <option value="24">Últimas 24h</option>
              <option value="72">Últimas 72h</option>
              <option value="168">Últimos 7 dias</option>
              <option value="720">Últimos 30 dias</option>
            </select>
          </label>

          <div className="sm:col-span-2 lg:col-span-12">
            <button type="button" onClick={() => setShowAdvancedFilters((v) => !v)} className="text-xs font-medium text-slate-400 hover:text-indigo-300">
              {showAdvancedFilters ? "Ocultar filtros avançados" : "Mais filtros (salário/moeda)"}
            </button>
          </div>

          {showAdvancedFilters && <>
          <label className="space-y-1.5 lg:col-span-4">
            <span className={labelCls}>Salário mínimo</span>
            <input
              className={inputCls}
              type="number"
              min={0}
              placeholder="Ex: 5000"
              value={filter.minSalary ?? ""}
              onChange={(e) => updateFilter({ minSalary: parseSalary(e.target.value) })}
            />
          </label>

          <label className="space-y-1.5 lg:col-span-4">
            <span className={labelCls}>Salário máximo</span>
            <input
              className={inputCls}
              type="number"
              min={0}
              placeholder="Ex: 20000"
              value={filter.maxSalary ?? ""}
              onChange={(e) => updateFilter({ maxSalary: parseSalary(e.target.value) })}
            />
          </label>

          <label className="space-y-1.5 lg:col-span-2">
            <span className={labelCls}>Moeda</span>
            <select
              className={selectCls}
              value={filter.currency ?? ""}
              onChange={(e) =>
                updateFilter({ currency: (e.target.value || undefined) as RemoteJobFilter["currency"] })
              }
            >
              <option value="">Todas</option>
              <option value="BRL">BRL</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>

          <label className="space-y-1.5 lg:col-span-2">
            <span className={labelCls}>Periodicidade</span>
            <select
              className={selectCls}
              value={filter.periodicity ?? ""}
              onChange={(e) =>
                updateFilter({
                  periodicity: (e.target.value || undefined) as RemoteJobFilter["periodicity"]
                })
              }
            >
              <option value="">Todas</option>
              <option value="MONTHLY">Mensal</option>
              <option value="HOURLY">Hora</option>
              <option value="YEARLY">Anual</option>
            </select>
          </label>
          </>}
        </div>
      </section>

      {showAlertsModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setShowAlertsModal(false)} />
          <div className="relative w-full max-w-2xl rounded-2xl border border-indigo-500/20 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-100">Alerta de vaga</h2>
                <p className="text-sm text-slate-400">Salve perfis e alertas para seus filtros.</p>
              </div>
              <button onClick={() => setShowAlertsModal(false)} aria-label="Fechar" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800">✕</button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 text-sm">
              <div className={`rounded-lg border p-3 ${hasCv ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-slate-700 bg-slate-950/60 text-slate-300"}`}>1. Cadastrar CV {hasCv ? "✓" : ""}</div>
              <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3 text-slate-300">2. Definir filtro/perfil</div>
              <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3 text-slate-300">3. Buscar e candidatar-se</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/cv" onClick={() => setShowAlertsModal(false)} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500">Cadastrar CV</Link>
              <button onClick={addAlert} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">Salvar alerta deste filtro</button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input value={newProfile} onChange={(e)=>setNewProfile(e.target.value)} placeholder="Nome do perfil (ex: React remoto)" className="h-9 rounded-lg border border-slate-700 bg-slate-950/60 px-3 text-sm text-slate-100" />
              <button onClick={() => { if(!newProfile.trim()) return; const next=[{name:newProfile.trim(), filter}, ...profiles.filter(p=>p.name!==newProfile.trim())].slice(0,8); saveProfiles(next); setNewProfile(""); toast.push("success","Perfil salvo."); }} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">Salvar perfil</button>
              {profiles.map((p) => (
                <button key={p.name} onClick={() => { setFilter({ ...p.filter, page: 1, refresh: true }); setShowAlertsModal(false); }} className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800">{p.name}</button>
              ))}
              {profiles.length>0 && <button onClick={()=>saveProfiles([])} className="text-xs text-slate-500 hover:text-slate-300">Limpar perfis</button>}
            </div>
            {alerts.length>0 && <p className="text-xs text-slate-500">Alertas de vaga salvos: {alerts.join(" | ")}</p>}
          </div>
        </div>
      )}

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

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {(error as Error).message}
        </div>
      )}
      {ats.error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          ATS/PDF: {(ats.error as Error).message}
        </div>
      )}
      {ats.data && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          Análise concluída. Score: {ats.data.analysis.score}. PDF pronto nas candidaturas.
        </div>
      )}

      <div ref={listTopRef} className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Lista de vagas */}
        <div className={`space-y-3 lg:col-span-5 ${mobileDetail ? "hidden lg:block" : ""}`}>
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-slate-200">
              {isLoading && !data ? "Buscando vagas..." : `${total.toLocaleString("pt-BR")} resultados`}
            </h2>
            {data && (
              <span className="text-xs text-slate-500">
                Página {currentPage} de {totalPages}
              </span>
            )}
          </div>

          {isLoading && !data && (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-xl border border-slate-800 bg-slate-900/40 p-4"
                >
                  <div className="h-4 w-2/3 rounded bg-slate-800" />
                  <div className="mt-2 h-3 w-1/3 rounded bg-slate-800/70" />
                  <div className="mt-4 h-3 w-full rounded bg-slate-800/50" />
                  <div className="mt-2 h-3 w-4/5 rounded bg-slate-800/50" />
                </div>
              ))}
            </div>
          )}

          {!isLoading && items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
              <p className="font-medium text-slate-200">Nenhuma vaga encontrada</p>
              <p className="mt-1 text-sm text-slate-500">Tente ampliar os filtros, limpar busca ou atualizar as vagas.</p>
              <div className="mt-4 flex justify-center gap-2">
                <button onClick={() => setFilter(defaultFilter)} className="btn-secondary">Limpar filtros</button>
                <button onClick={() => setFilter((f) => ({ ...f, refresh: true, page: 1 }))} className="btn-primary">Atualizar vagas</button>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {items.map((job) => {
              const active = selected?.id === job.id;
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => selectJob(job)}
                  className={`group w-full cursor-pointer rounded-xl border p-4 text-left transition-all ${
                    active
                      ? "border-indigo-500/60 bg-indigo-500/10 shadow-[0_0_0_1px_rgb(99_102_241_/_0.2),0_10px_30px_-20px_rgba(99,102,241,0.6)]"
                      : "border-slate-800 bg-slate-900/50 hover:-translate-y-0.5 hover:border-indigo-500/30 hover:bg-slate-900/80 hover:shadow-lg hover:shadow-black/20"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="line-clamp-2 font-semibold leading-snug text-slate-100">
                        {job.title}
                      </h3>
                      <p className="mt-1 truncate text-sm text-slate-400">{job.company}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-800 px-2 py-1 text-[10px] uppercase tracking-wide text-slate-300">
                      {sourceLabel(job.source)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {job.isFavorite && <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">★ Favorita</span>}
                    {job.isHidden && <span className="rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">Oculta</span>}
                    <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                      Remoto
                    </span>
                    <span className="rounded-full border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-300">
                      {formatSalary(job)}
                    </span>
                    {(() => {
                      const score = getJobAtsScore(job);
                      return typeof score === "number" ? (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${atsTone(score)}`}
                        >
                          ATS {score}/100
                        </span>
                      ) : null;
                    })()}
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {stripHtml(job.description).slice(0, 180)}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{timeAgo(job.postedAt)}</span>
                    <span className={active ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300"}>
                      Ver detalhes →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {renderPagination()}
        </div>

        {/* Detalhe da vaga */}
        <div ref={detailRef} className={`lg:col-span-7 ${mobileDetail ? "" : "hidden lg:block"}`}>
          {selected ? (
            <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)]">
              <div className="border-b border-slate-800 p-5 sm:p-6">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={backToList}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800 lg:hidden"
                  >
                    ← Voltar
                  </button>
                  <span className="rounded-md bg-slate-800 px-2 py-1 text-[10px] uppercase tracking-wide text-slate-300">
                    {sourceLabel(selected.source)}
                  </span>
                </div>

                <h2 className="text-xl font-bold leading-snug text-slate-100 sm:text-2xl">
                  {selected.title}
                </h2>
                <p className="mt-1 text-sm text-slate-400">{selected.company}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">
                    🌎 Remoto
                  </span>
                  <span className="rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-300">
                    {formatSalary(selected)}
                  </span>
                  <span className="rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-300">
                    {timeAgo(selected.postedAt)}
                  </span>
                  {(() => {
                    const score = getJobAtsScore(selected);
                    const lang = getJobAtsLang(selected);
                    return typeof score === "number" ? (
                      <span
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${atsTone(score)}`}
                      >
                        {lang ? `Aderência currículo ${lang === "en" ? "EN" : "PT"}: ` : "Análise ATS: "}
                        {score}/100
                      </span>
                    ) : null;
                  })()}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href={selected.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
                  >
                    Abrir vaga original
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <path d="M15 3h6v6" />
                      <path d="M10 14 21 3" />
                    </svg>
                  </a>
                  <button type="button" onClick={() => prefMutation.mutate({ id: selected.id, favorite: !selected.isFavorite })}
                    className={`rounded-lg border px-3 py-2 text-sm ${selected.isFavorite ? "border-amber-500/40 bg-amber-500/10 text-amber-300" : "border-slate-700 text-slate-300 hover:bg-slate-800"}`}>
                    {selected.isFavorite ? "★ Favorita" : "☆ Favoritar"}
                  </button>
                  <button type="button" onClick={() => prefMutation.mutate({ id: selected.id, hidden: !selected.isHidden })}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
                    {selected.isHidden ? "Desocultar" : "Ocultar"}
                  </button>
                  <button type="button" onClick={() => quickApply.mutate(selected.id)} disabled={quickApply.isPending}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50">
                    {quickApply.isPending ? "Salvando..." : "Marcar candidatado"}
                  </button>
                  <button type="button" onClick={async () => { await navigator.clipboard.writeText(selected.sourceUrl); toast.push("success", "Link da vaga copiado."); }}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
                    Copiar link
                  </button>

                  {hasCv ? (
                    <button
                      type="button"
                      onClick={() => ats.mutate(selected.id)}
                      disabled={ats.isPending}
                      className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-lg shadow-indigo-900/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {ats.isPending ? "Analisando..." : "Analisar ATS + PDF"}
                    </button>
                  ) : (
                    <Link
                      to="/cv"
                      className="inline-flex items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-500/20"
                    >
                      Cadastre um currículo para se candidatar
                    </Link>
                  )}
                </div>
              </div>

              <div className="overflow-y-auto p-5 sm:p-6">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Descrição da vaga
                </h3>
                <div className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
                  {stripHtml(selected.description) || "Descrição não disponível para esta vaga."}
                </div>
              </div>
            </article>
          ) : (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/20 p-10 text-center">
              <p className="font-medium text-slate-200">Selecione uma vaga</p>
              <p className="mt-1 text-sm text-slate-500">Escolha uma vaga na lista para ver detalhes, salvar alerta e analisar ATS.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
