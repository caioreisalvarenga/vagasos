from __future__ import annotations

import logging
from datetime import datetime, timezone

import httpx

from app.models.contracts import NormalizedJob, ScrapeRequest
from app.services.remote_filter_service import is_strict_remote, matches_salary_and_date

logger = logging.getLogger(__name__)


class RemoteJobSourceProvider:
    name: str = "base"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        raise NotImplementedError


class JobSpyRemoteProvider(RemoteJobSourceProvider):
    name = "jobspy"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        try:
            from jobspy import scrape_jobs  # type: ignore
        except Exception as e:
            logger.warning("jobspy unavailable: %s", e)
            return []

        try:
            df = scrape_jobs(
                site_name=["indeed", "linkedin", "glassdoor", "google"],
                search_term=req.query,
                location="Brazil",
                is_remote=True,
                results_wanted=25,
                hours_old=req.postedWithinHours or 168,
                country_indeed="Brazil",
            )
        except Exception as e:
            logger.warning("jobspy scrape failed: %s", e)
            return []

        jobs: list[NormalizedJob] = []
        if df is None:
            return jobs

        for _, row in df.fillna("").iterrows():
            title = str(row.get("title", "")).strip()
            company = str(row.get("company", "")).strip()
            desc = str(row.get("description", "")).strip()
            url = str(row.get("job_url", "")).strip()
            loc = str(row.get("location", "")).strip()
            if not (title and company and url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue

            posted_at = None
            posted = row.get("date_posted")
            if posted:
                try:
                    posted_at = datetime.fromisoformat(str(posted))
                    if posted_at.tzinfo is None:
                        posted_at = posted_at.replace(tzinfo=timezone.utc)
                except Exception:
                    posted_at = None

            min_amount = row.get("min_amount")
            max_amount = row.get("max_amount")
            currency = str(row.get("currency") or "").upper().strip() or None
            if currency not in {"BRL", "USD", "EUR"}:
                currency = None

            source_site = str(row.get("site") or "jobspy").strip().lower().replace(" ", "_")
            try:
                jobs.append(
                    NormalizedJob(
                        externalId=str(row.get("id") or "") or None,
                        source=source_site,
                        sourceUrl=url,
                        company=company,
                        title=title,
                        description=desc[:20000],
                        workMode="REMOTE",
                        salaryMin=int(float(min_amount)) if min_amount not in ("", None) else None,
                        salaryMax=int(float(max_amount)) if max_amount not in ("", None) else None,
                        salaryCurrency=currency,  # type: ignore[arg-type]
                        salaryPeriodicity=None,
                        salaryDisclosed=bool(min_amount or max_amount),
                        postedAt=posted_at,
                    )
                )
            except Exception:
                continue
        return jobs


class GupyRemoteProvider(RemoteJobSourceProvider):
    name = "gupy"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        query = req.query.replace(" ", "%20")
        url = f"https://portal.api.gupy.io/api/job?name={query}&isRemoteWork=true&limit=20"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("gupy fetch failed: %s", e)
            return []

        items = data.get("data", []) if isinstance(data, dict) else []
        jobs: list[NormalizedJob] = []
        for it in items:
            title = str(it.get("name", "")).strip()
            company = str(((it.get("careerPage") or {}).get("name")) or "Gupy").strip()
            desc = str(it.get("description", "")).strip()
            job_url = str(it.get("jobUrl") or it.get("url") or "").strip()
            is_remote = bool(it.get("isRemoteWork"))
            if not (title and job_url and is_remote):
                continue
            if not is_strict_remote(title, desc, "remote"):
                continue
            try:
                jobs.append(
                    NormalizedJob(
                        externalId=str(it.get("id") or "") or None,
                        source="gupy",
                        sourceUrl=job_url,
                        company=company,
                        title=title,
                        description=desc[:20000],
                        workMode="REMOTE",
                        salaryDisclosed=False,
                    )
                )
            except Exception:
                continue
        return jobs


class RemoteJobScraperService:
    def __init__(self, providers: list[RemoteJobSourceProvider]):
        self.providers = providers

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        all_jobs: list[NormalizedJob] = []
        for p in self.providers:
            try:
                jobs = await p.search(req)
                all_jobs.extend(jobs)
            except Exception as e:
                logger.warning("provider %s failed: %s", p.name, e)

        dedup: dict[str, NormalizedJob] = {}
        for j in all_jobs:
            if j.workMode != "REMOTE":
                continue
            if not is_strict_remote(j.title, j.description, "remote"):
                continue
            if not matches_salary_and_date(j, req):
                continue
            dedup[str(j.sourceUrl)] = j

        result = list(dedup.values())
        result.sort(key=lambda x: x.postedAt or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        return result
