import crypto from "node:crypto";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { ZodError } from "zod";
import { env } from "./infrastructure/env.js";
import { prisma } from "./infrastructure/db.js";
import { createMailSender } from "./infrastructure/mail/index.js";
import { AuthService, AuthError } from "./useCases/auth/AuthService.js";
import { PasswordResetService } from "./useCases/auth/PasswordResetService.js";
import { SearchRemoteJobsUseCase } from "./useCases/jobs/SearchRemoteJobsUseCase.js";
import { AnalyzeAndGeneratePdfUseCase } from "./useCases/ats/AnalyzeAndGeneratePdfUseCase.js";
import { authController } from "./controllers/AuthController.js";
import { jobController } from "./controllers/JobController.js";
import { applicationController } from "./controllers/ApplicationController.js";
import { atsPdfController } from "./controllers/AtsPdfController.js";
import { profileController } from "./controllers/ProfileController.js";

const app = Fastify({
  logger: {
    level: env.NODE_ENV === "development" ? "info" : "info",
    redact: ["req.headers.authorization", "req.headers.cookie", "body.password", "body.newPassword", "body.token", "body.currentPassword"]
  },
  requestIdHeader: "x-request-id",
  genReqId: () => crypto.randomUUID()
});

await app.register(cors, { origin: env.WEB_ORIGIN, credentials: true });
await app.register(cookie);
await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
await app.register(jwt, { secret: env.JWT_ACCESS_SECRET, sign: { expiresIn: env.ACCESS_TTL } });
await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });

const mail = createMailSender();
const authService = new AuthService();
const resetService = new PasswordResetService(mail, authService);
const searchRemoteJobs = new SearchRemoteJobsUseCase();

const startScrapeScheduler = () => {
  const enabled = (process.env.SCRAPE_SCHEDULE_ENABLED ?? "false").toLowerCase() === "true";
  if (!enabled) return;
  const intervalMin = Math.max(5, Number(process.env.SCRAPE_INTERVAL_MINUTES ?? "60"));
  const rawQueries = process.env.SCRAPE_QUERIES ?? "desenvolvedor remoto,php,laravel,react,nextjs,nodejs,python";
  const queries = rawQueries.split(",").map((q) => q.trim()).filter(Boolean).slice(0, 10);
  const run = async () => {
    for (const q of queries) {
      try {
        // refresh=true persiste no Postgres (upsert) via fluxo existente
        await searchRemoteJobs.executeScheduledScrape(q);
        app.log.info({ q }, "scheduled scrape persisted");
      } catch (e) {
        app.log.warn({ q, err: e }, "scheduled scrape failed");
      }
    }
  };
  setTimeout(() => { void run(); }, 20_000);
  setInterval(() => { void run(); }, intervalMin * 60_000);
  app.log.info({ intervalMin, queries: queries.length }, "scrape scheduler enabled");
};

app.get("/healthz", async () => ({ ok: true }));
app.get("/metrics", async () => ({
  ok: true,
  uptimeSec: Math.floor(process.uptime()),
  memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  timestamp: new Date().toISOString()
}));
app.get("/readyz", async (_req, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ready: true };
  } catch {
    return reply.status(503).send({ ready: false });
  }
});

await app.register(async (r) => authController(r, { auth: authService, reset: resetService }), { prefix: "/api/auth" });
await app.register(async (r) => jobController(r, { searchRemoteJobs }), { prefix: "/api/jobs" });
await app.register(async (r) => applicationController(r), { prefix: "/api/applications" });
await app.register(async (r) => atsPdfController(r, { analyzeAndPdf: new AnalyzeAndGeneratePdfUseCase() }), { prefix: "/api/ats" });
await app.register(async (r) => profileController(r), { prefix: "/api/profile" });

app.setErrorHandler((err, req, reply) => {
  req.log.error(err);
  if (err instanceof AuthError) return reply.status(err.statusCode).send({ error: err.message });
  if (err instanceof ZodError) return reply.status(400).send({ error: "Dados inválidos", details: err.issues });
  const status = (err as any).statusCode ?? 500;
  const message = err instanceof Error ? err.message : "Erro interno";
  return reply.status(status).send({ error: status === 500 ? "Erro interno" : message });
});

const close = async () => {
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);

startScrapeScheduler();
await app.listen({ port: env.PORT, host: "0.0.0.0" });
