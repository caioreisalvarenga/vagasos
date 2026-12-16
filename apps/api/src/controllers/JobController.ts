import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { prisma } from "../infrastructure/db.js";
import { remoteJobFilterSchema } from "../models/jobs.js";
import { SearchRemoteJobsUseCase } from "../useCases/jobs/SearchRemoteJobsUseCase.js";

export async function jobController(
  app: FastifyInstance,
  deps: { searchRemoteJobs: SearchRemoteJobsUseCase }
) {
  app.addHook("preHandler", authenticate);

  app.get("/remote", async (req) => {
    const filter = remoteJobFilterSchema.parse(req.query);
    return deps.searchRemoteJobs.execute(req.user.id, filter);
  });

  app.patch("/:id/preference", async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const body = z.object({
      favorite: z.boolean().optional(),
      hidden: z.boolean().optional()
    }).parse(req.body);

    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) throw Object.assign(new Error("Vaga não encontrada"), { statusCode: 404 });

    const existing = await prisma.userJobPreference.findUnique({
      where: { userId_jobId: { userId: req.user.id, jobId: id } }
    });

    const pref = await prisma.userJobPreference.upsert({
      where: { userId_jobId: { userId: req.user.id, jobId: id } },
      create: {
        userId: req.user.id,
        jobId: id,
        favorite: body.favorite ?? false,
        hidden: body.hidden ?? false
      },
      update: {
        ...(body.favorite !== undefined ? { favorite: body.favorite } : {}),
        ...(body.hidden !== undefined ? { hidden: body.hidden } : {})
      }
    });

    // Se marcou favorito, desoculta por conveniência
    if (body.favorite === true && pref.hidden) {
      return prisma.userJobPreference.update({ where: { id: pref.id }, data: { hidden: false } });
    }
    return pref;
  });
}
