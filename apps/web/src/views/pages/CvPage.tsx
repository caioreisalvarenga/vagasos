import { useEffect, useRef, useState } from "react";
import { useProfile } from "../../controllers/useProfile";

type CvLang = "pt" | "en";

export function CvPage() {
  const { data, isLoading, save, uploadCv } = useProfile();
  const [lang, setLang] = useState<CvLang>("pt");
  const [baseResume, setBaseResume] = useState("");
  const [baseResumeEn, setBaseResumeEn] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (data?.profile) {
      setBaseResume(data.profile.baseResume || "");
      setBaseResumeEn((data.profile as any).baseResumeEn || "");
      setSkillsText((data.profile.skills || []).join(", "));
    }
  }, [data]);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const skills = skillsText.split(",").map((s) => s.trim()).filter(Boolean);
    await save.mutateAsync({ baseResume, baseResumeEn, skills } as any);
  };

  const onUpload = async (file?: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      alert("Selecione um arquivo PDF.");
      return;
    }
    await uploadCv.mutateAsync({ file, lang });
    if (fileRef.current) fileRef.current.value = "";
  };

  const activeText = lang === "pt" ? baseResume : baseResumeEn;
  const setActiveText = (v: string) => (lang === "pt" ? setBaseResume(v) : setBaseResumeEn(v));

  const tabCls = (active: boolean) =>
    `px-4 py-2 rounded-lg text-sm font-medium transition border ${active ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" : "text-slate-300 border-slate-700 hover:bg-slate-800"}`;

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <div>
        <p className="text-indigo-400 text-sm font-medium">Seu currículo</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">CV / Currículos</h1>
        <p className="text-slate-400 text-sm mt-1">
          Você pode salvar até 2 CVs: um em português e outro em inglês. A nota ATS usa o CV mais compatível com o idioma da vaga.
        </p>
      </div>

      <form onSubmit={onSave} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6 space-y-5">
        {isLoading ? (
          <p className="text-slate-400">Carregando...</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={tabCls(lang === "pt")} onClick={() => setLang("pt")}>CV Português</button>
              <button type="button" className={tabCls(lang === "en")} onClick={() => setLang("en")}>CV Inglês</button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/30 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-200">{lang === "pt" ? "Currículo em Português" : "Currículo em Inglês"}</h2>
                  <p className="text-xs text-slate-500">Upload de PDF ou cole/edite o texto abaixo.</p>
                </div>
                <span className="text-xs text-slate-500">{activeText.length} caracteres</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-indigo-500"
                onChange={(e) => onUpload(e.target.files?.[0])}
              />
              {uploadCv.isPending && <span className="text-sm text-slate-400">Extraindo PDF...</span>}
              {uploadCv.error && <p className="text-red-400 text-sm">{(uploadCv.error as Error).message}</p>}
              {uploadCv.isSuccess && <p className="text-emerald-400 text-sm">PDF importado ({uploadCv.data.extractedChars} caracteres) para o CV {uploadCv.data.lang === "en" ? "Inglês" : "Português"}.</p>}
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-300">Skills (separadas por vírgula, usadas nos dois CVs)</span>
              <input
                className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                placeholder="PHP, Laravel, React, TypeScript, Docker..."
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-300">{lang === "pt" ? "Texto do CV (Português)" : "Texto do CV (Inglês)"}</span>
              <textarea
                className="w-full min-h-[320px] rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-3 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 font-mono text-sm"
                placeholder={lang === "pt" ? "Cole ou ajuste seu currículo em português..." : "Paste or adjust your English resume..."}
                value={activeText}
                onChange={(e) => setActiveText(e.target.value)}
              />
            </label>

            {save.error && <p className="text-red-400 text-sm">{(save.error as Error).message}</p>}
            {save.isSuccess && <p className="text-emerald-400 text-sm">CVs salvos com sucesso. As notas ATS das vagas serão atualizadas.</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={save.isPending}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium px-5 py-2.5 transition"
              >
                {save.isPending ? "Salvando..." : "Salvar CVs"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
