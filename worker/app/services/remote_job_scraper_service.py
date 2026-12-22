from __future__ import annotations

import logging
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html import unescape

import httpx

from app.models.contracts import NormalizedJob, ScrapeRequest
from app.services.remote_filter_service import is_strict_remote, matches_salary_and_date

logger = logging.getLogger(__name__)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _parse_dt(value) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        try:
            # epoch seconds or ms
            ts = float(value)
            if ts > 10_000_000_000:
                ts = ts / 1000.0
            return datetime.fromtimestamp(ts, tz=timezone.utc)
        except Exception:
            return None
    v = str(value).strip()
    if not v:
        return None
    if v.isdigit():
        try:
            ts = float(v)
            if ts > 10_000_000_000:
                ts = ts / 1000.0
            return datetime.fromtimestamp(ts, tz=timezone.utc)
        except Exception:
            pass
    try:
        dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        pass
    try:
        dt = parsedate_to_datetime(v)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _strip_html(text: str | None) -> str:
    if not text:
        return ""
    t = unescape(str(text))
    t = re.sub(r"<\s*br\s*/?\s*>", "\n", t, flags=re.I)
    t = re.sub(r"<\s*/\s*p\s*>", "\n\n", t, flags=re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def _salary_period(text: str | None):
    t = (text or "").lower()
    if any(k in t for k in ["hour", "hora", "/h"]):
        return "HOURLY"
    if any(k in t for k in ["year", "ano", "annual"]):
        return "YEARLY"
    if any(k in t for k in ["month", "mês", "mes", "mensal"]):
        return "MONTHLY"
    return None


def _currency(text: str | None):
    t = (text or "").upper()
    for c in ("BRL", "USD", "EUR"):
        if c in t or (c == "BRL" and "R$" in t) or (c == "USD" and "$" in t) or (c == "EUR" and "€" in t):
            return c
    return None


def _norm_source(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_") or "unknown"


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

        site_sets = [
            ["indeed", "linkedin", "glassdoor", "google", "zip_recruiter"],
            ["indeed", "linkedin", "glassdoor", "google"],
        ]
        df = None
        last_err: Exception | None = None
        for sites in site_sets:
            try:
                df = scrape_jobs(
                    site_name=sites,
                    search_term=req.query,
                    location="Brazil",
                    is_remote=True,
                    results_wanted=30,
                    hours_old=req.postedWithinHours or 168,
                    country_indeed="Brazil",
                )
                last_err = None
                break
            except Exception as e:
                last_err = e
                df = None
        if last_err is not None and df is None:
            logger.warning("jobspy scrape failed: %s", last_err)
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
                        source=_norm_source(source_site),
                        sourceUrl=url,
                        company=company,
                        title=title,
                        description=desc[:20000],
                        workMode="REMOTE",
                        salaryMin=int(float(min_amount)) if min_amount not in ("", None) else None,
                        salaryMax=int(float(max_amount)) if max_amount not in ("", None) else None,
                        salaryCurrency=currency,  # type: ignore[arg-type]
                        salaryPeriodicity=_salary_period(str(row.get("interval") or "")),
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
        url = f"https://portal.api.gupy.io/api/job?name={query}&isRemoteWork=true&limit=30"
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
                        postedAt=_parse_dt(it.get("publishedDate") or it.get("createdAt")),
                    )
                )
            except Exception:
                continue
        return jobs


class ProgramathorRemoteProvider(RemoteJobSourceProvider):
    name = "programathor"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # API pública de listagem (Programathor). Filtramos por remoto + query localmente.
        url = "https://programathor.com.br/api/jobs"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("programathor fetch failed: %s", e)
            return []

        items = data if isinstance(data, list) else data.get("data", []) if isinstance(data, dict) else []
        jobs: list[NormalizedJob] = []
        q = (req.query or "").lower().strip()
        for it in items:
            title = str(it.get("title") or it.get("name") or "").strip()
            company = str((it.get("company") or {}).get("name") or it.get("company_name") or "Programathor").strip()
            desc = _strip_html(it.get("description") or it.get("summary") or "")
            slug = str(it.get("slug") or "").strip()
            job_url = str(it.get("url") or it.get("link") or "").strip()
            if not job_url and slug:
                job_url = f"https://programathor.com.br/jobs/{slug}"
            remote = bool(it.get("remote") or it.get("is_remote") or it.get("home_office"))
            loc = str(it.get("location") or it.get("city") or "")
            blob = f"{title} {company} {desc} {loc}".lower()
            if q and q not in blob:
                continue
            if not (title and job_url):
                continue
            if not (remote or is_strict_remote(title, desc, loc, "remote")):
                continue
            if not is_strict_remote(title, desc, loc, "remote" if remote else None):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or slug or "") or None,
                    source="programathor",
                    sourceUrl=job_url,
                    company=company or "Programathor",
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryDisclosed=False,
                    postedAt=_parse_dt(it.get("created_at") or it.get("published_at") or it.get("date")),
                ))
            except Exception:
                continue
        return jobs


class RemotarRemoteProvider(RemoteJobSourceProvider):
    name = "remotar"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # Remotar expõe listagem JSON pública; usamos como fonte BR/remoto.
        url = "https://remotar.com.br/api/jobs"
        try:
            async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("remotar fetch failed: %s", e)
            return []

        items = data if isinstance(data, list) else data.get("jobs") or data.get("data") or []
        jobs: list[NormalizedJob] = []
        q = (req.query or "").lower().strip()
        for it in (items or []):
            title = str(it.get("title") or it.get("name") or "").strip()
            company = str(it.get("company") or it.get("company_name") or "Remotar").strip()
            desc = _strip_html(it.get("description") or it.get("body") or "")
            job_url = str(it.get("url") or it.get("job_url") or it.get("apply_url") or "").strip()
            slug = str(it.get("slug") or "").strip()
            if not job_url and slug:
                job_url = f"https://remotar.com.br/job/{slug}"
            loc = str(it.get("location") or "remote")
            blob = f"{title} {company} {desc} {loc}".lower()
            if q and q not in blob:
                continue
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or slug or "") or None,
                    source="remotar",
                    sourceUrl=job_url,
                    company=company or "Remotar",
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryDisclosed=False,
                    postedAt=_parse_dt(it.get("created_at") or it.get("published_at") or it.get("date")),
                ))
            except Exception:
                continue
        return jobs


class RemotiveRemoteProvider(RemoteJobSourceProvider):
    name = "remotive"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        query = (req.query or "developer").strip()
        url = f"https://remotive.com/api/remote-jobs?search={query.replace(' ', '+')}"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("remotive fetch failed: %s", e)
            return []

        items = data.get("jobs", []) if isinstance(data, dict) else []
        jobs: list[NormalizedJob] = []
        for it in items:
            title = str(it.get("title") or "").strip()
            company = str(it.get("company_name") or "Remotive").strip()
            desc = _strip_html(it.get("description") or "")
            job_url = str(it.get("url") or "").strip()
            loc = str(it.get("candidate_required_location") or "Worldwide")
            if not (title and job_url):
                continue
            # foco BR: aceita se mencionar BR/latam/worldwide/anywhere; mantém remoto estrito
            loc_l = loc.lower()
            if not any(k in loc_l for k in ["brazil", "brasil", "latam", "south america", "worldwide", "anywhere", "global"]):
                # ainda pode ser útil; não descarta só por location, mas exige "remote"
                pass
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            salary_txt = str(it.get("salary") or "")
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or "") or None,
                    source="remotive",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryCurrency=_currency(salary_txt),
                    salaryPeriodicity=_salary_period(salary_txt),
                    salaryDisclosed=bool(salary_txt.strip()),
                    postedAt=_parse_dt(it.get("publication_date")),
                ))
            except Exception:
                continue
        return jobs


class RemoteOkRemoteProvider(RemoteJobSourceProvider):
    name = "remoteok"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        url = "https://remoteok.com/api"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, headers={"accept": "application/json", "user-agent": "VagaOS/1.0"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("remoteok fetch failed: %s", e)
            return []

        items = data if isinstance(data, list) else []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        for it in items:
            if not isinstance(it, dict) or "position" not in it:
                continue
            title = str(it.get("position") or "").strip()
            company = str(it.get("company") or "RemoteOK").strip()
            desc = _strip_html(it.get("description") or "")
            job_url = str(it.get("url") or it.get("apply_url") or "").strip()
            tags = it.get("tags") or []
            loc = " ".join([str(x) for x in tags]) if isinstance(tags, list) else str(tags)
            blob = f"{title} {company} {desc} {loc}".lower()
            if q and q not in blob:
                continue
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or it.get("slug") or "") or None,
                    source="remoteok",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryMin=int(it["salary_min"]) if it.get("salary_min") not in (None, "") else None,
                    salaryMax=int(it["salary_max"]) if it.get("salary_max") not in (None, "") else None,
                    salaryCurrency=_currency(str(it.get("salary") or "")) or ("USD" if it.get("salary_min") or it.get("salary_max") else None),
                    salaryPeriodicity=_salary_period(str(it.get("salary") or "")) or ("YEARLY" if it.get("salary_min") or it.get("salary_max") else None),
                    salaryDisclosed=bool(it.get("salary_min") or it.get("salary_max") or it.get("salary")),
                    postedAt=_parse_dt(it.get("date") or it.get("epoch")),
                ))
            except Exception:
                continue
        return jobs


class HimalayasRemoteProvider(RemoteJobSourceProvider):
    name = "himalayas"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # API pública (lista). Filtra por remoto+query localmente.
        url = "https://himalayas.app/jobs/api?limit=50&offset=0"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("himalayas fetch failed: %s", e)
            return []

        items = data.get("jobs", []) if isinstance(data, dict) else []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        for it in items:
            title = str(it.get("title") or "").strip()
            company = str(it.get("companyName") or it.get("company") or "Himalayas").strip()
            desc = _strip_html(it.get("excerpt") or it.get("description") or "")
            job_url = str(it.get("applicationLink") or it.get("url") or it.get("guid") or "").strip()
            locs = it.get("locationRestrictions") or []
            loc = ", ".join([str(x) for x in locs]) if isinstance(locs, list) else str(locs)
            blob = f"{title} {company} {desc} {loc}".lower()
            if q and q not in blob:
                continue
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or "") or None,
                    source="himalayas",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryMin=int(it["minSalary"]) if it.get("minSalary") not in (None, "") else None,
                    salaryMax=int(it["maxSalary"]) if it.get("maxSalary") not in (None, "") else None,
                    salaryCurrency=_currency(str(it.get("currency") or "")),
                    salaryPeriodicity=_salary_period(str(it.get("salaryUnit") or "")),
                    salaryDisclosed=bool(it.get("minSalary") or it.get("maxSalary")),
                    postedAt=_parse_dt(it.get("pubDate") or it.get("updatedAt")),
                ))
            except Exception:
                continue
        return jobs


class JobicyRemoteProvider(RemoteJobSourceProvider):
    name = "jobicy"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # Feed Jobicy (remoto). Sem auth.
        tag = (req.query or "developer").strip().split()[0]
        url = f"https://jobicy.com/api/v2/remote-jobs?count=50&tag={tag}"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("jobicy fetch failed: %s", e)
            return []

        items = data.get("jobs", []) if isinstance(data, dict) else []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        for it in items:
            title = str(it.get("jobTitle") or "").strip()
            company = str(it.get("companyName") or "Jobicy").strip()
            desc = _strip_html(it.get("jobDescription") or it.get("jobExcerpt") or "")
            job_url = str(it.get("url") or "").strip()
            loc = str(it.get("jobGeo") or "Worldwide")
            blob = f"{title} {company} {desc} {loc} {it.get('jobIndustry','')}".lower()
            if q and q not in blob:
                continue
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or "") or None,
                    source="jobicy",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryMin=int(float(it["annualSalaryMin"])) if it.get("annualSalaryMin") not in (None, "") else None,
                    salaryMax=int(float(it["annualSalaryMax"])) if it.get("annualSalaryMax") not in (None, "") else None,
                    salaryCurrency=_currency(str(it.get("salaryCurrency") or "")),
                    salaryPeriodicity="YEARLY" if (it.get("annualSalaryMin") or it.get("annualSalaryMax")) else None,
                    salaryDisclosed=bool(it.get("annualSalaryMin") or it.get("annualSalaryMax")),
                    postedAt=_parse_dt(it.get("pubDate")),
                ))
            except Exception:
                continue
        return jobs


class WorkingNomadsRemoteProvider(RemoteJobSourceProvider):
    name = "working_nomads"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # Feed público
        url = "https://www.workingnomads.com/api/exposed_jobs/"
        try:
            async with httpx.AsyncClient(timeout=25) as client:
                r = await client.get(url, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("workingnomads fetch failed: %s", e)
            return []

        items = data if isinstance(data, list) else []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        for it in items:
            title = str(it.get("title") or "").strip()
            company = str(it.get("company_name") or "Working Nomads").strip()
            desc = _strip_html(it.get("description") or "")
            job_url = str(it.get("url") or it.get("apply_url") or "").strip()
            loc = str(it.get("location") or "remote")
            blob = f"{title} {company} {desc} {loc} {it.get('category_name','')}".lower()
            if q and q not in blob:
                continue
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("slug") or it.get("id") or "") or None,
                    source="working_nomads",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryDisclosed=False,
                    postedAt=_parse_dt(it.get("pub_date")),
                ))
            except Exception:
                continue
        return jobs


class WeWorkRemotelyRemoteProvider(RemoteJobSourceProvider):
    name = "weworkremotely"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # RSS público (sem auth). Filtra remoto+query localmente.
        url = "https://weworkremotely.com/categories/remote-programming-jobs.rss"
        try:
            async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
                r = await client.get(url, headers={"accept": "application/rss+xml, application/xml"})
                if r.status_code >= 400:
                    return []
                root = ET.fromstring(r.text)
        except Exception as e:
            logger.warning("weworkremotely fetch failed: %s", e)
            return []

        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        for item in root.findall(".//item"):
            title_raw = (item.findtext("title") or "").strip()
            # formato comum: "Company: Title"
            company, title = (title_raw.split(":", 1) + [""])[:2] if ":" in title_raw else ("We Work Remotely", title_raw)
            company = company.strip() or "We Work Remotely"
            title = title.strip() or title_raw
            desc = _strip_html(item.findtext("description") or item.findtext("{http://purl.org/rss/1.0/modules/content/}encoded") or "")
            link = (item.findtext("link") or "").strip()
            guid = (item.findtext("guid") or "").strip() or None
            blob = f"{title} {company} {desc}".lower()
            if q and q not in blob:
                continue
            if not (title and link):
                continue
            if not is_strict_remote(title, desc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=guid,
                    source="weworkremotely",
                    sourceUrl=link,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryDisclosed=False,
                    postedAt=_parse_dt(item.findtext("pubDate")),
                ))
            except Exception:
                continue
        return jobs


class GreenhouseCompanyRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos Greenhouse (por empresa). Configure GREENHOUSE_BOARDS="company1,company2"."""

    name = "greenhouse"

    def _boards(self) -> list[str]:
        raw = os.getenv("GREENHOUSE_BOARDS", "")
        return [b.strip() for b in raw.split(",") if b.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        boards = self._boards()
        if not boards:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20) as client:
            for board in boards[:12]:
                url = f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true"
                try:
                    r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("greenhouse %s failed: %s", board, e)
                    continue
                for it in (data.get("jobs") or []):
                    title = str(it.get("title") or "").strip()
                    company = str(((data.get("meta") or {}).get("name")) or board).strip()
                    desc = _strip_html(it.get("content") or "")
                    job_url = str(it.get("absolute_url") or "").strip()
                    loc = str(((it.get("location") or {}).get("name")) or "")
                    blob = f"{title} {company} {desc} {loc}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not is_strict_remote(title, desc, loc, "remote"):
                        continue
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{board}:{it.get('id')}" if it.get("id") else None,
                            source="greenhouse",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=desc[:20000],
                            workMode="REMOTE",
                            salaryDisclosed=False,
                            postedAt=_parse_dt(it.get("updated_at")),
                        ))
                    except Exception:
                        continue
        return jobs


class LeverCompanyRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos Lever (por empresa). Configure LEVER_COMPANIES="company1,company2"."""

    name = "lever"

    def _companies(self) -> list[str]:
        raw = os.getenv("LEVER_COMPANIES", "")
        return [c.strip() for c in raw.split(",") if c.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        companies = self._companies()
        if not companies:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20) as client:
            for comp in companies[:12]:
                url = f"https://api.lever.co/v0/postings/{comp}?mode=json"
                try:
                    r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("lever %s failed: %s", comp, e)
                    continue
                for it in (data if isinstance(data, list) else []):
                    title = str(it.get("text") or "").strip()
                    company = comp
                    desc = _strip_html(it.get("descriptionPlain") or it.get("description") or "")
                    job_url = str(it.get("hostedUrl") or it.get("applyUrl") or "").strip()
                    loc = str(((it.get("categories") or {}).get("location")) or "")
                    workplace = str(((it.get("workplaceType") or "")))
                    blob = f"{title} {company} {desc} {loc} {workplace}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not is_strict_remote(title, desc, loc, workplace, "remote"):
                        continue
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{comp}:{it.get('id')}" if it.get("id") else None,
                            source="lever",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=desc[:20000],
                            workMode="REMOTE",
                            salaryDisclosed=False,
                            postedAt=_parse_dt(str(it.get("createdAt")) if it.get("createdAt") else None),
                        ))
                    except Exception:
                        continue
        return jobs


class AshbyRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos Ashby. Configure ASHBY_BOARDS="company1,company2"."""

    name = "ashby"

    def _boards(self) -> list[str]:
        raw = os.getenv("ASHBY_BOARDS", "")
        return [b.strip() for b in raw.split(",") if b.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        boards = self._boards()
        if not boards:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20) as client:
            for board in boards[:12]:
                url = f"https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true"
                try:
                    r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("ashby %s failed: %s", board, e)
                    continue
                for it in (data.get("jobs") or []):
                    title = str(it.get("title") or "").strip()
                    company = str(data.get("title") or board).strip()
                    desc = _strip_html(it.get("descriptionPlainText") or it.get("descriptionHtml") or "")
                    job_url = str(it.get("jobUrl") or it.get("applyUrl") or "").strip()
                    loc = str(it.get("location") or "")
                    remote = bool(it.get("isRemote"))
                    workplace = str(it.get("workplaceType") or "")
                    blob = f"{title} {company} {desc} {loc} {workplace}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not (remote or is_strict_remote(title, desc, loc, workplace, "remote")):
                        continue
                    if not is_strict_remote(title, desc, loc, workplace, "remote" if remote else None):
                        continue
                    comp = it.get("compensation") or {}
                    salary = (comp.get("summaryComponents") or [{}])[0] if isinstance(comp.get("summaryComponents"), list) and comp.get("summaryComponents") else {}
                    min_amt = (comp.get("compensationTiers") or [{}])[0].get("min") if isinstance(comp.get("compensationTiers"), list) and comp.get("compensationTiers") else salary.get("minValue")
                    max_amt = (comp.get("compensationTiers") or [{}])[0].get("max") if isinstance(comp.get("compensationTiers"), list) and comp.get("compensationTiers") else salary.get("maxValue")
                    cur = (comp.get("compensationTiers") or [{}])[0].get("currencyCode") if isinstance(comp.get("compensationTiers"), list) and comp.get("compensationTiers") else salary.get("currencyCode")
                    interval = (comp.get("compensationTiers") or [{}])[0].get("interval") if isinstance(comp.get("compensationTiers"), list) and comp.get("compensationTiers") else salary.get("interval")
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{board}:{it.get('id')}" if it.get("id") else None,
                            source="ashby",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=desc[:20000],
                            workMode="REMOTE",
                            salaryMin=int(float(min_amt)) if min_amt not in (None, "") else None,
                            salaryMax=int(float(max_amt)) if max_amt not in (None, "") else None,
                            salaryCurrency=_currency(str(cur or "")),
                            salaryPeriodicity=_salary_period(str(interval or "")),
                            salaryDisclosed=bool(min_amt or max_amt),
                            postedAt=_parse_dt(it.get("publishedAt")),
                        ))
                    except Exception:
                        continue
        return jobs


class WorkableRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos Workable. Configure WORKABLE_ACCOUNTS="company1,company2"."""

    name = "workable"

    def _accounts(self) -> list[str]:
        raw = os.getenv("WORKABLE_ACCOUNTS", "")
        return [c.strip() for c in raw.split(",") if c.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        accounts = self._accounts()
        if not accounts:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20) as client:
            for acc in accounts[:12]:
                url = f"https://apply.workable.com/api/v3/accounts/{acc}/jobs"
                try:
                    r = await client.post(url, json={"query": req.query or "", "location": [], "remote": True}, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        # fallback widget endpoint
                        r = await client.get(f"https://apply.workable.com/api/v1/widget/accounts/{acc}", headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("workable %s failed: %s", acc, e)
                    continue
                items = data.get("results") or data.get("jobs") or []
                for it in items:
                    title = str(it.get("title") or "").strip()
                    company = str(data.get("name") or acc).strip()
                    desc = _strip_html(it.get("description") or "")
                    shortcode = str(it.get("shortcode") or "").strip()
                    job_url = str(it.get("application_url") or it.get("url") or "").strip()
                    if not job_url and shortcode:
                        job_url = f"https://apply.workable.com/{acc}/j/{shortcode}/"
                    loc = str(it.get("location", {}).get("city") if isinstance(it.get("location"), dict) else (it.get("city") or it.get("location") or ""))
                    remote = bool(it.get("remote") or (isinstance(it.get("workplace"), str) and it.get("workplace","" ).lower()=="remote") or it.get("telecommuting"))
                    blob = f"{title} {company} {desc} {loc}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not (remote or is_strict_remote(title, desc, loc, "remote")):
                        continue
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{acc}:{shortcode or it.get('id') or ''}" or None,
                            source="workable",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=desc[:20000],
                            workMode="REMOTE",
                            salaryDisclosed=False,
                            postedAt=_parse_dt(it.get("published_on") or it.get("published") or it.get("created_at")),
                        ))
                    except Exception:
                        continue
        return jobs


class SmartRecruitersRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos SmartRecruiters. Configure SMARTRECRUITERS_COMPANIES="company1,company2"."""

    name = "smartrecruiters"

    def _companies(self) -> list[str]:
        raw = os.getenv("SMARTRECRUITERS_COMPANIES", "")
        return [c.strip() for c in raw.split(",") if c.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        companies = self._companies()
        if not companies:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20) as client:
            for comp in companies[:12]:
                url = f"https://api.smartrecruiters.com/v1/companies/{comp}/postings?limit=100"
                try:
                    r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("smartrecruiters %s failed: %s", comp, e)
                    continue
                for it in (data.get("content") or []):
                    title = str(it.get("name") or "").strip()
                    company = str(((it.get("company") or {}).get("name")) or comp).strip()
                    # detalhes exigem chamada extra; usamos summary/loc
                    desc = _strip_html(it.get("jobAd", {}).get("sections", {}).get("jobDescription", {}).get("text") if isinstance(it.get("jobAd"), dict) else "")
                    loc_obj = it.get("location") or {}
                    loc = str(loc_obj.get("city") or loc_obj.get("country") or loc_obj.get("remote") or "")
                    remote = bool(loc_obj.get("remote"))
                    job_url = f"https://jobs.smartrecruiters.com/{comp}/{it.get('id')}" if it.get("id") else ""
                    blob = f"{title} {company} {desc} {loc}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not (remote or is_strict_remote(title, desc, loc, "remote")):
                        continue
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{comp}:{it.get('id')}" if it.get("id") else None,
                            source="smartrecruiters",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=(desc or f"Vaga remota: {title} - {company}")[:20000],
                            workMode="REMOTE",
                            salaryDisclosed=False,
                            postedAt=_parse_dt(it.get("releasedDate")),
                        ))
                    except Exception:
                        continue
        return jobs


class PersonioRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos Personio. Configure PERSONIO_COMPANIES="company1,company2"."""

    name = "personio"

    def _companies(self) -> list[str]:
        raw = os.getenv("PERSONIO_COMPANIES", "")
        return [c.strip() for c in raw.split(",") if c.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        companies = self._companies()
        if not companies:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
            for comp in companies[:12]:
                url = f"https://{comp}.jobs.personio.de/search.json"
                try:
                    r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        url = f"https://{comp}.jobs.personio.com/search.json"
                        r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("personio %s failed: %s", comp, e)
                    continue
                items = data if isinstance(data, list) else data.get("jobs") or []
                for it in items:
                    title = str(it.get("name") or "").strip()
                    company = comp
                    desc = _strip_html(it.get("description") or "")
                    job_url = str(it.get("url") or (f"https://{comp}.jobs.personio.de/job/{it.get('id')}" if it.get("id") else "")).strip()
                    loc = str(it.get("office") or it.get("location") or "")
                    schedule = str(it.get("schedule") or "")
                    remote = "remote" in f"{loc} {schedule} {desc}".lower() or "home office" in f"{loc} {schedule}".lower()
                    blob = f"{title} {company} {desc} {loc} {it.get('department','')}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not (remote or is_strict_remote(title, desc, loc, "remote")):
                        continue
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{comp}:{it.get('id')}" if it.get("id") else None,
                            source="personio",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=(desc or f"Vaga remota: {title} - {company}")[:20000],
                            workMode="REMOTE",
                            salaryDisclosed=False,
                            postedAt=_parse_dt(it.get("createdAt")),
                        ))
                    except Exception:
                        continue
        return jobs


class BreezyHrRemoteProvider(RemoteJobSourceProvider):
    """Boards públicos BreezyHR. Configure BREEZY_COMPANIES="company1,company2"."""

    name = "breezyhr"

    def _companies(self) -> list[str]:
        raw = os.getenv("BREEZY_COMPANIES", "")
        return [c.strip() for c in raw.split(",") if c.strip()]

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        companies = self._companies()
        if not companies:
            return []
        q = (req.query or "").lower().strip()
        jobs: list[NormalizedJob] = []
        async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
            for comp in companies[:12]:
                url = f"https://{comp}.breezy.hr/json"
                try:
                    r = await client.get(url, headers={"accept": "application/json"})
                    if r.status_code >= 400:
                        continue
                    data = r.json()
                except Exception as e:
                    logger.warning("breezy %s failed: %s", comp, e)
                    continue
                items = data if isinstance(data, list) else []
                for it in items:
                    title = str(it.get("name") or "").strip()
                    company = str(it.get("company_name") or comp).strip()
                    desc = _strip_html(it.get("description") or "")
                    job_url = str(it.get("url") or "").strip()
                    loc_obj = it.get("location") or {}
                    loc = str(loc_obj.get("name") or loc_obj.get("city") or "") if isinstance(loc_obj, dict) else str(loc_obj)
                    remote = bool(loc_obj.get("is_remote")) if isinstance(loc_obj, dict) else False
                    blob = f"{title} {company} {desc} {loc}".lower()
                    if q and q not in blob:
                        continue
                    if not (title and job_url):
                        continue
                    if not (remote or is_strict_remote(title, desc, loc, "remote")):
                        continue
                    try:
                        jobs.append(NormalizedJob(
                            externalId=f"{comp}:{it.get('id') or it.get('friendly_id') or ''}" or None,
                            source="breezyhr",
                            sourceUrl=job_url,
                            company=company,
                            title=title,
                            description=(desc or f"Vaga remota: {title} - {company}")[:20000],
                            workMode="REMOTE",
                            salaryDisclosed=False,
                            postedAt=_parse_dt(it.get("published_date")),
                        ))
                    except Exception:
                        continue
        return jobs


class AdzunaRemoteProvider(RemoteJobSourceProvider):
    """API Adzuna (requer ADZUNA_APP_ID/ADZUNA_APP_KEY)."""

    name = "adzuna"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        app_id = os.getenv("ADZUNA_APP_ID", "").strip()
        app_key = os.getenv("ADZUNA_APP_KEY", "").strip()
        if not (app_id and app_key):
            return []
        params = {
            "app_id": app_id,
            "app_key": app_key,
            "what": req.query or "desenvolvedor remoto",
            "what_or": "remote remoto home office",
            "max_days_old": max(1, int((req.postedWithinHours or 168) / 24)),
            "results_per_page": 30,
            "content-type": "application/json",
        }
        url = "https://api.adzuna.com/v1/api/jobs/br/search/1"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, params=params, headers={"accept": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("adzuna fetch failed: %s", e)
            return []
        jobs: list[NormalizedJob] = []
        for it in (data.get("results") or []):
            title = str(it.get("title") or "").strip()
            company = str(((it.get("company") or {}).get("display_name")) or "Adzuna").strip()
            desc = _strip_html(it.get("description") or "")
            job_url = str(it.get("redirect_url") or "").strip()
            loc = str(((it.get("location") or {}).get("display_name")) or "Brazil")
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or "") or None,
                    source="adzuna",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryMin=int(float(it["salary_min"])) if it.get("salary_min") not in (None, "") else None,
                    salaryMax=int(float(it["salary_max"])) if it.get("salary_max") not in (None, "") else None,
                    salaryCurrency=_currency("BRL"),
                    salaryPeriodicity="YEARLY" if (it.get("salary_min") or it.get("salary_max")) else None,
                    salaryDisclosed=bool(it.get("salary_min") or it.get("salary_max")),
                    postedAt=_parse_dt(it.get("created")),
                ))
            except Exception:
                continue
        return jobs


class JoobleRemoteProvider(RemoteJobSourceProvider):
    """API Jooble (requer JOOBLE_API_KEY)."""

    name = "jooble"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        key = os.getenv("JOOBLE_API_KEY", "").strip()
        if not key:
            return []
        url = f"https://jooble.org/api/{key}"
        body = {"keywords": f"{req.query} remoto", "location": "Brazil", "page": 1}
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.post(url, json=body, headers={"content-type": "application/json"})
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("jooble fetch failed: %s", e)
            return []
        jobs: list[NormalizedJob] = []
        for it in (data.get("jobs") or []):
            title = str(it.get("title") or "").strip()
            company = str(it.get("company") or "Jooble").strip()
            desc = _strip_html(it.get("snippet") or "")
            job_url = str(it.get("link") or "").strip()
            loc = str(it.get("location") or "Brazil")
            if not (title and job_url):
                continue
            if not is_strict_remote(title, desc, loc, "remote"):
                continue
            sal = it.get("salary") or ""
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("id") or "") or None,
                    source="jooble",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryCurrency=_currency(str(sal)),
                    salaryPeriodicity=_salary_period(str(sal)),
                    salaryDisclosed=bool(str(sal).strip()),
                    postedAt=_parse_dt(it.get("updated")),
                ))
            except Exception:
                continue
        return jobs


class JSearchRemoteProvider(RemoteJobSourceProvider):
    """JSearch (RapidAPI, requer JSEARCH_API_KEY)."""

    name = "jsearch"

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        key = os.getenv("JSEARCH_API_KEY", "").strip()
        if not key:
            return []
        params = {"query": f"{req.query} remote Brazil", "page": "1", "num_pages": "1", "remote_jobs_only": "true"}
        url = "https://jsearch.p.rapidapi.com/search"
        headers = {"X-RapidAPI-Key": key, "X-RapidAPI-Host": "jsearch.p.rapidapi.com"}
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.get(url, params=params, headers=headers)
                if r.status_code >= 400:
                    return []
                data = r.json()
        except Exception as e:
            logger.warning("jsearch fetch failed: %s", e)
            return []
        jobs: list[NormalizedJob] = []
        for it in (data.get("data") or []):
            title = str(it.get("job_title") or "").strip()
            company = str(it.get("employer_name") or "JSearch").strip()
            desc = _strip_html(it.get("job_description") or "")
            job_url = str(it.get("job_apply_link") or it.get("job_google_link") or "").strip()
            loc = " ".join([str(x) for x in [it.get("job_city"), it.get("job_country")] if x]) or "Remote"
            remote = bool(it.get("job_is_remote"))
            if not (title and job_url):
                continue
            if not (remote or is_strict_remote(title, desc, loc, "remote")):
                continue
            try:
                jobs.append(NormalizedJob(
                    externalId=str(it.get("job_id") or "") or None,
                    source="jsearch",
                    sourceUrl=job_url,
                    company=company,
                    title=title,
                    description=desc[:20000],
                    workMode="REMOTE",
                    salaryMin=int(float(it["job_min_salary"])) if it.get("job_min_salary") not in (None, "") else None,
                    salaryMax=int(float(it["job_max_salary"])) if it.get("job_max_salary") not in (None, "") else None,
                    salaryCurrency=_currency(str(it.get("job_salary_currency") or "")),
                    salaryPeriodicity=_salary_period(str(it.get("job_salary_period") or "")),
                    salaryDisclosed=bool(it.get("job_min_salary") or it.get("job_max_salary")),
                    postedAt=_parse_dt(it.get("job_posted_at_datetime_utc")),
                ))
            except Exception:
                continue
        return jobs


class RemoteJobScraperService:
    def __init__(self, providers: list[RemoteJobSourceProvider]):
        self.providers = providers
        self._cache: dict[str, tuple[float, list[NormalizedJob]]] = {}
        self._metrics: dict[str, dict[str, float | int | str | None]] = {}
        self._last_calls: dict[str, float] = {}

    def metrics(self) -> dict:
        return {
            "providers": {p.name: self._metrics.get(p.name, {}) for p in self.providers},
            "cacheEntries": len(self._cache),
        }

    def _cache_key(self, req: ScrapeRequest) -> str:
        return "|".join([
            (req.query or "").lower().strip(),
            str(req.postedWithinHours or ""),
            str(req.minSalary or ""),
            str(req.maxSalary or ""),
            str(req.currency or ""),
            str(req.periodicity or ""),
        ])

    async def search(self, req: ScrapeRequest) -> list[NormalizedJob]:
        # Ponto 4: cache curto + rate-limit por fonte
        ttl = int(os.getenv("SCRAPE_CACHE_TTL_SECONDS", "300"))
        min_interval = int(os.getenv("SCRAPE_MIN_INTERVAL_SECONDS", "30"))
        now = _utcnow().timestamp()
        key = self._cache_key(req)
        cached = self._cache.get(key)
        if cached and (now - cached[0]) < ttl:
            return cached[1]

        all_jobs: list[NormalizedJob] = []
        for p in self.providers:
            try:
                last = self._last_calls.get(p.name, 0.0)
                if (now - last) < min_interval:
                    # rate-limited: reaproveita métrica anterior, não chama
                    self._metrics.setdefault(p.name, {})["rateLimited"] = int(self._metrics.get(p.name, {}).get("rateLimited", 0)) + 1
                    continue
                self._last_calls[p.name] = now
                jobs = await p.search(req)
                all_jobs.extend(jobs)
                self._metrics[p.name] = {
                    "lastOkAt": _utcnow().isoformat(),
                    "lastCount": len(jobs),
                    "lastError": None,
                    "failures": int(self._metrics.get(p.name, {}).get("failures", 0)),
                    "rateLimited": int(self._metrics.get(p.name, {}).get("rateLimited", 0)),
                }
            except Exception as e:
                logger.warning("provider %s failed: %s", p.name, e)
                self._metrics[p.name] = {
                    "lastOkAt": self._metrics.get(p.name, {}).get("lastOkAt"),
                    "lastCount": 0,
                    "lastError": str(e)[:300],
                    "failures": int(self._metrics.get(p.name, {}).get("failures", 0)) + 1,
                    "rateLimited": int(self._metrics.get(p.name, {}).get("rateLimited", 0)),
                }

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

        # se rate-limit deixou tudo vazio mas há cache antigo, serve cache antigo
        if not result and cached:
            return cached[1]
        if result:
            self._cache[key] = (now, result)
        return result

    async def scheduled_run(self) -> dict:
        """Ponto 4: roda scraping para múltiplas queries configuradas (aquecimento de cache)."""
        raw = os.getenv("SCRAPE_QUERIES", "desenvolvedor remoto,php,laravel,react,nextjs,nodejs,python")
        queries = [q.strip() for q in raw.split(",") if q.strip()]
        total = 0
        for q in queries[:10]:
            req = ScrapeRequest(query=q, workMode="REMOTE", includeUndisclosedSalary=True, sort="recent", postedWithinHours=168)
            jobs = await self.search(req)
            total += len(jobs)
        return {"queries": len(queries[:10]), "jobs": total, "at": _utcnow().isoformat()}
