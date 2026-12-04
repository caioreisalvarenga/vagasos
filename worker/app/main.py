from fastapi import FastAPI

from app.controllers.routes import router

app = FastAPI(title="VagaOS Worker", version="0.1.0")
app.include_router(router)
