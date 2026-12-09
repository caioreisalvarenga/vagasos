import { ApplicationStatus } from "@prisma/client";
import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import { transitionApplication } from "../applications/applicationStateMachine.js";

export class AnalyzeAndGeneratePdfUseCase {
  async execute(userId: string, jobId: string) {
    const job = await prisma.job.findFirst({ where: { id: jobId, userId } });
    if (!job) throw Object.assign(new Error("Vaga não encontrada"), { statusCode: 404 });

    const profile = await prisma.candidateProfile.findUnique({ where: { userId } });
    const jobText = `${job.title} ${job.description}`.toLowerCase();
    const enHits = (jobText.match(/\b(the|and|for|with|you|will|experience|requirements|team|work)\b/g) || []).length;
    const ptHits = (jobText.match(/\b(de|da|do|para|com|que|uma|em|não|experiência|requisitos|empresa)\b/g) || []).length;
    const preferEn = enHits > ptHits;
    const resumePt = profile?.baseResume?.trim() || "";
    const resumeEn = (profile as any)?.baseResumeEn?.trim() || "";
    const selectedResume = preferEn ? (resumeEn || resumePt) : (resumePt || resumeEn);
    if (!selectedResume) {
      throw Object.assign(new Error("Cadastre seu currículo (PT ou EN) no menu Currículos antes de analisar."), { statusCode: 400 });
    }

    const res = await fetch(`${env.WORKER_BASE_URL}/ats-pdf`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-token": env.WORKER_INTERNAL_TOKEN
      },
      body: JSON.stringify({
        userId,
        jobId,
        job: { title: job.title, company: job.company, description: job.description },
        baseResume: selectedResume,
        skills: profile?.skills ?? []
      })
    });
    if (!res.ok) throw new Error(`Worker ATS/PDF failed: ${res.status}`);
    const data = (await res.json()) as any;

    const analysis = await prisma.atsAnalysis.create({
      data: {
        userId,
        jobId,
        score: data.score,
        matchedKeywords: data.matchedKeywords ?? [],
        missingKeywords: data.missingKeywords ?? [],
        improvements: data.improvements ?? [],
        tailoredResume: data.tailoredResume,
        model: data.model ?? "gemini"
      }
    });

    const resume = await prisma.generatedResume.create({
      data: {
        userId,
        jobId,
        analysisId: analysis.id,
        filePath: data.filePath,
        fileName: data.fileName
      }
    });

    const appRow = await prisma.application.upsert({
      where: { userId_jobId: { userId, jobId } },
      create: {
        userId,
        jobId,
        resumeId: resume.id,
        status: ApplicationStatus.NEW,
        sourcePortal: job.source
      },
      update: { resumeId: resume.id }
    });

    // Só avança o status quando ele ainda está em um estado inicial.
    // Se o usuário já marcou como "Candidatou" (ou outro estado avançado),
    // a análise/PDF não deve tentar voltar o fluxo e gerar conflito.
    if (appRow.status === ApplicationStatus.NEW) {
      await transitionApplication(prisma, appRow.id, userId, ApplicationStatus.ANALYZED, "SYSTEM", "ATS analysis completed");
      await transitionApplication(prisma, appRow.id, userId, ApplicationStatus.PDF_READY, "SYSTEM", "ATS PDF generated");
    } else if (appRow.status === ApplicationStatus.ANALYZED) {
      await transitionApplication(prisma, appRow.id, userId, ApplicationStatus.PDF_READY, "SYSTEM", "ATS PDF generated");
    }

    return { analysis, resume, applicationId: appRow.id };
  }
}
