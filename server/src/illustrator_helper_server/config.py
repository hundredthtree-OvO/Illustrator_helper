from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path


DEFAULT_CODEX_API_URL = "https://chatgpt.com/backend-api/codex/responses"
DEFAULT_CODEX_MODEL = "gpt-5.5"
DEFAULT_AI_PROVIDER = "auto"


@dataclass(frozen=True)
class ServerConfig:
    ai_provider: str = DEFAULT_AI_PROVIDER
    codex_auth_path: Path = Path.home() / ".codex" / "auth.json"
    codex_api_url: str = DEFAULT_CODEX_API_URL
    codex_model: str = DEFAULT_CODEX_MODEL
    codex_timeout_seconds: int = 120


def load_config() -> ServerConfig:
    auth_override = os.environ.get("ILLUSTRATOR_HELPER_CODEX_AUTH_PATH", "").strip()
    return ServerConfig(
        ai_provider=os.environ.get("ILLUSTRATOR_HELPER_AI_PROVIDER", DEFAULT_AI_PROVIDER).strip() or DEFAULT_AI_PROVIDER,
        codex_auth_path=Path(auth_override) if auth_override else Path.home() / ".codex" / "auth.json",
        codex_api_url=os.environ.get("ILLUSTRATOR_HELPER_CODEX_API_URL", DEFAULT_CODEX_API_URL).strip()
        or DEFAULT_CODEX_API_URL,
        codex_model=os.environ.get("ILLUSTRATOR_HELPER_CODEX_MODEL", DEFAULT_CODEX_MODEL).strip()
        or DEFAULT_CODEX_MODEL,
        codex_timeout_seconds=int(os.environ.get("ILLUSTRATOR_HELPER_CODEX_TIMEOUT_SECONDS", "120")),
    )


def codex_auth_looks_ready(config: ServerConfig) -> bool:
    try:
        if not config.codex_auth_path.exists():
            return False
        raw = config.codex_auth_path.read_text(encoding="utf-8")
    except OSError:
        return False

    try:
        data = json.loads(raw)
    except ValueError:
        return False

    tokens = data.get("tokens") or {}
    return bool(tokens.get("access_token"))
