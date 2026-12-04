from __future__ import annotations

import json
import os

from pydantic import ValidationError

from app.models.contracts import AtsResult


class AtsAnalyzerService:
    def __init__(self):
        self.model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
        api_key = os.getenv("GEMINI_API_KEY")
        self.client = None
        if api_key:
            try:
                from google import genai

                self.client = genai.Client(api_key=api_key)
            except Exception:
                self.client = None

    def analyze_and_tailor(self, *, base_resume: str, skills: list[str], job: dict) -> AtsResult:
        if not self.client:
            text = (job.get("description") or "").lower()
            base_words = set(w.strip(".,:;()[]{}\"'").lower() for w in base_resume.split())
            skill_keywords = [s for s in skills if s and s.lower() in text][:20]
            common = ["python", "typescript", "react", "node", "docker", "kubernetes", "sql", "api", "remoto", "remote"]
            matched = skill_keywords + [k for k in common if k in text and k in base_words and k not in skill_keywords]
            missing = [k for k in common if k in text and k not in base_words][:10]
            score = max(0, min(100, 55 + len(matched) * 4 - len(missing) * 3))
            return AtsResult(
                score=score,
                matchedKeywords=matched[:20],
                missingKeywords=missing,
                improvements=[
                    "Destaque resultados reais e mensuráveis já presentes no seu currículo.",
                    "Aproxime a redação das palavras-chave da vaga sem inventar experiências."
                ],
                tailoredResume=base_resume,
            )

        prompt = f"""
Você é um especialista em ATS. Analise a vaga e adapte o currículo.
REGRAS OBRIGATÓRIAS:
- NÃO invente empresas, cargos, datas, projetos, certificações ou métricas.
- Use apenas informações presentes no currículo base e skills informadas.
- Adapte redação, ordem e palavras-chave de forma fiel.
- Retorne APENAS JSON válido com as chaves: score, matchedKeywords, missingKeywords, improvements, tailoredResume.

VAGA:
Título: {job.get('title')}
Empresa: {job.get('company')}
Descrição: {job.get('description')}

SKILLS DO CANDIDATO: {skills}

CURRÍCULO BASE:
{base_resume}
""".strip()

        resp = self.client.models.generate_content(
            model=self.model,
            contents=prompt,
            config={"response_mime_type": "application/json"},
        )
        raw = resp.text or "{}"
        try:
            data = json.loads(raw)
            result = AtsResult.model_validate(data)
        except (json.JSONDecodeError, ValidationError) as e:
            raise RuntimeError(f"Invalid ATS model output: {e}")

        # Guardrail against hallucinated/empty output.
        if len(result.tailoredResume.strip()) < max(200, int(len(base_resume) * 0.4)):
            result.tailoredResume = base_resume
        return result
