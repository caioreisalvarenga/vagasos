import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../controllers/useAuth";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordStrength } from "../components/PasswordStrength";

export function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const inputCls = "w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50";

  return (
    <AuthLayout title="Criar conta" subtitle="Use apenas e-mail e senha para começar">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await register.mutateAsync(form); }}>
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-300">E-mail</label>
          <input className={inputCls} type="email" placeholder="seu@email.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-300">Senha</label>
          <input className={inputCls} type="password" placeholder="Crie uma senha" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={6} />
          <p className="text-xs text-slate-500 mt-1">Mínimo de 6 caracteres. Senha forte é recomendada.</p>
          <PasswordStrength password={form.password} />
        </div>
        {register.error && <p className="text-red-400 text-sm">{(register.error as Error).message}</p>}
        {register.data && <p className="text-emerald-400 text-sm">Conta criada com sucesso. <Link to="/login" className="underline text-indigo-400">Entrar</Link></p>}
        <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium p-2.5 rounded-lg transition disabled:opacity-50" disabled={register.isPending}>
          {register.isPending ? "Criando..." : "Criar conta"}
        </button>
      </form>
      <div className="mt-4 text-sm text-center text-slate-400">
        <Link to="/login" className="hover:text-indigo-400 transition">Já tenho conta</Link>
      </div>
    </AuthLayout>
  );
}
