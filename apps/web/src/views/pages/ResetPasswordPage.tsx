import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordStrength } from "../components/PasswordStrength";

export function ResetPasswordPage() {
  const [sp] = useSearchParams();
  const token = sp.get("token") ?? "";
  const { reset } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const inputCls = "w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50";

  return (
    <AuthLayout title="Redefinir senha" subtitle="Defina sua nova senha">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await reset.mutateAsync({ token, newPassword }); }}>
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-300">Nova senha</label>
          <input className={inputCls} type="password" placeholder="Nova senha" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
          <p className="text-xs text-slate-500 mt-1">Mínimo de 6 caracteres. Senha forte é recomendada.</p>
          <PasswordStrength password={newPassword} />
        </div>
        <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={reset.isPending || !token}>
          {reset.isPending ? "Salvando..." : "Redefinir senha"}
        </button>
      </form>
      {!token && <p className="mt-4 text-amber-400 text-sm">Token ausente. Use o link recebido por e-mail ou redefina com código na tela "Esqueci minha senha".</p>}
      {reset.data && <p className="mt-4 text-emerald-400 text-sm">{reset.data.message} <Link className="underline text-indigo-400" to="/login">Ir para login</Link></p>}
      {reset.error && <p className="mt-4 text-red-400 text-sm">{(reset.error as Error).message}</p>}
      <div className="mt-4 text-sm text-center text-slate-400">
        <Link to="/forgot-password" className="hover:text-indigo-400 transition">Usar código por e-mail</Link>
      </div>
    </AuthLayout>
  );
}
