import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ApplicationStatus } from "@prisma/client";
import { prisma } from "../infrastructure/db.js";
import { authenticate } from "../middleware/authenticate.js";
import { transitionApplication } from "../useCases/applications/applicationStateMachine.js";

export async function applicationController(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.post("/", async (req) => {
    const body = z.object({
      jobId: z.string().min(1),
      status: z.nativeEnum(ApplicationStatus).optional(),
      notes: z.string().max(2000).optional()
    }).parse(req.body);

    const job = await prisma.job.findUnique({ where: { id: body.jobId } });
    if (!job) throw Object.assign(new Error("Vaga não encontrada"), { statusCode: 404 });

    const existing = await prisma.application.findUnique({
      where: { userId_jobId: { userId: req.user.id, jobId: body.jobId } }
    });

    if (existing) {
      if (body.status && body.status !== existing.status) {
        await transitionApplication(prisma, existing.id, req.user.id, body.status, "USER", "Atualização rápida");
      }
      const updated = await prisma.application.update({
        where: { id: existing.id },
        data: { ...(body.notes !== undefined ? { notes: body.notes } : {}) },
        include: { job: true, resume: true }
      });
      return { application: updated };
    }

    const created = await prisma.application.create({
      data: {
        userId: req.user.id,
        jobId: body.jobId,
        status: body.status ?? ApplicationStatus.NEW,
        sourcePortal: job.source,
        notes: body.notes,
        ...(body.status === ApplicationStatus.APPLIED ? { appliedAt: new Date() } : {})
      },
      include: { job: true, resume: true }
    });
    await prisma.applicationEvent.create({
      data: { applicationId: created.id, fromStatus: null, toStatus: created.status, actor: "USER", reason: "Criação manual" }
    });
    return { application: created };
  });

  app.get("/export.csv", async (req, reply) => {
    const items = await prisma.application.findMany({
      where: { userId: req.user.id },
      include: { job: true },
      orderBy: { updatedAt: "desc" }
    });
    const header = ["status","empresa","vaga","fonte","url","aplicadoEm","atualizadoEm","notas"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/\n/g, " ")}"`;
    const rows = items.map((a) => [a.status, a.job.company, a.job.title, a.job.source, a.job.sourceUrl, a.appliedAt?.toISOString() ?? "", a.updatedAt.toISOString(), a.notes ?? ""].map(esc).join(","));
    const csv = [header.join(","), ...rows].join("\n");
    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header("Content-Disposition", "attachment; filename=\"candidaturas-vagaos.csv\"");
    return reply.send(csv);
  });

  app.get("/", async (req) => {
    const q = z.object({
      status: z.nativeEnum(ApplicationStatus).optional(),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(50)
    }).parse(req.query);

    const where = {
      userId: req.user.id,
      ...(q.status ? { status: q.status } : {}),
      ...(q.from || q.to
        ? { createdAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } }
        : {})
    };

    const skip = (q.page - 1) * q.pageSize;
    const [items, filteredTotal, total, byStatus] = await Promise.all([
      prisma.application.findMany({
        where,
        include: {
          job: true,
          resume: true,
          events: { orderBy: { createdAt: "desc" }, take: 10 }
        },
        orderBy: { updatedAt: "desc" },
        skip,
        take: q.pageSize
      }),
      prisma.application.count({ where }),
      prisma.application.count({ where: { userId: req.user.id } }),
      prisma.application.groupBy({
        by: ["status"],
        where: { userId: req.user.id },
        _count: { _all: true }
      })
    ]);

    const applied = byStatus.find((s) => s.status === "APPLIED")?._count._all ?? 0;
    return { items, total: filteredTotal, page: q.page, pageSize: q.pageSize, metrics: { total, applied, byStatus } };
  });

  app.patch("/:id/status", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z.object({
      status: z.nativeEnum(ApplicationStatus),
      reason: z.string().max(500).optional(),
      notes: z.string().max(2000).optional(),
      nextStepAt: z.string().datetime().optional()
    }).parse(req.body);

    const updated = await transitionApplication(prisma, id, req.user.id, body.status, "USER", body.reason);
    if (body.notes !== undefined || body.nextStepAt !== undefined) {
      await prisma.application.update({
        where: { id: updated.id },
        data: {
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          ...(body.nextStepAt ? { nextStepAt: new Date(body.nextStepAt) } : {})
        }
      });
    }
    return { application: updated };
  });
}
