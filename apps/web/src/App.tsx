import { useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "./controllers/useAuth";
import { useTheme } from "./controllers/useTheme";
import { generatePixPayload } from "./models/pix";
import { LoginPage } from "./views/pages/LoginPage";
import { RegisterPage } from "./views/pages/RegisterPage";
import { ForgotPasswordPage } from "./views/pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./views/pages/ResetPasswordPage";
import { ChangePasswordPage } from "./views/pages/ChangePasswordPage";
import { RemoteJobsPage } from "./views/pages/RemoteJobsPage";
import { ApplicationsPage } from "./views/pages/ApplicationsPage";
import { ConfigsPage } from "./views/pages/ConfigsPage";
import { CvPage } from "./views/pages/CvPage";

const qc = new QueryClient();

function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  return (
    <button
      onClick={toggle}
      type="button"
      className={
        compact
          ? "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/60 text-slate-300 transition hover:border-indigo-500/40 hover:bg-slate-800/80 hover:text-indigo-200"
          : "inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-indigo-500/40 hover:bg-slate-800/80 hover:text-indigo-200"
      }
      aria-label={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
      title={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
    >
      {isDark ? (
        <>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          {!compact && <span>Modo claro</span>}
        </>
      ) : (
        <>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
          {!compact && <span>Modo escuro</span>}
        </>
      )}
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [donateAmount, setDonateAmount] = useState("");
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pixKey = "caioreisalvarenga@gmail.com";

  const parsedAmount = useMemo(() => {
    const n = Number(donateAmount.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, [donateAmount]);

  const pixPayload = useMemo(() => generatePixPayload({
    key: pixKey,
    name: "CAIO ALVARENGA",
    city: "BRASIL",
    amount: parsedAmount,
    description: "Doacao VagaOS",
    txid: "VAGAOS"
  }), [parsedAmount]);

  const copyPix = async () => {
    try {
      await navigator.clipboard.writeText(pixPayload);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2000);
    } catch {
      setCopiedPix(false);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [menuOpen]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Carregando...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const navItems = [
    { to: "/", label: "Vagas", emoji: "🌎" },
    { to: "/applications", label: "Candidaturas", emoji: "📋" },
    { to: "/cv", label: "Currículos", emoji: "📄" }
  ];

  const isActive = (to: string) => (to === "/" ? location.pathname === "/" : location.pathname.startsWith(to));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 text-slate-300 shadow-sm transition hover:border-indigo-500/50 hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
                aria-label="Abrir menu"
                aria-expanded={menuOpen}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
              <Link to="/" className="group inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-100">
                <img src="/favicon.svg" alt="" aria-hidden="true" className="h-8 w-8 rounded-lg shadow-sm" />
                <span>
                  Vaga<span className="text-indigo-400 group-hover:text-indigo-300">OS</span>
                </span>
              </Link>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setDonateOpen(true)}
                type="button"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                <span aria-hidden>💚</span>
                Doar
              </button>
              <div className="hidden sm:block">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      </header>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/70"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={menuRef}
            className="fixed inset-y-0 left-0 z-50 flex w-[min(22rem,88vw)] max-w-full flex-col border-r border-slate-800 bg-slate-950 shadow-[0_0_60px_-12px_rgba(0,0,0,0.8)]"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/30">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <polyline points="9 22 9 12 15 12 15 22" />
                  </svg>
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-slate-100">Menu</p>
                  <p className="text-[11px] text-slate-500">Navegue pelo VagaOS</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
                aria-label="Fechar menu"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
              <div>
                <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Navegação</p>
                <nav className="flex flex-col gap-1">
                  {navItems.map((item) => (
                    <Link
                      key={`${item.to}-${item.label}`}
                      to={item.to}
                      onClick={() => setMenuOpen(false)}
                      className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${
                        isActive(item.to)
                          ? "bg-indigo-500/15 text-indigo-100 ring-1 ring-inset ring-indigo-500/30"
                          : "text-slate-300 hover:bg-slate-800/70 hover:text-slate-50"
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg transition ${
                          isActive(item.to)
                            ? "bg-indigo-500/25"
                            : "bg-slate-800/90 group-hover:bg-slate-700"
                        }`}
                        aria-hidden="true"
                      >
                        {item.emoji}
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {isActive(item.to) && (
                        <span className="h-2 w-2 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" aria-hidden />
                      )}
                    </Link>
                  ))}
                  <Link
                    to="/configs"
                    onClick={() => setMenuOpen(false)}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${
                      isActive("/configs")
                        ? "bg-indigo-500/15 text-indigo-100 ring-1 ring-inset ring-indigo-500/30"
                        : "text-slate-300 hover:bg-slate-800/70 hover:text-slate-50"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg transition ${
                        isActive("/configs")
                          ? "bg-indigo-500/25"
                          : "bg-slate-800/90 group-hover:bg-slate-700"
                      }`}
                      aria-hidden="true"
                    >
                      ⚙️
                    </span>
                    <span className="flex-1">Configurações</span>
                    {isActive("/configs") && (
                      <span className="h-2 w-2 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" aria-hidden />
                    )}
                  </Link>
                </nav>
              </div>

              <div className="mt-auto space-y-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3">
                  <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Aparência e ações</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <ThemeToggle compact />
                    <button
                      onClick={() => {
                        setDonateOpen(true);
                        setMenuOpen(false);
                      }}
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                    >
                      💚 Doar
                    </button>
                  </div>
                </div>
                <Link
                  to="/change-password"
                  onClick={() => setMenuOpen(false)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800/90 text-lg" aria-hidden="true">
                    🔑
                  </span>
                  <span>Alterar senha</span>
                </Link>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    logout.mutate();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800/90 text-lg" aria-hidden="true">
                    🚪
                  </span>
                  <span>Sair da conta</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <main className="relative max-w-7xl mx-auto">{children}</main>

      {donateOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setDonateOpen(false)} />
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setDonateOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
              aria-label="Fechar"
            >
              ✕
            </button>

            <div className="text-center">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-400 text-2xl mb-4">♥</div>
              <h2 className="text-2xl font-extrabold text-slate-100">Faça Uma Doação</h2>
              <p className="text-slate-400 mt-2 text-sm sm:text-base">
                O VagaOS foi criado para ajudar pessoas a encontrar oportunidades remotas com mais facilidade. Se esta plataforma te ajudou ou pode ajudar alguém, considere fazer uma doação de qualquer valor. Sua contribuição mantém o projeto vivo e ajuda a alcançar mais pessoas. 💚
              </p>
            </div>

            <div className="mt-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-sm font-medium text-slate-300">Valor da doação (R$)</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={donateAmount}
                  onChange={(e) => setDonateAmount(e.target.value)}
                  placeholder="Ex: 10.00"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <span className="text-xs text-slate-500">Deixe vazio para gerar PIX sem valor fixo (você define no app do banco).</span>
              </label>

              <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-4 flex flex-col items-center gap-3">
                <div className="bg-white p-3 rounded-xl">
                  <QRCodeSVG value={pixPayload} size={180} includeMargin />
                </div>
                <div className="text-xs text-slate-400 text-center">Escaneie o QR Code ou copie o código PIX abaixo</div>
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-4">
                <div className="text-xs text-slate-400 mb-1">PIX Copia e Cola {parsedAmount ? `(R$ ${parsedAmount.toFixed(2)})` : "(qualquer valor)"}</div>
                <textarea
                  readOnly
                  value={pixPayload}
                  className="w-full h-24 rounded-lg bg-slate-800 px-3 py-2 text-emerald-300 text-xs font-mono break-all resize-none focus:outline-none"
                />
                <button
                  onClick={copyPix}
                  className="mt-2 w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-4 py-2.5 text-sm transition"
                >
                  {copiedPix ? "Copiado!" : "Copiar código PIX"}
                </button>
              </div>

              <div className="text-xs text-slate-500 text-center">
                Chave PIX: <span className="text-slate-300">{pixKey}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/" element={<Shell><RemoteJobsPage /></Shell>} />
          <Route path="/applications" element={<Shell><ApplicationsPage /></Shell>} />
          <Route path="/cv" element={<Shell><CvPage /></Shell>} />
          <Route path="/configs" element={<Shell><ConfigsPage /></Shell>} />
          <Route path="/change-password" element={<Shell><ChangePasswordPage /></Shell>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
