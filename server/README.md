# Server

This is the AI planner backend for Illustrator Helper.

## Run

```bash
uv sync
uv run uvicorn illustrator_helper_server.main:app --app-dir src --reload
```

Default address:

- `http://127.0.0.1:8000`

## Provider modes

`ILLUSTRATOR_HELPER_AI_PROVIDER` supports:

- `auto`
- `stub`
- `codex`

Recommended default:

- Use `auto`
- If Codex auth is available, the server resolves to `codex`
- If Codex auth is missing, the server falls back to `stub`

## Codex settings

- `ILLUSTRATOR_HELPER_CODEX_AUTH_PATH`
  - Optional override for Codex auth file
  - Default: `~/.codex/auth.json`
- `ILLUSTRATOR_HELPER_CODEX_MODEL`
  - Default: `gpt-5.5`
- `ILLUSTRATOR_HELPER_CODEX_API_URL`
  - Default: `https://chatgpt.com/backend-api/codex/responses`

## Health check

Open:

- `http://127.0.0.1:8000/health`

It returns:

- `requested_provider`
- `resolved_provider`
- `codex_auth_ready`

This makes it easy to verify whether the server is currently using `stub` or `codex`.
