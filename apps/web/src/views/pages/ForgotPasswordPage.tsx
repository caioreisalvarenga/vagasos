import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordStrength } from "../components/PasswordStrength";

export function ForgotPasswordPage() {
  const { forgot, resetWithCode } = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [mode, setMode] = useState<"request" | "code">("request");
  const inputCls = "w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50";

  return (
    <AuthLayout title="Recuperar senha" subtitle="Receba um link e um código por e-mail (use o que for mais fácil)">
      {mode === "request" ? (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await forgot.mutateAsync(email); setMode("code"); }}>
          <div>
            <label className="block text-sm font-medium mb-1 text-slate-300">E-mail</label>
            <input className={inputCls} type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={forgot.isPending}>
            {forgot.isPending ? "Enviando..." : "Enviar link e código"}
          </button>
          <button type="button" className="w-full border border-slate-700 text-slate-200 p-2.5 rounded-lg hover:bg-slate-800 transition" onClick={() => setMode("code")}>
            Já tenho um código
          </button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await resetWithCode.mutateAsync({ email, code, newPassword }); }}>
          <div>
            <label className="block text-sm font-medium mb-1 text-slate-300">E-mail</label>
            <input className={inputCls} type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 text-slate-300">Código recebido por e-mail</label>
            <input className={inputCls} inputMode="numeric" pattern="\d{6}" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 text-slate-300">Nova senha</label>
            <input className={inputCls} type="password" placeholder="Nova senha" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
            <p className="text-xs text-slate-500 mt-1">Mínimo de 6 caracteres. Senha forte é recomendada.</p>
            <PasswordStrength password={newPassword} />
          </div>
          <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={resetWithCode.isPending}>
            {resetWithCode.isPending ? "Redefinindo..." : "Redefinir com código"}
          </button>
          <button type="button" className="w-full border border-slate-700 text-slate-200 p-2.5 rounded-lg hover:bg-slate-800 transition" onClick={() => setMode("request")}>
            Reenviar link/código
          </button>
        </form>
      )}

      {forgot.data && <p className="mt-4 text-emerald-400 text-sm">{forgot.data.message}</p>}
      {forgot.error && <p className="mt-4 text-red-400 text-sm">{(forgot.error as Error).message}</p>}
      {resetWithCode.data && <p className="mt-4 text-emerald-400 text-sm">{resetWithCode.data.message} <Link className="underline text-indigo-400" to="/login">Ir para login</Link></p>}
      {resetWithCode.error && <p className="mt-4 text-red-400 text-sm">{(resetWithCode.error as Error).message}</p>}
      <div className="mt-4 text-sm text-center text-slate-400">
        <Link to="/login" className="hover:text-indigo-400 transition">Voltar ao login</Link>
      </div>
    </AuthLayout>
  );
}
