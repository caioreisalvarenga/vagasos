import { z } from "zod";

export const remoteJobFilterSchema = z.object({
  workMode: z.literal("REMOTE").default("REMOTE"),
  minSalary: z.coerce.number().int().nonnegative().optional(),
  maxSalary: z.coerce.number().int().nonnegative().optional(),
  currency: z.enum(["BRL", "USD", "EUR"]).optional(),
  periodicity: z.enum(["MONTHLY", "HOURLY", "YEARLY"]).optional(),
  includeUndisclosedSalary: z.coerce.boolean().default(true),
  postedWithinHours: z.coerce.number().int().positive().optional(),
  postedAfter: z.string().datetime().optional(),
  postedBefore: z.string().datetime().optional(),
  sort: z.enum(["recent", "atsCompatibility"]).default("recent"),
  query: z.string().min(1).max(200).optional(),
  source: z.string().min(1).max(50).optional(),
  refresh: z.coerce.boolean().default(false),
  showHidden: z.coerce.boolean().default(false),
  favoritesOnly: z.coerce.boolean().default(false),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20)
}).refine((v) => !(v.minSalary !== undefined && v.maxSalary !== undefined) || v.minSalary <= v.maxSalary, {
  message: "minSalary não pode ser maior que maxSalary"
});

export type RemoteJobFilter = z.infer<typeof remoteJobFilterSchema>;
