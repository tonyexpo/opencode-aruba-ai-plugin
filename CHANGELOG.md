# Changelog

## 0.1.0

First release.

- Aruba AI integration: sign in with Client ID + Client Secret (OAuth2 `client_credentials`), no browser step.
- Token stored as an OpenCode OAuth credential and refreshed before it expires, based on `expires_in`.
- OpenAI-compatible provider on `https://apiaruba.it/aiplatform/v1`.
- Models discovered from `GET /v1/models`: only `mode: "chat"` models are offered, limits taken from `max_input_tokens` / `max_output_tokens` when reported.
- Models rediscovered on sign-in, sign-out and account switch; startup waits up to 8 s for the first list.
- Options: `tokenURL`, `baseURL`, `context`, `output`, per-model `models` overrides.
- `scripts/probe.mjs` to check credentials and models outside OpenCode.
- Diagnostics in `~/.local/state/opencode/aruba-ai.log`, never containing tokens or secrets.
