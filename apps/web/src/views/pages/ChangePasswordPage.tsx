import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { PasswordStrength } from "../components/PasswordStrength";

export function ChangePasswordPage() {
  const { changePassword } = useAuth();
  const nav = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <div className="min-h-[calc(100vh-73px)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-glow backdrop-blur sm:p-8">
        <h1 className="text-center text-2xl font-semibold text-slate-100">Alterar senha</h1>
        <p className="mt-2 text-center text-sm text-slate-400">
          Confirme sua senha atual e defina uma nova senha. Após salvar, você será desconectado e precisará entrar novamente.
        </p>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setLocalError(null);
            if (newPassword !== confirmPassword) {
              setLocalError("As senhas não conferem.");
              return;
            }
            try {
              await changePassword.mutateAsync({ currentPassword, newPassword });
              nav("/login");
            } catch {
              // erro já exibido via changePassword.error
            }
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-300">Senha atual</label>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              type="password"
              placeholder="Sua senha atual"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-300">Nova senha</label>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              type="password"
              placeholder="Nova senha"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="new-password"
            />
            <p className="mt-1 text-xs text-slate-500">Mínimo de 6 caracteres. Senha forte é recomendada.</p>
            <PasswordStrength password={newPassword} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-300">Confirmar nova senha</label>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              type="password"
              placeholder="Repita a nova senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="new-password"
            />
          </div>
          {(localError || changePassword.error) && (
            <p className="text-sm text-red-400">{localError ?? (changePassword.error as Error).message}</p>
          )}
          <button
            className="w-full rounded-lg bg-indigo-600 p-2.5 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
            disabled={changePassword.isPending}
          >
            {changePassword.isPending ? "Salvando..." : "Alterar senha"}
          </button>
          <p className="text-center text-sm text-slate-400">
            <Link to="/" className="text-indigo-400 hover:underline">
              Voltar para o início
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
