import { useRef, useState } from "react";
import { useProfile } from "../../controllers/useProfile";
import { openFile } from "../../models/api";

type CvLang = "pt" | "en";

export function CvPage() {
  const { data, isLoading, uploadCv } = useProfile();
  const [lang, setLang] = useState<CvLang>("pt");
  const [viewError, setViewError] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const onUpload = async (file?: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      alert("Selecione um arquivo PDF.");
      return;
    }
    await uploadCv.mutateAsync({ file, lang });
    if (fileRef.current) fileRef.current.value = "";
  };

  const saved = lang === "pt"
    ? Boolean(data?.profile.baseResume?.trim())
    : Boolean((data?.profile as any)?.baseResumeEn?.trim());
  const savedFileName = lang === "pt"
    ? data?.profile.preferences?.resumeFileNamePt
    : data?.profile.preferences?.resumeFileNameEn;
  const lastUpload = uploadCv.data?.lang === lang ? uploadCv.data : null;
  const hasFile = Boolean(data?.resumeFiles?.[lang]);

  const handleView = async () => {
    setViewError(null);
    setViewing(true);
    try {
      await openFile(`/api/profile/upload-cv/${lang}/view`);
    } catch (e) {
      setViewError((e as Error).message);
    } finally {
      setViewing(false);
    }
  };

  const tabCls = (active: boolean) =>
    `px-4 py-2 rounded-lg text-sm font-medium transition border ${active ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" : "text-slate-300 border-slate-700 hover:bg-slate-800"}`;

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <div>
        <p className="text-indigo-400 text-sm font-medium">Seu currículo</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">Currículos</h1>
        <p className="text-slate-400 text-sm mt-1">
          Você pode salvar até 2 currículos em PDF: um em português e outro em inglês. A nota ATS usa o currículo mais compatível com o idioma da vaga.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6 space-y-5">
        {isLoading ? (
          <p className="text-slate-400">Carregando...</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={tabCls(lang === "pt")} onClick={() => setLang("pt")}>Currículo Português</button>
              <button type="button" className={tabCls(lang === "en")} onClick={() => setLang("en")}>Currículo Inglês</button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/30 p-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-200">
                    {lang === "pt" ? "Currículo em Português" : "Currículo em Inglês"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {saved
                      ? savedFileName
                        ? `Arquivo atual: ${savedFileName}`
                        : "PDF salvo. Envie outro arquivo para substituir."
                      : "Envie seu currículo em PDF."}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <span
                    className={`inline-flex items-center gap-1.5 self-start rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      saved
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-slate-700 bg-slate-800/60 text-slate-400"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${saved ? "bg-emerald-400" : "bg-slate-500"}`} />
                    {saved ? "PDF salvo" : "Nenhum PDF"}
                  </span>
                  {saved && (
                    <>
                      <button
                        type="button"
                        onClick={handleView}
                        disabled={!hasFile || viewing}
                        title={hasFile ? "Abrir currículo em PDF" : "Reenvie o arquivo para habilitar a visualização"}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                        {viewing ? "Abrindo..." : "Ver currículo"}
                      </button>
                      {!hasFile && (
                        <span className="text-[11px] text-amber-400">
                          Reenvie o PDF para visualizar.
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-indigo-500"
                onChange={(e) => onUpload(e.target.files?.[0])}
              />

              {uploadCv.isPending && (
                <div className="flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-sm text-indigo-300">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
                  Enviando e validando o PDF...
                </div>
              )}

              {uploadCv.error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  <span aria-hidden>⚠️</span>
                  <span>
                    <strong className="font-semibold">Não foi possível salvar.</strong>{" "}
                    {(uploadCv.error as Error).message}
                  </span>
                </div>
              )}

              {!uploadCv.isPending && !uploadCv.error && lastUpload && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
                  <span aria-hidden>✅</span>
                  <span>
                    <strong className="font-semibold">PDF salvo com sucesso!</strong>{" "}
                    <span className="break-all">{lastUpload.fileName ?? "currículo.pdf"}</span>
                  </span>
                </div>
              )}

              {viewError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  <span aria-hidden>⚠️</span>
                  <span>{viewError}</span>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
