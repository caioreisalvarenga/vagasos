import asyncio
import logging
import os

from fastapi import FastAPI

from app.controllers.routes import router, scraper

app = FastAPI(title="VagaOS Worker", version="0.1.0")
app.include_router(router)
logger = logging.getLogger(__name__)


async def _scheduled_scrape_loop() -> None:
    enabled = os.getenv("SCRAPE_SCHEDULE_ENABLED", "false").lower() == "true"
    if not enabled:
        return
    interval = max(5, int(os.getenv("SCRAPE_INTERVAL_MINUTES", "60")))
    # pequeno atraso inicial para não competir com boot
    await asyncio.sleep(15)
    while True:
        try:
            result = await scraper.scheduled_run()
            logger.info("scheduled scrape done: %s", result)
        except Exception as e:
            logger.warning("scheduled scrape failed: %s", e)
        await asyncio.sleep(interval * 60)


@app.on_event("startup")
async def _startup_schedule() -> None:
    if os.getenv("SCRAPE_SCHEDULE_ENABLED", "false").lower() == "true":
        asyncio.create_task(_scheduled_scrape_loop())
