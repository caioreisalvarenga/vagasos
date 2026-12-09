import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import type { RemoteJobFilter } from "../../models/jobs.js";

export class SearchRemoteJobsUseCase {
  async execute(userId: string, filter: RemoteJobFilter) {
    // 1) Best-effort scrape: if worker fails, still return persisted jobs.
    try {
      const workerRes = await fetch(`${env.WORKER_BASE_URL}/scrape-remote`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-token": env.WORKER_INTERNAL_TOKEN
        },
        body: JSON.stringify({ query: filter.query ?? "desenvolvedor remoto", ...filter })
      });
      if (workerRes.ok) {
        const { jobs } = (await workerRes.json()) as { jobs: any[] };
        // 2) Defense in depth: persist only REMOTE jobs for this user.
        for (const j of jobs ?? []) {
          if (j.workMode !== "REMOTE") continue;
          await prisma.job.upsert({
            where: { userId_source_sourceUrl: { userId, source: j.source, sourceUrl: j.sourceUrl } },
            create: {
              userId,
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
          });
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

    const where: any = {
      userId,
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

    const andClauses: any[] = [];
    if (filter.minSalary !== undefined) andClauses.push({ salaryMax: { gte: filter.minSalary } });
    if (filter.maxSalary !== undefined) andClauses.push({ salaryMin: { lte: filter.maxSalary } });
    if (!filter.includeUndisclosedSalary) andClauses.push({ salaryDisclosed: true });
    if (andClauses.length) where.AND = andClauses;

    const [allItems, profile] = await Promise.all([
      prisma.job.findMany({ where }),
      prisma.candidateProfile.findUnique({ where: { userId } })
    ]);

    const priorityScore = (job: { title: string; description: string }) => {
      const text = `${job.title} ${job.description}`.toLowerCase();
      const isPhp = /\bphp\b|laravel|symfony|wordpress/.test(text);
      const isReact = /\breact\b|reactjs|react\.js|next\.js|\bnextjs\b/.test(text);
      if (isPhp) return 0;
      if (isReact) return 1;
      return 2;
    };

    const normalizeTokens = (text: string) =>
      text.toLowerCase().replace(/[^a-z0-9à-ÿ+#. ]/gi, " ").split(/\s+/).filter((t) => t.length >= 3);

    const cvPt = `${profile?.baseResume ?? ""} ${(profile?.skills ?? []).join(" ")}`.trim();
    const cvEn = `${profile?.baseResumeEn ?? ""} ${(profile?.skills ?? []).join(" ")}`.trim();
    const cvPtTokens = new Set(normalizeTokens(cvPt));
    const cvEnTokens = new Set(normalizeTokens(cvEn));
    const hasPt = cvPt.length >= 30;
    const hasEn = cvEn.length >= 30;

    const detectLang = (text: string) => {
      const t = text.toLowerCase();
      const ptHits = (t.match(/\b(de|da|do|para|com|que|uma|em|nao|não|vagas|experiência|requisitos|empresa)\b/g) || []).length;
      const enHits = (t.match(/\b(the|and|for|with|you|will|experience|requirements|team|work)\b/g) || []).length;
      return enHits > ptHits ? "en" : "pt";
    };

    const scoreWithTokens = (job: { title: string; description: string }, cvTokens: Set<string>) => {
      const jobTokens = normalizeTokens(`${job.title} ${job.title} ${job.description}`);
      if (jobTokens.length === 0) return 0;
      const jobSet = new Set(jobTokens);
      let hits = 0;
      for (const t of jobSet) if (cvTokens.has(t)) hits++;
      const ratio = hits / Math.min(jobSet.size, 120);
      return Math.max(0, Math.min(100, Math.round(ratio * 100)));
    };

    const computeAts = (job: { title: string; description: string }) => {
      if (!hasPt && !hasEn) return { atsScore: null as number | null, atsCvLang: null as "pt" | "en" | null };
      const lang = detectLang(`${job.title} ${job.description}`);
      const ptScore = hasPt ? scoreWithTokens(job, cvPtTokens) : null;
      const enScore = hasEn ? scoreWithTokens(job, cvEnTokens) : null;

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

    const enriched = allItems.map((job) => ({ ...job, ...computeAts(job) }));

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
