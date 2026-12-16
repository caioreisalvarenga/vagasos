import { describe, expect, it, vi } from "vitest";
import { transitionApplication } from "./applicationStateMachine.js";

function makePrisma(appRow: any) {
  const tx = {
    application: { update: vi.fn(async ({ data }: any) => ({ ...appRow, ...data })) },
    applicationEvent: { create: vi.fn(async ({ data }: any) => data) }
  };
  return {
    application: { findFirst: vi.fn(async () => appRow) },
    $transaction: vi.fn(async (fn: any) => fn(tx)),
    __tx: tx
  } as any;
}

describe("transitionApplication", () => {
  it("allows NEW -> ANALYZED", async () => {
    const prisma = makePrisma({ id: "a1", userId: "u1", status: "NEW", appliedAt: null });
    const res = await transitionApplication(prisma, "a1", "u1", "ANALYZED" as any, "SYSTEM", "ok");
    expect(res.status).toBe("ANALYZED");
    expect(prisma.__tx.applicationEvent.create).toHaveBeenCalledOnce();
  });

  it("rejects invalid transition", async () => {
    const prisma = makePrisma({ id: "a1", userId: "u1", status: "REJECTED", appliedAt: null });
    await expect(
      transitionApplication(prisma, "a1", "u1", "APPLIED" as any, "USER")
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("returns same row when status unchanged", async () => {
    const row = { id: "a1", userId: "u1", status: "NEW", appliedAt: null };
    const prisma = makePrisma(row);
    const res = await transitionApplication(prisma, "a1", "u1", "NEW" as any, "USER");
    expect(res).toBe(row);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("sets appliedAt when moving to APPLIED", async () => {
    const prisma = makePrisma({ id: "a1", userId: "u1", status: "PDF_READY", appliedAt: null });
    const res = await transitionApplication(prisma, "a1", "u1", "APPLIED" as any, "USER");
    expect(res.status).toBe("APPLIED");
    expect(res.appliedAt).toBeInstanceOf(Date);
  });
});
