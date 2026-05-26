from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from illustrator_helper_server.config import codex_auth_looks_ready, load_config
from illustrator_helper_server.formula_renderer import render_formula_svg
from illustrator_helper_server.models import FormulaRenderRequest, FormulaRenderResponse, PlannerRequest, PlannerResponse
from illustrator_helper_server.providers import CodexPlannerProvider, StubPlannerProvider
from illustrator_helper_server.providers.base import AiPlannerProvider
from illustrator_helper_server.providers.codex_provider import CodexUnavailable


def create_app() -> FastAPI:
    app = FastAPI(title="Illustrator Helper Server", version="0.1.0")
    config = load_config()
    provider, resolved_provider_name = create_provider(config)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health() -> dict[str, str | bool]:
        return {
            "status": "ok",
            "requested_provider": config.ai_provider,
            "resolved_provider": resolved_provider_name,
            "codex_auth_ready": codex_auth_looks_ready(config),
        }

    @app.post("/api/plan", response_model=PlannerResponse)
    def plan(request: PlannerRequest) -> PlannerResponse:
        try:
            return provider.plan(request)
        except CodexUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/formula/render", response_model=FormulaRenderResponse)
    def render_formula(request: FormulaRenderRequest) -> FormulaRenderResponse:
        try:
            result = render_formula_svg(
                latex=request.latex,
                style=request.style,
                font_size=request.font_size,
                padding_px=request.padding_px,
            )
            return FormulaRenderResponse(**result)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    return app


def create_provider(config) -> tuple[AiPlannerProvider, str]:
    name = config.ai_provider.strip().lower()
    if name == "codex":
        return CodexPlannerProvider(config), "codex"
    if name == "stub":
        return StubPlannerProvider(), "stub"
    if name == "auto":
        if codex_auth_looks_ready(config):
            return CodexPlannerProvider(config), "codex"
        return StubPlannerProvider(), "stub"
    return StubPlannerProvider(), "stub"


app = create_app()
