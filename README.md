# opencode-aruba-ai-plugin

**English** · [Italiano](README.it.md)

An [OpenCode](https://opencode.ai) plugin that adds **Aruba Cloud AI** (the Aruba AI Models platform) as a model provider.

Aruba does not issue a static API key for its AI platform: you get a **Client ID** and a **Client Secret**, exchange them for a short-lived token, and send that token with every request. This plugin does the exchange for you, keeps the token fresh and lists the models your account can use, so Aruba works in OpenCode like any other provider.

- **Sign in once** with Client ID and Client Secret, from `/connect` or `opencode auth login`.
- **No token handling**: the plugin requests an OAuth2 token (`client_credentials`), OpenCode sends it as `Authorization: Bearer` and asks the plugin for a new one a few minutes before it expires.
- **Models come from Aruba**: the list is read from `GET /v1/models`, so new models show up without updating the plugin. Only chat models are offered.
- **No hardcoded model data**: context and output limits come from Aruba when it reports them, otherwise from defaults you can change.

## Requirements

- OpenCode **2.4.4** or later (the v2 plugin API).
- An Aruba Cloud account with access to the AI Models platform and a **Client ID / Client Secret** pair. You create them in the Aruba Cloud Management Platform; see Aruba's [AI Models](https://www.cloud.it/ai-stack/ai-models/) page and the [API documentation](https://arubacloud.github.io/api/it/docs/documents/aimodels/ai-models-catalog-api).

## Install

### From Git (recommended)

```sh
opencode plugin add 'git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git'
```

This adds the plugin to your global configuration. There is no build step: OpenCode loads `index.ts` directly, and the plugin has no runtime dependencies.

### From a local folder

Useful if you want to read or change the code first:

```sh
git clone https://github.com/tonyexpo/opencode-aruba-ai-plugin.git ~/opencode-aruba-ai-plugin
```

Then add the **folder** (not `index.ts`) to `~/.config/opencode/opencode.json`:

```json
{
  "$schema": "https://opencode.ai/v2/config.json",
  "plugins": ["/home/you/opencode-aruba-ai-plugin"]
}
```

and reload:

```sh
opencode reload
opencode plugin list
```

```
ID        VERSION  SOURCE
aruba-ai  local    /home/you/opencode-aruba-ai-plugin
```

OpenCode watches the folder, so edits to `index.ts` are picked up without restarting.

If `opencode plugin list` prints `No plugins found`, run it again after a few seconds. The first time OpenCode works in a folder, or after `index.ts` changes, it reloads the plugin, and the command can answer before loading has finished.

## Sign in

**In the terminal UI:** type `/connect`, pick **Aruba AI**, then **Client ID + Client Secret**, and fill in the two fields.

**From the command line:**

```sh
opencode auth login
```

Choose **Aruba AI** → **Client ID + Client Secret** and paste your credentials.

The plugin requests a token right away, so wrong credentials fail at sign-in instead of at your first prompt. No browser window is involved.

Check the connection:

```sh
opencode auth list
```

```
Aruba AI    Aruba AI (ak_xxxxxxxxxxxxxxxx)    stored
```

> **Recording your screen?** OpenCode's sign-in form does not mask what you type, so the Client Secret is visible while you paste it. Blur that step.

## Use it

List the Aruba models:

```sh
opencode models | grep aruba-ai
```

```
aruba-ai/DeepSeek-R1-Distill-Qwen-32B
aruba-ai/Gemma-4-31B-IT-NVFP4
aruba-ai/gpt-oss-120b
aruba-ai/gpt-oss-20b
aruba-ai/Qwen3-Coder-30B-A3B-Instruct
...
```

The list depends on your account and on Aruba's catalog at the time you run it.

Pick one in the terminal UI with `/models`, or run a single prompt:

```sh
opencode run -m aruba-ai/Qwen3-Coder-30B-A3B-Instruct "Explain what this repository does"
```

To make an Aruba model your default, set `model` in `~/.config/opencode/opencode.json`:

```json
{
  "$schema": "https://opencode.ai/v2/config.json",
  "model": "aruba-ai/Qwen3-Coder-30B-A3B-Instruct",
  "plugins": ["git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git"]
}
```

## How it works

```
 sign-in            Client ID + Client Secret
    │
    ▼
 plugin ──POST client_credentials──▶ mylogin.aruba.it (Keycloak)
    │                                   │
    │◀──────── access_token, expires_in ┘
    ▼
 OpenCode credential store  (token + expiry; Client ID in metadata,
    │                        Client Secret in the OAuth refresh field)
    │
    ├─ each request ──Authorization: Bearer <token>──▶ apiaruba.it/aiplatform/v1
    │
    └─ token expiring in < 5 min ──▶ plugin.refresh() ──▶ new token
```

- **Token:** the expiry comes from `expires_in` in Aruba's response, not from a fixed hour. OpenCode refreshes the token five minutes before it expires, using the stored Client ID and Client Secret, since the `client_credentials` grant has no refresh token.
- **Models:** at startup, after every sign-in and after an account switch, the plugin calls `GET /v1/models`. Aruba tags each model with `mode` (`chat`, `embedding`, `image_generation`, `image_edit`): only `chat` models are offered. At startup OpenCode waits up to 8 seconds for this list, so the first prompt in a new folder already sees the models. If Aruba answers later, the models appear as soon as the list arrives.
- **Limits:** context and output come from `max_input_tokens` / `max_output_tokens` when Aruba reports them. Otherwise the defaults are 128k context and 16k output. An output limit as large as the whole context is ignored, because it would leave no room for the prompt.
- **Requests:** chat goes through OpenCode's OpenAI-compatible provider to `https://apiaruba.it/aiplatform/v1`.

## Options

Pass options with the plugin entry. Every option is optional.

```json
{
  "$schema": "https://opencode.ai/v2/config.json",
  "plugins": [
    {
      "package": "git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git",
      "options": {
        "context": 131072,
        "output": 8192,
        "models": {
          "Qwen3-Coder-30B-A3B-Instruct": { "name": "Qwen3 Coder 30B", "context": 262144 },
          "Mistral-Small-3.2-24B-Instruct-2506": { "input": ["text", "image"] },
          "Qwen3Guard-Gen-8B": { "disabled": true }
        }
      }
    }
  ]
}
```

| Option | Default | Purpose |
|---|---|---|
| `tokenURL` | `https://mylogin.aruba.it/auth/realms/cmp-new-apikey-ai/protocol/openid-connect/token` | Token endpoint |
| `baseURL` | `https://apiaruba.it/aiplatform/v1` | OpenAI-compatible endpoint |
| `context` | `128000` | Context window when Aruba does not report one |
| `output` | `16384` | Max output tokens when Aruba does not report one |
| `models` | — | Per-model settings, keyed by the model id as Aruba lists it |

Per-model settings:

| Key | Purpose |
|---|---|
| `name` | Display name in the model picker |
| `context` | Context window, overrides what Aruba reports |
| `output` | Max output tokens |
| `tools` | `false` for models that do not support tool calling (default `true`) |
| `input` | Input kinds, e.g. `["text", "image"]` for vision models (default `["text"]`) |
| `disabled` | `true` hides the model |

Listing a non-chat model in `models` makes it visible anyway.

## Troubleshooting

**Check your credentials outside OpenCode.** From the plugin folder:

```sh
node scripts/probe.mjs --out models.json
```

```
Client ID: ak_xxxxxxxxxxxxxxxx
Client secret (hidden):

1) Token: POST https://mylogin.aruba.it/auth/realms/cmp-new-apikey-ai/protocol/openid-connect/token
   OK  token_type=Bearer  expires_in=...s  scope=...

2) Models: GET https://apiaruba.it/aiplatform/v1/models
   OK  18 models
   - bge-m3  [embedding]
   - DeepSeek-R1-Distill-Qwen-32B  [chat]
   ...
```

The script asks for Client ID and Client Secret (the secret is not echoed), or reads `ARUBA_CLIENT_ID` and `ARUBA_CLIENT_SECRET`. It never prints the secret or the token.

**Read the plugin log:** `~/.local/state/opencode/aruba-ai.log` (or `$XDG_STATE_HOME/opencode/aruba-ai.log`). It records the models found and any token or `/models` error. Tokens and secrets are never written.

| Symptom | Likely cause |
|---|---|
| `token request failed (401) invalid_client: Invalid client or Invalid client credentials` | Wrong Client ID or Client Secret |
| Aruba AI connected but no models | `/models` failed: see the log for the HTTP status |
| `Model unavailable: aruba-ai/...` | Model id typo, or the model was removed from Aruba's catalog: check `opencode models` |
| `configured plugin path must be a directory` | `plugins` points to `index.ts` instead of its folder |

**Sign out:**

```sh
opencode auth logout aruba-ai
```

**Uninstall:**

```sh
opencode plugin remove 'git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git'
```

or remove its entry from `plugins` in `opencode.json`.

## Security

- Credentials live in OpenCode's own credential store, like every other provider's keys. They are never written to configuration files or to this repository.
- The Client Secret is kept in the OAuth `refresh` field, next to the token, not in the credential metadata (which only holds the Client ID used as the account label).
- The plugin sends credentials only to the configured `tokenURL`, and tokens only to the configured `baseURL`.

## Development

```sh
npm install        # type definitions only: @opencode/plugin, typescript, @types/node
npm run typecheck
```

The plugin is a single file, `index.ts`, written against the `@opencode/plugin` v2 Promise API: `integration.transform` for sign-in and refresh, `provider.transform` for the provider and its models, and `event.subscribe` to rediscover models after sign-in.

## License

[Apache 2.0](LICENSE). Not affiliated with or endorsed by Aruba S.p.A. or the OpenCode project.
