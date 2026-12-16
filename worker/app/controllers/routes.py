from __future__ import annotations

import os

from fastapi import APIRouter, Header, HTTPException

from app.models.contracts import AtsPdfRequest, ScrapeRequest, ScrapeResponse
from app.services.ats_analyzer_service import AtsAnalyzerService
from app.services.pdf_generator_service import PdfGeneratorService
from app.services.remote_job_scraper_service import (
    GupyRemoteProvider,
    JobSpyRemoteProvider,
    RemoteJobScraperService,
)

router = APIRouter()
scraper = RemoteJobScraperService([GupyRemoteProvider(), JobSpyRemoteProvider()])
ats = AtsAnalyzerService()
pdf = PdfGeneratorService()


def _check_internal(token: str | None) -> None:
    expected = os.getenv("WORKER_INTERNAL_TOKEN")
    if not expected or token != expected:
        raise HTTPException(status_code=401, detail="Unauthorized worker call")


@router.get("/healthz")
async def healthz():
    return {"ok": True}


@router.get("/readyz")
async def readyz():
    return {"ready": True}


@router.post("/scrape-remote", response_model=ScrapeResponse)
async def scrape_remote(req: ScrapeRequest, x_internal_token: str | None = Header(default=None)):
    _check_internal(x_internal_token)
    jobs = await scraper.search(req)
    return ScrapeResponse(jobs=jobs)


@router.post("/ats-pdf")
async def ats_pdf(req: AtsPdfRequest, x_internal_token: str | None = Header(default=None)):
    _check_internal(x_internal_token)
    result = ats.analyze_and_tailor(base_resume=req.baseResume, skills=req.skills, job=req.job)
    file_path, file_name = pdf.generate(
        user_id=req.userId,
        job_id=req.jobId,
        content=result.tailoredResume,
        job_title=req.job.get("title", "Vaga"),
        company=req.job.get("company", "Empresa"),
    )
    return {**result.model_dump(), "filePath": file_path, "fileName": file_name, "model": ats.model}


@router.post("/apply")
async def apply_job(x_internal_token: str | None = Header(default=None)):
    _check_internal(x_internal_token)
    # Serviço de automação existe (browser_application_service.py), mas o fluxo assistido
    # ainda não está exposto como produto. Endpoint explícito para evitar feature órfã silenciosa.
    raise HTTPException(status_code=501, detail="Automação assistida de candidatura ainda não habilitada")
