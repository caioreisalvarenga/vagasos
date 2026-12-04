import { Link } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { useTheme } from "../../controllers/useTheme";

export function ConfigsPage() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-3xl mx-auto space-y-6">
      <div>
        <p className="text-indigo-400 text-sm font-medium">Preferências</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Configs</h1>
        <p className="text-slate-400 text-sm mt-1">Gerencie sua conta e preferências do VagaOS.</p>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-200">Conta</h2>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
          <span className="text-slate-400">E-mail</span>
          <span className="text-slate-200">{user?.email}</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-sm text-slate-200">Senha</div>
            <div className="text-xs text-slate-500">Altere sua senha sem precisar informar a antiga.</div>
          </div>
          <Link to="/change-password" className="inline-flex justify-center rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-4 py-2 transition">
            Alterar senha
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-200">Aparência</h2>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm text-slate-200">Tema</div>
            <div className="text-xs text-slate-500">Dark-first, com opção de tema claro.</div>
          </div>
          <button onClick={toggle} className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-sm text-slate-200 transition">
            {theme === "dark" ? "Mudar para claro" : "Mudar para escuro"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-200">Sessão</h2>
            <p className="text-xs text-slate-500">Sair da sua conta neste dispositivo.</p>
          </div>
          <button onClick={() => logout.mutate()} className="rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-sm px-4 py-2 transition">
            Sair
          </button>
        </div>
      </section>
    </div>
  );
}
