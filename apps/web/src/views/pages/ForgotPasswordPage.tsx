import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { AuthLayout } from "../components/AuthLayout";

export function ForgotPasswordPage() {
  const { forgot } = useAuth();
  const [email, setEmail] = useState("");
  const inputCls = "w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50";

  return (
    <AuthLayout title="Recuperar senha" subtitle="Informe seu e-mail para receber o link de redefinição">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await forgot.mutateAsync(email); }}>
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-300">E-mail</label>
          <input className={inputCls} type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={forgot.isPending}>
          {forgot.isPending ? "Enviando..." : "Enviar link"}
        </button>
      </form>
      {forgot.data && <p className="mt-4 text-emerald-400 text-sm">{forgot.data.message}</p>}
      {forgot.error && <p className="mt-4 text-red-400 text-sm">{(forgot.error as Error).message}</p>}
      <div className="mt-4 text-sm text-center text-slate-400">
        <Link to="/login" className="hover:text-indigo-400 transition">Voltar ao login</Link>
      </div>
    </AuthLayout>
  );
}
