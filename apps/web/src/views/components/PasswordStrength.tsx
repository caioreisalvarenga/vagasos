import { useMemo } from "react";

type Props = { password: string };

export function PasswordStrength({ password }: Props) {
  const info = useMemo(() => {
    const p = password || "";
    const checks = {
      length: p.length >= 8,
      upper: /[A-Z]/.test(p),
      lower: /[a-z]/.test(p),
      number: /\d/.test(p),
      symbol: /[^A-Za-z0-9\s]/.test(p)
    };
    const score = [checks.length, checks.upper, checks.lower, checks.number, checks.symbol].filter(Boolean).length;
    const label = !p ? "" : score <= 2 ? "Fraca" : score === 3 ? "Média" : score === 4 ? "Boa" : "Forte";
    const color = !p ? "bg-slate-700" : score <= 2 ? "bg-red-500" : score === 3 ? "bg-amber-500" : score === 4 ? "bg-emerald-500" : "bg-emerald-400";
    const pct = !p ? 0 : (score / 5) * 100;
    return { checks, score, label, color, pct };
  }, [password]);

  const Item = ({ ok, text }: { ok: boolean; text: string }) => (
    <li className={`flex items-center gap-2 text-xs ${ok ? "text-emerald-400" : "text-slate-500"}`}>
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-400" : "bg-slate-600"}`} />
      <span>{text}</span>
    </li>
  );

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
          <div className={`h-full rounded-full transition-all ${info.color}`} style={{ width: `${info.pct}%` }} />
        </div>
        {info.label && <span className={`text-xs font-medium ${info.score <= 2 ? "text-red-400" : info.score === 3 ? "text-amber-400" : "text-emerald-400"}`}>{info.label}</span>}
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3">
        <p className="text-xs text-slate-400 mb-2">Recomendado (não obrigatório): use uma senha forte.</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          <Item ok={info.checks.length} text="Pelo menos 8 caracteres" />
          <Item ok={info.checks.upper} text="Letra maiúscula (A-Z)" />
          <Item ok={info.checks.lower} text="Letra minúscula (a-z)" />
          <Item ok={info.checks.number} text="Número (0-9)" />
          <Item ok={info.checks.symbol} text="Símbolo (!@#...)" />
        </ul>
      </div>
    </div>
  );
}
