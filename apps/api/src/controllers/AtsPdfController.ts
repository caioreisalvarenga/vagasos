import type { FastifyInstance } from "fastify";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { authenticate } from "../middleware/authenticate.js";
import { prisma } from "../infrastructure/db.js";
import { AnalyzeAndGeneratePdfUseCase } from "../useCases/ats/AnalyzeAndGeneratePdfUseCase.js";

export async function atsPdfController(
  app: FastifyInstance,
  deps: { analyzeAndPdf: AnalyzeAndGeneratePdfUseCase }
) {
  app.addHook("preHandler", authenticate);

  app.post("/analyze", async (req) => {
    const { jobId } = z.object({ jobId: z.string().min(1) }).parse(req.body);
    return deps.analyzeAndPdf.execute(req.user.id, jobId);
  });

  app.get("/resumes/:id/download", async (req, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const resume = await prisma.generatedResume.findFirst({ where: { id, userId: req.user.id } });
    if (!resume) return reply.status(404).send({ error: "PDF não encontrado" });

    const resolved = path.resolve(resume.filePath);
    const allowedBase = path.resolve(process.env.PDF_OUTPUT_DIR ?? "/data/pdfs");
    if (!resolved.startsWith(allowedBase)) {
      return reply.status(403).send({ error: "Acesso inválido" });
    }
    if (!fs.existsSync(resolved)) return reply.status(404).send({ error: "Arquivo indisponível" });

    const safeName = (resume.fileName || "resume-ats.pdf").replace(/["\r\n\\]/g, "").slice(0, 120) || "resume-ats.pdf";
    reply.header("Content-Type", "application/pdf");
    reply.header("Content-Disposition", `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
    return reply.send(fs.createReadStream(resolved));
  });
}
