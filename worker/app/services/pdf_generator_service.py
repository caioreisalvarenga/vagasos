from __future__ import annotations

import os
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape
from weasyprint import HTML

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "templates"
OUTPUT_DIR = Path(os.getenv("PDF_OUTPUT_DIR", "/data/pdfs"))
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


class PdfGeneratorService:
    def generate(self, *, user_id: str, job_id: str, content: str, job_title: str, company: str) -> tuple[str, str]:
        user_dir = OUTPUT_DIR / f"user_{user_id}" / f"job_{job_id}"
        user_dir.mkdir(parents=True, exist_ok=True)
        file_name = "resume-ats.pdf"
        file_path = user_dir / file_name
        template = env.get_template("resume_ats.html")
        html = template.render(content=content, job_title=job_title, company=company)
        HTML(string=html, base_url=str(TEMPLATES_DIR)).write_pdf(str(file_path))
        return str(file_path), file_name
