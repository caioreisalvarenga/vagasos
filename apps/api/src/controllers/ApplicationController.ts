import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ApplicationStatus } from "@prisma/client";
import { prisma } from "../infrastructure/db.js";
import { authenticate } from "../middleware/authenticate.js";
import { transitionApplication } from "../useCases/applications/applicationStateMachine.js";

export async function applicationController(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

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
