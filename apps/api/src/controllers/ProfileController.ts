import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../infrastructure/db.js";
import { authenticate } from "../middleware/authenticate.js";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

const profileSchema = z.object({
  baseResume: z.string().max(50000).optional(),
  baseResumeEn: z.string().max(50000).optional(),
  skills: z.array(z.string().min(1).max(80)).max(100).optional(),
  headline: z.string().max(200).optional(),
  location: z.string().max(200).optional()
});

export async function profileController(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", async (req) => {
    const profile = await prisma.candidateProfile.upsert({
      where: { userId: req.user.id },
      create: { userId: req.user.id, baseResume: "", skills: [] },
      update: {}
    });
    return { profile };
  });

  app.put("/", async (req) => {
    const data = profileSchema.parse(req.body);
    const profile = await prisma.candidateProfile.upsert({
      where: { userId: req.user.id },
      create: {
        userId: req.user.id,
        baseResume: data.baseResume ?? "",
        baseResumeEn: data.baseResumeEn ?? "",
        skills: data.skills ?? [],
        headline: data.headline,
        location: data.location
      },
      update: {
        ...(data.baseResume !== undefined ? { baseResume: data.baseResume } : {}),
        ...(data.baseResumeEn !== undefined ? { baseResumeEn: data.baseResumeEn } : {}),
        ...(data.skills !== undefined ? { skills: data.skills } : {}),
        ...(data.headline !== undefined ? { headline: data.headline } : {}),
        ...(data.location !== undefined ? { location: data.location } : {})
      }
    });
    return { profile };
  });

  app.post("/upload-cv", async (req, reply) => {
    const lang = (req.query as any)?.lang === "en" ? "en" : "pt";
    const file = await req.file();
    if (!file) return reply.status(400).send({ error: "Envie um arquivo PDF" });
    const name = (file.filename || "").toLowerCase();
    const isPdf = file.mimetype === "application/pdf" || name.endsWith(".pdf");
    if (!isPdf) return reply.status(400).send({ error: "Apenas arquivos PDF são aceitos" });

    const buf = await file.toBuffer();
    if (!buf.length) return reply.status(400).send({ error: "Arquivo vazio" });

    let text = "";
    try {
      const parsed = await pdfParse(buf);
      text = String(parsed.text || "").replace(/\u0000/g, "").trim();
    } catch {
      return reply.status(400).send({ error: "Não foi possível ler o PDF. Tente outro arquivo." });
    }

    if (text.length < 30) {
      return reply.status(400).send({ error: "PDF sem texto legível suficiente. Verifique se não é imagem escaneada." });
    }

    const data = lang === "en" ? { baseResumeEn: text } : { baseResume: text };
    const profile = await prisma.candidateProfile.upsert({
      where: { userId: req.user.id },
      create: { userId: req.user.id, baseResume: lang === "pt" ? text : "", baseResumeEn: lang === "en" ? text : "", skills: [] },
      update: data
    });

    return { profile, extractedChars: text.length, lang };
  });

  app.delete("/data", async (req) => {
    const userId = req.user.id;

    await prisma.$transaction([
      prisma.application.deleteMany({ where: { userId } }),
      prisma.generatedResume.deleteMany({ where: { userId } }),
      prisma.atsAnalysis.deleteMany({ where: { userId } }),
      prisma.job.deleteMany({ where: { userId } }),
      prisma.answerRule.deleteMany({ where: { userId } }),
      prisma.candidateProfile.updateMany({
        where: { userId },
        data: { baseResume: "", baseResumeEn: "", skills: [], headline: null, location: null }
      })
    ]);

    try {
      const baseDir = path.resolve(process.env.PDF_OUTPUT_DIR ?? "/data/pdfs");
      const userDir = path.join(baseDir, `user_${userId}`);
      if (userDir.startsWith(baseDir)) {
        fs.rmSync(userDir, { recursive: true, force: true });
      }
    } catch {
      // Falha ao remover arquivos não deve impedir a limpeza dos dados.
    }

    return { ok: true };
  });
}
