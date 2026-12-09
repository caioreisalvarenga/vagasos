import { useRef, useState } from "react";
import { useProfile } from "../../controllers/useProfile";

type CvLang = "pt" | "en";

export function CvPage() {
  const { data, isLoading, uploadCv } = useProfile();
  const [lang, setLang] = useState<CvLang>("pt");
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
                    {saved ? "PDF salvo. Envie outro arquivo para substituir." : "Envie seu currículo em PDF."}
                  </p>
                </div>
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
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-indigo-500"
                onChange={(e) => onUpload(e.target.files?.[0])}
              />
              {uploadCv.isPending && <span className="text-sm text-slate-400">Enviando PDF...</span>}
              {uploadCv.error && <p className="text-red-400 text-sm">{(uploadCv.error as Error).message}</p>}
              {uploadCv.isSuccess && (
                <p className="text-emerald-400 text-sm">
                  Currículo em {uploadCv.data.lang === "en" ? "Inglês" : "Português"} salvo.
                </p>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
