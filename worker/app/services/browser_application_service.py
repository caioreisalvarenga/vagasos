from __future__ import annotations

import random
from pathlib import Path

from playwright.async_api import async_playwright


class BrowserApplicationService:
    def __init__(self, base_profiles_dir: str = "/data/profiles"):
        self.base = Path(base_profiles_dir)

    async def apply_assisted(self, *, user_id: str, job_url: str, resume_path: str, approved_submit: bool) -> dict:
        profile_dir = self.base / f"user_{user_id}"
        profile_dir.mkdir(parents=True, exist_ok=True)

        async with async_playwright() as p:
            context = await p.chromium.launch_persistent_context(
                user_data_dir=str(profile_dir),
                headless=True,
                viewport={"width": 1280, "height": 800},
            )
            page = context.pages[0] if context.pages else await context.new_page()
            try:
                await page.goto(job_url, wait_until="domcontentloaded", timeout=45000)
                await page.wait_for_timeout(random.randint(800, 1800))

                content = (await page.content()).lower()
                if any(k in content for k in ["captcha", "recaptcha", "hcaptcha", "verifique que você é humano"]):
                    return {"status": "NEEDS_USER_ACTION", "reason": "CAPTCHA detectado"}
                if "gupy" in job_url and any(k in content for k in ["teste", "assessment", "questionário comportamental"]):
                    return {"status": "NEEDS_USER_ACTION", "reason": "Teste comportamental Gupy detectado"}

                file_input = page.locator('input[type="file"]')
                if await file_input.count() > 0:
                    await file_input.first.set_input_files(resume_path)
                    await page.wait_for_timeout(random.randint(700, 1500))

                if not approved_submit:
                    return {
                        "status": "NEEDS_USER_ACTION",
                        "reason": "Aguardando aprovação explícita do usuário para submeter"
                    }

                submit = page.locator('button[type="submit"], button:has-text("Enviar"), button:has-text("Candidatar")')
                if await submit.count() == 0:
                    return {"status": "NEEDS_USER_ACTION", "reason": "Botão de submissão não mapeado"}

                await submit.first.click(delay=random.randint(80, 180))
                await page.wait_for_timeout(random.randint(1200, 2500))
                return {"status": "APPLIED", "reason": "Submissão enviada (assistida)"}
            finally:
                await context.close()
