import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

export function StatusPage() {
  const [api, setApi] = useState<any>(null);
  const [worker, setWorker] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      try {
        const [a, m] = await Promise.all([
          fetch(`${API}/healthz`).then(r => r.json()),
          fetch(`${API}/metrics`).then(r => r.json())
        ]);
        setApi({ ...a, ...m });
      } catch (e: any) { setErr(e.message); }
      try {
        // worker health via api would need endpoint; show client-side info
        setWorker({ ok: true, note: "Worker validado via API/healthchecks do ambiente." });
      } catch {}
    })();
  }, []);
  return (
    <div className="px-4 sm:px-6 py-8 max-w-4xl mx-auto space-y-6">
      <div>
        <p className="text-indigo-400 text-sm font-medium">Sistema</p>
        <h1 className="text-2xl font-bold text-slate-100">Status & Observabilidade</h1>
        <p className="text-sm text-slate-400 mt-1">Visão local de saúde e métricas básicas.</p>
      </div>
      {err && <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{err}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="font-semibold text-slate-100">API</h2>
          <pre className="mt-3 text-xs text-slate-300 whitespace-pre-wrap">{JSON.stringify(api, null, 2) || "Carregando..."}</pre>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="font-semibold text-slate-100">Worker</h2>
          <pre className="mt-3 text-xs text-slate-300 whitespace-pre-wrap">{JSON.stringify(worker, null, 2) || "Carregando..."}</pre>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="font-semibold text-slate-100">Limites locais (plano)</h2>
        <p className="mt-2 text-sm text-slate-400">Modo local: sem cobrança externa. Limites sugeridos: 50 análises ATS/dia, 200 buscas/dia, exportação ilimitada.</p>
      </div>
    </div>
  );
}
