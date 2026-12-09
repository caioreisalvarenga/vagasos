import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../controllers/useAuth";
import { useTheme } from "../../controllers/useTheme";
import { api } from "../../models/api";

const CONFIRM_WORD = "LIMPAR";

export function ConfigsPage() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const qc = useQueryClient();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [clearError, setClearError] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);

  const clearData = useMutation({
    mutationFn: () => api<{ ok: boolean }>("/api/profile/data", { method: "DELETE" }),
    onSuccess: () => {
      setConfirmOpen(false);
      setConfirmText("");
      setCleared(true);
      qc.invalidateQueries();
    },
    onError: (e) => setClearError((e as Error).message)
  });

  const openConfirm = () => {
    setClearError(null);
    setCleared(false);
    setConfirmText("");
    setConfirmOpen(true);
  };

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-3xl mx-auto space-y-6">
      <div>
        <p className="text-indigo-400 text-sm font-medium">Preferências</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">Configurações</h1>
        <p className="text-slate-400 text-sm mt-1">Gerencie sua conta, aparência e dados do VagaOS.</p>
      </div>

      {/* Conta */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-300">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Conta</h2>
            <p className="text-xs text-slate-500">Seus dados de acesso.</p>
          </div>
        </div>
        <div className="divide-y divide-slate-800/70">
          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-slate-400">E-mail</span>
            <span className="truncate text-sm font-medium text-slate-200">{user?.email}</span>
          </div>
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm text-slate-200">Senha</div>
              <div className="text-xs text-slate-500">Altere sua senha sem precisar informar a antiga.</div>
            </div>
            <Link
              to="/change-password"
              className="inline-flex justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500"
            >
              Alterar senha
            </Link>
          </div>
        </div>
      </section>

      {/* Aparência */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10 text-violet-300">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Aparência</h2>
            <p className="text-xs text-slate-500">Escolha como o VagaOS aparece para você.</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-slate-400">Tema</span>
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950/60 p-1">
            {([
              { value: "dark", label: "Escuro" },
              { value: "light", label: "Claro" }
            ] as const).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setTheme(option.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  theme === option.value
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Dados */}
      <section className="overflow-hidden rounded-2xl border border-red-500/25 bg-red-500/[0.04]">
        <div className="flex items-center gap-3 border-b border-red-500/20 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/10 text-red-300">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <line x1="10" y1="11" x2="10" y2="17" />
              <line x1="14" y1="11" x2="14" y2="17" />
            </svg>
          </span>
          <div>
            <h2 className="text-sm font-semibold text-red-200">Dados</h2>
            <p className="text-xs text-red-300/60">Ações irreversíveis sobre suas informações.</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm text-slate-200">Limpar todas as informações</div>
            <div className="text-xs text-slate-500">
              Remove vagas, candidaturas, currículos salvos e skills. Sua conta continua ativa.
            </div>
          </div>
          <button
            type="button"
            onClick={openConfirm}
            className="inline-flex justify-center rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-300 transition hover:bg-red-500/20"
          >
            Limpar dados
          </button>
        </div>
        {cleared && (
          <div className="mx-5 mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            Todas as informações foram removidas.
          </div>
        )}
      </section>

      {/* Sessão */}
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">Sessão</h2>
          <p className="text-xs text-slate-500">Sair da sua conta neste dispositivo.</p>
        </div>
        <button
          type="button"
          onClick={() => logout.mutate()}
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300 transition hover:bg-red-500/20"
        >
          Sair
        </button>
      </section>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => !clearData.isPending && setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10 text-red-300">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </span>
              <div>
                <h3 className="text-base font-semibold text-slate-100">Limpar todas as informações?</h3>
                <p className="text-xs text-slate-400">Esta ação não pode ser desfeita.</p>
              </div>
            </div>

            <p className="mt-4 text-sm text-slate-400">
              Serão removidas todas as vagas, candidaturas, análises, currículos salvos e skills da sua conta.
            </p>

            <label className="mt-4 block space-y-1.5">
              <span className="text-xs text-slate-400">
                Digite <span className="font-semibold text-red-300">{CONFIRM_WORD}</span> para confirmar
              </span>
              <input
                autoFocus
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={CONFIRM_WORD}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-red-500/40"
              />
            </label>

            {clearError && <p className="mt-3 text-sm text-red-400">{clearError}</p>}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={clearData.isPending}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => clearData.mutate()}
                disabled={confirmText.trim().toUpperCase() !== CONFIRM_WORD || clearData.isPending}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {clearData.isPending ? "Limpando..." : "Limpar tudo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
