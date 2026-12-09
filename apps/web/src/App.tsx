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

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-900 hover:text-slate-100 transition"
      aria-label="Alternar tema"
    >
      {theme === "dark" ? "Claro" : "Escuro"}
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
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex items-center justify-center rounded-md border border-slate-700 p-2 text-slate-300 hover:bg-slate-900 hover:text-slate-100 transition"
                aria-label="Abrir menu"
                aria-expanded={menuOpen}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
              <Link to="/" className="text-lg font-semibold text-slate-100 tracking-tight">
                Vaga<span className="text-indigo-400">OS</span>
              </Link>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setDonateOpen(true)}
                className="hidden sm:inline-flex items-center rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 transition"
              >
                💚 Doar
              </button>
              <div className="hidden sm:block"><ThemeToggle /></div>
            </div>
          </div>
        </div>

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/50"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={menuRef}
              className="fixed top-0 left-0 z-50 h-full w-[min(20rem,85vw)] border-r border-slate-800 bg-slate-950 shadow-xl"
              role="dialog"
              aria-label="Menu"
            >
              <div className="flex items-center justify-between px-4 h-14 border-b border-slate-800">
                <span className="text-sm font-medium text-slate-100">Menu</span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center rounded-md border border-slate-700 p-2 text-slate-300 hover:bg-slate-900 hover:text-slate-100 transition"
                  aria-label="Fechar menu"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
              <div className="px-4 py-4 space-y-4 overflow-y-auto h-[calc(100%-3.5rem)]">
                <nav className="flex flex-col gap-1">
                  {navItems.map((item) => (
                    <Link
                      key={`${item.to}-${item.label}`}
                      to={item.to}
                      onClick={() => setMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${
                        isActive(item.to)
                          ? "bg-slate-900 text-slate-100 font-medium"
                          : "text-slate-300 hover:bg-slate-900 hover:text-slate-100"
                      }`}
                    >
                      <span aria-hidden="true">{item.emoji}</span>
                      <span>{item.label}</span>
                    </Link>
                  ))}
                  <Link
                    to="/configs"
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${
                      isActive("/configs")
                        ? "bg-slate-900 text-slate-100 font-medium"
                        : "text-slate-300 hover:bg-slate-900 hover:text-slate-100"
                    }`}
                  >
                    <span aria-hidden="true">⚙️</span>
                    <span>Configurações</span>
                  </Link>
                </nav>
                <div className="flex flex-col gap-3 pt-3 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <ThemeToggle />
                    <button
                      onClick={() => { setDonateOpen(true); setMenuOpen(false); }}
                      className="inline-flex items-center rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 transition"
                    >
                      💚 Doar
                    </button>
                  </div>
                  <button
                    onClick={() => { setMenuOpen(false); logout.mutate(); }}
                    className="flex items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-300 hover:bg-slate-900 hover:text-slate-100 transition"
                  >
                    <span aria-hidden="true">🚪</span>
                    <span>Sair</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </header>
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
