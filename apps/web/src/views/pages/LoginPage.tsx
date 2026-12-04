import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { AuthLayout } from "../components/AuthLayout";

export function LoginPage() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const inputCls = "w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50";

  return (
    <AuthLayout title="Entrar no VagaOS" subtitle="Acesse sua conta para gerenciar vagas remotas">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await login.mutateAsync({ email, password }); nav("/"); }}>
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-300">E-mail</label>
          <input className={inputCls} type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-300">Senha</label>
          <input className={inputCls} type="password" placeholder="Sua senha" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {login.error && <p className="text-red-400 text-sm">{(login.error as Error).message}</p>}
        <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={login.isPending}>
          {login.isPending ? "Entrando..." : "Entrar"}
        </button>
      </form>
      <div className="mt-4 text-sm flex justify-between text-slate-400">
        <Link to="/forgot-password" className="hover:text-indigo-400 transition">Esqueci minha senha</Link>
        <Link to="/register" className="hover:text-indigo-400 transition">Criar conta</Link>
      </div>
    </AuthLayout>
  );
}
