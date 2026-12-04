import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";

export function ChangePasswordPage() {
  const { changePassword } = useAuth();
  const nav = useNavigate();
  const [newPassword, setNewPassword] = useState("");

  return (
    <div className="min-h-[calc(100vh-73px)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-slate-900/70 border border-slate-800 rounded-2xl shadow-glow backdrop-blur p-6 sm:p-8">
        <h1 className="text-2xl font-semibold text-center">Alterar senha</h1>
        <p className="text-sm text-slate-400 text-center mt-2">
          Você está logado. Defina uma nova senha sem precisar informar a senha antiga.
        </p>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            await changePassword.mutateAsync(newPassword);
            nav("/login");
          }}
        >
          <div>
            <label className="block text-sm font-medium mb-1 text-slate-300">Nova senha</label>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              type="password"
              placeholder="Nova senha"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
            />
            <p className="text-xs text-slate-500 mt-1">Mínimo de 6 caracteres. Uma senha forte é recomendada, mas não obrigatória.</p>
          </div>
          {changePassword.error && <p className="text-red-400 text-sm">{(changePassword.error as Error).message}</p>}
          <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={changePassword.isPending}>
            {changePassword.isPending ? "Salvando..." : "Alterar senha"}
          </button>
        </form>
      </div>
    </div>
  );
}
