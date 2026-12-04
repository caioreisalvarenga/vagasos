from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator


class Currency(str, Enum):
    BRL = "BRL"
    USD = "USD"
    EUR = "EUR"


class Periodicity(str, Enum):
    MONTHLY = "MONTHLY"
    HOURLY = "HOURLY"
    YEARLY = "YEARLY"


class RemoteJobFilter(BaseModel):
    workMode: Literal["REMOTE"] = "REMOTE"
    minSalary: int | None = Field(default=None, ge=0)
    maxSalary: int | None = Field(default=None, ge=0)
    currency: Currency | None = None
    periodicity: Periodicity | None = None
    includeUndisclosedSalary: bool = True
    postedWithinHours: int | None = Field(default=None, gt=0)
    postedAfter: datetime | None = None
    postedBefore: datetime | None = None
    sort: Literal["recent", "atsCompatibility"] = "recent"
    query: str = Field(min_length=1, max_length=200)

    @field_validator("maxSalary")
    @classmethod
    def validate_range(cls, v, info):
        min_s = info.data.get("minSalary")
        if v is not None and min_s is not None and min_s > v:
            raise ValueError("minSalary cannot be greater than maxSalary")
        return v


class NormalizedJob(BaseModel):
    externalId: str | None = None
    source: str
    sourceUrl: HttpUrl
    company: str
    title: str
    description: str
    workMode: Literal["REMOTE"] = "REMOTE"
    salaryMin: int | None = None
    salaryMax: int | None = None
    salaryCurrency: Currency | None = None
    salaryPeriodicity: Periodicity | None = None
    salaryDisclosed: bool = False
    postedAt: datetime | None = None


class ScrapeRequest(RemoteJobFilter):
    pass


class ScrapeResponse(BaseModel):
    jobs: list[NormalizedJob]


class AtsPdfRequest(BaseModel):
    userId: str
    jobId: str
    job: dict
    baseResume: str = Field(min_length=50)
    skills: list[str] = Field(default_factory=list)


class AtsResult(BaseModel):
    score: int = Field(ge=0, le=100)
    matchedKeywords: list[str]
    missingKeywords: list[str]
    improvements: list[str]
    tailoredResume: str
