import { ApplicationStatus } from "@prisma/client";
import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import { transitionApplication } from "../applications/applicationStateMachine.js";
import { pickPreferredResume } from "./atsScoring.js";

export class AnalyzeAndGeneratePdfUseCase {
  async execute(userId: string, jobId: string) {
    const job = await prisma.job.findFirst({ where: { id: jobId, workMode: "REMOTE" } });
    if (!job) throw Object.assign(new Error("Vaga não encontrada"), { statusCode: 404 });

    const profile = await prisma.candidateProfile.findUnique({ where: { userId } });
    const picked = pickPreferredResume(
      `${job.title} ${job.description}`,
      profile?.baseResume ?? "",
      profile?.baseResumeEn ?? ""
    );
    const selectedResume = picked?.text?.trim() ?? "";
    if (!selectedResume) {
      throw Object.assign(new Error("Cadastre seu currículo (PT ou EN) no menu Currículos antes de analisar."), { statusCode: 400 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);
    let res: Response;
    try {
      res = await fetch(`${env.WORKER_BASE_URL}/ats-pdf`, {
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
        }),
        signal: controller.signal
      });
    } catch (err: any) {
      if (err?.name === "AbortError") {
        throw Object.assign(new Error("Tempo limite ao analisar currículo (worker). Tente novamente."), { statusCode: 504 });
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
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
