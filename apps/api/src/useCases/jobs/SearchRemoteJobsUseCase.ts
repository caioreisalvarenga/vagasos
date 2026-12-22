import type { Prisma } from "@prisma/client";
import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import type { RemoteJobFilter } from "../../models/jobs.js";
import { detectCvLang, normalizeTokens, scoreCvAgainstJob } from "../ats/atsScoring.js";

type WorkerJob = {
  workMode?: string;
  externalId?: string | null;
  source: string;
  sourceUrl: string;
  company: string;
  title: string;
  description: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: "BRL" | "USD" | "EUR" | null;
  salaryPeriodicity?: "MONTHLY" | "HOURLY" | "YEARLY" | null;
  salaryDisclosed?: boolean;
  postedAt?: string | null;
};

export class SearchRemoteJobsUseCase {
  /** Ponto 4: usado pelo scheduler da API para persistir vagas no Postgres (multi-query). */
  async executeScheduledScrape(query: string) {
    const now = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const workerRes = await fetch(`${env.WORKER_BASE_URL}/scrape-remote`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-token": env.WORKER_INTERNAL_TOKEN
        },
        body: JSON.stringify({ query, workMode: "REMOTE", includeUndisclosedSalary: true, sort: "recent", postedWithinHours: 168 }),
        signal: controller.signal
      });
      if (!workerRes.ok) return { query, persisted: 0, ok: false };
      const { jobs } = (await workerRes.json()) as { jobs: WorkerJob[] };
      const remoteJobs = (jobs ?? []).filter((j) => j?.workMode === "REMOTE" && j?.source && j?.sourceUrl);
      const chunkSize = 10;
      let persisted = 0;
      for (let i = 0; i < remoteJobs.length; i += chunkSize) {
        const chunk = remoteJobs.slice(i, i + chunkSize);
        await Promise.all(chunk.map((j) =>
          prisma.job.upsert({
            where: { source_sourceUrl: { source: j.source, sourceUrl: j.sourceUrl } },
            create: {
              externalId: j.externalId ?? null,
              source: j.source,
              sourceUrl: j.sourceUrl,
              company: j.company,
              title: j.title,
              description: j.description,
              workMode: "REMOTE",
              salaryMin: j.salaryMin ?? null,
              salaryMax: j.salaryMax ?? null,
              salaryCurrency: j.salaryCurrency ?? null,
              salaryPeriodicity: j.salaryPeriodicity ?? null,
              salaryDisclosed: Boolean(j.salaryDisclosed),
              postedAt: j.postedAt ? new Date(j.postedAt) : null
            },
            update: {
              title: j.title,
              description: j.description,
              company: j.company,
              salaryMin: j.salaryMin ?? null,
              salaryMax: j.salaryMax ?? null,
              salaryCurrency: j.salaryCurrency ?? null,
              salaryPeriodicity: j.salaryPeriodicity ?? null,
              salaryDisclosed: Boolean(j.salaryDisclosed),
              postedAt: j.postedAt ? new Date(j.postedAt) : null
            }
          })
        ));
        persisted += chunk.length;
      }
      return { query, persisted, ok: true, ms: Date.now() - now };
    } finally {
      clearTimeout(timeout);
    }
  }

  async execute(userId: string, filter: RemoteJobFilter) {
    // 1) Best-effort scrape: if worker fails, still return persisted jobs.
    if (filter.refresh) try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      const workerRes = await fetch(`${env.WORKER_BASE_URL}/scrape-remote`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-token": env.WORKER_INTERNAL_TOKEN
        },
        body: JSON.stringify({ query: filter.query ?? "desenvolvedor remoto", ...filter }),
        signal: controller.signal
      }).finally(() => clearTimeout(timeout));
      if (workerRes.ok) {
        const { jobs } = (await workerRes.json()) as { jobs: WorkerJob[] };
        // 2) Defense in depth: persist only REMOTE jobs for this user.
        const remoteJobs = (jobs ?? []).filter((j) => j?.workMode === "REMOTE" && j?.source && j?.sourceUrl);
        const chunkSize = 10;
        for (let i = 0; i < remoteJobs.length; i += chunkSize) {
          const chunk = remoteJobs.slice(i, i + chunkSize);
          await Promise.all(chunk.map((j) =>
            prisma.job.upsert({
              where: { source_sourceUrl: { source: j.source, sourceUrl: j.sourceUrl } },
              create: {
                externalId: j.externalId ?? null,
                source: j.source,
                sourceUrl: j.sourceUrl,
                company: j.company,
                title: j.title,
                description: j.description,
                workMode: "REMOTE",
                salaryMin: j.salaryMin ?? null,
                salaryMax: j.salaryMax ?? null,
                salaryCurrency: j.salaryCurrency ?? null,
                salaryPeriodicity: j.salaryPeriodicity ?? null,
                salaryDisclosed: Boolean(j.salaryDisclosed),
                postedAt: j.postedAt ? new Date(j.postedAt) : null
              },
              update: {
                title: j.title,
                description: j.description,
                company: j.company,
                salaryMin: j.salaryMin ?? null,
                salaryMax: j.salaryMax ?? null,
                salaryCurrency: j.salaryCurrency ?? null,
                salaryPeriodicity: j.salaryPeriodicity ?? null,
                salaryDisclosed: Boolean(j.salaryDisclosed),
                postedAt: j.postedAt ? new Date(j.postedAt) : null
              }
            })
          ));
        }
      }
    } catch {
      // Keep serving persisted jobs if scraping is unavailable.
    }

    // 3) Query persisted jobs with strict filters and user isolation.
    const now = Date.now();
    const postedAfter = filter.postedWithinHours
      ? new Date(now - filter.postedWithinHours * 3600_000)
      : filter.postedAfter ? new Date(filter.postedAfter) : undefined;
    const postedBefore = filter.postedBefore ? new Date(filter.postedBefore) : undefined;

    const where: Prisma.JobWhereInput = {
      workMode: "REMOTE",
      ...(filter.source ? { source: filter.source } : {}),
      ...(postedAfter || postedBefore
        ? { postedAt: { ...(postedAfter ? { gte: postedAfter } : {}), ...(postedBefore ? { lte: postedBefore } : {}) } }
        : {}),
      ...(filter.currency ? { salaryCurrency: filter.currency } : {}),
      ...(filter.periodicity ? { salaryPeriodicity: filter.periodicity } : {}),
      ...(filter.query
        ? {
            OR: [
              { title: { contains: filter.query, mode: "insensitive" } },
              { company: { contains: filter.query, mode: "insensitive" } },
              { description: { contains: filter.query, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const andClauses: Prisma.JobWhereInput[] = [];
    if (filter.minSalary !== undefined) andClauses.push({ salaryMax: { gte: filter.minSalary } });
    if (filter.maxSalary !== undefined) andClauses.push({ salaryMin: { lte: filter.maxSalary } });
    if (!filter.includeUndisclosedSalary) andClauses.push({ salaryDisclosed: true });
    if (andClauses.length) where.AND = andClauses;

    const [allItems, profile, prefs] = await Promise.all([
      prisma.job.findMany({
        where,
        orderBy: { postedAt: "desc" },
        take: 500
      }),
      prisma.candidateProfile.findUnique({ where: { userId } }),
      prisma.userJobPreference.findMany({ where: { userId } })
    ]);
    const prefMap = new Map(prefs.map((p) => [p.jobId, p]));

    const priorityScore = (job: { title: string; description: string }) => {
      const text = `${job.title} ${job.description}`.toLowerCase();
      const isPhp = /\bphp\b|laravel|symfony|wordpress/.test(text);
      const isReact = /\breact\b|reactjs|react\.js|next\.js|\bnextjs\b/.test(text);
      if (isPhp) return 0;
      if (isReact) return 1;
      return 2;
    };

    const cvPt = `${profile?.baseResume ?? ""} ${(profile?.skills ?? []).join(" ")}`.trim();
    const cvEn = `${profile?.baseResumeEn ?? ""} ${(profile?.skills ?? []).join(" ")}`.trim();
    const cvPtTokens = new Set(normalizeTokens(cvPt));
    const cvEnTokens = new Set(normalizeTokens(cvEn));
    const hasPt = cvPt.length >= 30;
    const hasEn = cvEn.length >= 30;

    const computeAts = (job: { title: string; description: string }) => {
      if (!hasPt && !hasEn) return { atsScore: null as number | null, atsCvLang: null as "pt" | "en" | null };
      const jobText = `${job.title} ${job.title} ${job.description}`;
      const lang = detectCvLang(`${job.title} ${job.description}`);
      const ptScore = hasPt ? scoreCvAgainstJob(jobText, cvPtTokens) : null;
      const enScore = hasEn ? scoreCvAgainstJob(jobText, cvEnTokens) : null;

      let chosen: "pt" | "en" | null = null;
      let score: number | null = null;
      if (lang === "en") {
        if (enScore !== null && (ptScore === null || enScore >= ptScore)) { chosen = "en"; score = enScore; }
        else if (ptScore !== null) { chosen = "pt"; score = ptScore; }
      } else {
        if (ptScore !== null && (enScore === null || ptScore >= enScore)) { chosen = "pt"; score = ptScore; }
        else if (enScore !== null) { chosen = "en"; score = enScore; }
      }
      return { atsScore: score, atsCvLang: chosen };
    };

    const enriched = allItems
      .map((job) => {
        const pref = prefMap.get(job.id);
        return {
          ...job,
          ...computeAts(job),
          isFavorite: pref?.favorite ?? false,
          isHidden: pref?.hidden ?? false
        };
      })
      .filter((job) => (filter.showHidden ? true : !job.isHidden))
      .filter((job) => (filter.favoritesOnly ? job.isFavorite : true));

    // 4) Anexa a nota da última análise ATS já gerada para cada vaga.
    const jobIds = enriched.map((job) => job.id);
    const latestScores = new Map<string, number>();
    if (jobIds.length > 0) {
      const analyses = await prisma.atsAnalysis.findMany({
        where: { userId, jobId: { in: jobIds } },
        orderBy: { createdAt: "desc" },
        select: { jobId: true, score: true }
      });
      for (const analysis of analyses) {
        if (!latestScores.has(analysis.jobId)) latestScores.set(analysis.jobId, analysis.score);
      }
    }

    const enrichedWithAnalysis = enriched.map((job) => ({
      ...job,
      analysisScore: latestScores.get(job.id) ?? null
    }));

    enrichedWithAnalysis.sort((a, b) => {
      if (filter.sort === "atsCompatibility") {
        const sa = a.atsScore ?? -1;
        const sb = b.atsScore ?? -1;
        if (sa !== sb) return sb - sa;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      const pa = priorityScore(a);
      const pb = priorityScore(b);
      if (pa !== pb) return pa - pb;
      const da = a.postedAt ? new Date(a.postedAt).getTime() : 0;
      const db = b.postedAt ? new Date(b.postedAt).getTime() : 0;
      return db - da;
    });

    // 4) Remove duplicatas da mesma vaga publicadas em fontes diferentes.
    const dedupeKey = (job: { title: string; company: string }) =>
      `${job.title} ${job.company}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    const bestByKey = new Map<string, (typeof enrichedWithAnalysis)[number]>();
    for (const job of enrichedWithAnalysis) {
      const key = dedupeKey(job);
      if (!key) continue;
      const existing = bestByKey.get(key);
      if (!existing || (job.description?.length ?? 0) > (existing.description?.length ?? 0)) {
        bestByKey.set(key, job);
      }
    }

    const seen = new Set<string>();
    const deduped = enrichedWithAnalysis
      .map((job) => bestByKey.get(dedupeKey(job)) ?? job)
      .filter((job) => {
        const key = dedupeKey(job);
        if (!key) return true;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

    const total = deduped.length;
    const start = (filter.page - 1) * filter.pageSize;
    const items = deduped.slice(start, start + filter.pageSize);

    return { total, page: filter.page, pageSize: filter.pageSize, items };
  }
}
