import type { FastifyInstance } from "fastify";
import { authenticate } from "../middleware/authenticate.js";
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
}
