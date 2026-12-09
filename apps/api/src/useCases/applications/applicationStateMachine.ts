import { ApplicationStatus, type PrismaClient } from "@prisma/client";

const allowed: Record<ApplicationStatus, ApplicationStatus[]> = {
  NEW: ["ANALYZED", "APPLIED", "WITHDRAWN", "FAILED"],
  ANALYZED: ["PDF_READY", "APPLIED", "WITHDRAWN", "FAILED"],
  PDF_READY: ["QUEUED_APPLY", "APPLIED", "WITHDRAWN", "FAILED"],
  QUEUED_APPLY: ["APPLIED", "NEEDS_USER_ACTION", "FAILED", "WITHDRAWN"],
  NEEDS_USER_ACTION: ["QUEUED_APPLY", "APPLIED", "WITHDRAWN", "FAILED"],
  APPLIED: ["INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["OFFER", "REJECTED", "WITHDRAWN"],
  OFFER: ["WITHDRAWN"],
  REJECTED: [],
  WITHDRAWN: [],
  FAILED: ["QUEUED_APPLY", "WITHDRAWN"]
};

export async function transitionApplication(
  prisma: PrismaClient,
  applicationId: string,
  userId: string,
  toStatus: ApplicationStatus,
  actor: "USER" | "SYSTEM" | "WORKER",
  reason?: string,
  metadata?: unknown
) {
  const appRow = await prisma.application.findFirst({ where: { id: applicationId, userId } });
  if (!appRow) throw Object.assign(new Error("Candidatura não encontrada"), { statusCode: 404 });
  if (appRow.status === toStatus) return appRow;

  const can = allowed[appRow.status]?.includes(toStatus);
  if (!can) {
    throw Object.assign(new Error(`Transição inválida: ${appRow.status} -> ${toStatus}`), { statusCode: 409 });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.application.update({
      where: { id: appRow.id },
      data: {
        status: toStatus,
        ...(toStatus === "APPLIED" ? { appliedAt: appRow.appliedAt ?? new Date() } : {})
      }
    });
    await tx.applicationEvent.create({
      data: {
        applicationId: appRow.id,
        fromStatus: appRow.status,
        toStatus,
        actor,
        reason,
        metadata: metadata as any
      }
    });
    return updated;
  });
}
