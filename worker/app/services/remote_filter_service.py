from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

from app.models.contracts import NormalizedJob, RemoteJobFilter

REMOTE_POSITIVE = [
    "remoto",
    "remote",
    "home office",
    "home-office",
    "anywhere",
    "100% remoto",
    "trabalho remoto",
    "work from home",
    "fully remote",
]
REMOTE_NEGATIVE = [
    "presencial",
    "híbrido",
    "hibrido",
    "hybrid",
    "on-site",
    "onsite",
    "no escritório",
    "no escritorio",
]


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def is_strict_remote(*fields: str | None) -> bool:
    blob = _norm(" ".join([f for f in fields if f]))
    if not blob:
        return False
    has_negative = any(term in blob for term in REMOTE_NEGATIVE)
    has_positive = any(term in blob for term in REMOTE_POSITIVE)
    if has_negative:
        return False
    return has_positive


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def matches_salary_and_date(job: NormalizedJob, f: RemoteJobFilter) -> bool:
    if f.currency and job.salaryCurrency and f.currency != job.salaryCurrency:
        return False
    if f.periodicity and job.salaryPeriodicity and f.periodicity != job.salaryPeriodicity:
        return False

    disclosed = bool(job.salaryDisclosed and (job.salaryMin is not None or job.salaryMax is not None))
    if not disclosed:
        return f.includeUndisclosedSalary

    if f.minSalary is not None:
        job_max = job.salaryMax if job.salaryMax is not None else job.salaryMin
        if job_max is not None and job_max < f.minSalary:
            return False
    if f.maxSalary is not None:
        job_min = job.salaryMin if job.salaryMin is not None else job.salaryMax
        if job_min is not None and job_min > f.maxSalary:
            return False

    job_posted = _as_utc(job.postedAt)
    now = datetime.now(timezone.utc)
    posted_after = _as_utc(f.postedAfter)
    if f.postedWithinHours:
        posted_after = now - timedelta(hours=f.postedWithinHours)
    posted_before = _as_utc(f.postedBefore)

    if posted_after and job_posted and job_posted < posted_after:
        return False
    if posted_before and job_posted and job_posted > posted_before:
        return False
    return True
