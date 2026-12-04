# opencode-aruba-ai-plugin

[English](README.md) · **Italiano**

Plugin per [OpenCode](https://opencode.ai) che aggiunge **Aruba Cloud AI** (la piattaforma AI Models di Aruba) tra i provider di modelli.

Per la sua piattaforma AI Aruba non rilascia una API key fissa. Si ottengono un **Client ID** e un **Client Secret**, che vanno scambiati con un token a scadenza da mandare a ogni richiesta. Il plugin fa lo scambio al posto tuo, rinnova il token e mostra i modelli disponibili per il tuo account. Così in OpenCode Aruba si usa come qualsiasi altro provider.

- **Un solo login** con Client ID e Client Secret, da `/connect` o con `opencode auth login`.
- **Nessun token da gestire**: il plugin chiede un token OAuth2 (`client_credentials`). OpenCode lo manda come `Authorization: Bearer` e ne chiede uno nuovo al plugin qualche minuto prima della scadenza.
- **I modelli arrivano da Aruba**: l'elenco viene letto da `GET /v1/models`, quindi i nuovi modelli compaiono senza aggiornare il plugin. Vengono mostrati solo i modelli di chat.
- **Nessun dato fisso sui modelli**: i limiti di contesto e di output li dà Aruba quando li riporta. In mancanza si usano valori di default che puoi cambiare.

## Requisiti

- OpenCode **2.4.4** o successivo, per l'API dei plugin v2.
- Un account Aruba Cloud con accesso alla piattaforma AI Models e una coppia **Client ID / Client Secret**. Si creano dalla Aruba Cloud Management Platform: vedi la pagina [AI Models](https://www.cloud.it/ai-stack/ai-models/) e la [documentazione delle API](https://arubacloud.github.io/api/it/docs/documents/aimodels/ai-models-catalog-api).

## Installazione

### Da Git (consigliata)

```sh
opencode plugin add 'git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git'
```

Il comando aggiunge il plugin alla configurazione globale. Non serve compilare nulla: OpenCode carica direttamente `index.ts`, e il plugin non ha dipendenze a runtime.

### Da una cartella locale

Comodo se vuoi prima leggere o modificare il codice:

```sh
git clone https://github.com/tonyexpo/opencode-aruba-ai-plugin.git ~/opencode-aruba-ai-plugin
```

Poi aggiungi la **cartella** (non `index.ts`) in `~/.config/opencode/opencode.json`:

```json
{
  "$schema": "https://opencode.ai/v2/config.json",
  "plugins": ["/home/tuo-utente/opencode-aruba-ai-plugin"]
}
```

e ricarica:

```sh
opencode reload
opencode plugin list
```

```
ID        VERSION  SOURCE
aruba-ai  local    /home/tuo-utente/opencode-aruba-ai-plugin
```

OpenCode tiene d'occhio la cartella: le modifiche a `index.ts` vengono caricate senza riavviare.

Se `opencode plugin list` risponde `No plugins found`, rilancialo dopo qualche secondo. La prima volta che OpenCode lavora in una cartella, o dopo una modifica a `index.ts`, ricarica il plugin, e il comando può rispondere prima che il caricamento sia finito.

## Login

**Dall'interfaccia di OpenCode:** scrivi `/connect`, scegli **Aruba AI** e poi **Client ID + Client Secret**, quindi compila i due campi.

**Da riga di comando:**

```sh
opencode auth login
```

Scegli **Aruba AI** → **Client ID + Client Secret** e incolla le credenziali.

Il plugin chiede subito un token: se le credenziali sono sbagliate l'errore compare al login e non al primo prompt. Il browser non viene aperto.

Per controllare la connessione:

```sh
opencode auth list
```

```
Aruba AI    Aruba AI (ak_xxxxxxxxxxxxxxxx)    stored
```

> **Registri lo schermo?** Il form di login di OpenCode non nasconde quello che digiti, quindi il Client Secret si vede mentre lo incolli. Oscura quel passaggio.

## Uso

Elenco dei modelli Aruba:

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

L'elenco dipende dal tuo account e dal catalogo Aruba del momento.

Nell'interfaccia scegli il modello con `/models`, oppure lancia un prompt singolo:

```sh
opencode run -m aruba-ai/Qwen3-Coder-30B-A3B-Instruct "Spiegami cosa fa questo repository"
```

Per usare un modello Aruba come predefinito, imposta `model` in `~/.config/opencode/opencode.json`:

```json
{
  "$schema": "https://opencode.ai/v2/config.json",
  "model": "aruba-ai/Qwen3-Coder-30B-A3B-Instruct",
  "plugins": ["git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git"]
}
```

## Come funziona

```
 login              Client ID + Client Secret
    │
    ▼
 plugin ──POST client_credentials──▶ mylogin.aruba.it (Keycloak)
    │                                   │
    │◀──────── access_token, expires_in ┘
    ▼
 archivio credenziali di OpenCode  (token + scadenza; Client ID nei metadati,
    │                               Client Secret nel campo refresh dell'OAuth)
    │
    ├─ ogni richiesta ──Authorization: Bearer <token>──▶ apiaruba.it/aiplatform/v1
    │
    └─ token in scadenza (< 5 min) ──▶ plugin.refresh() ──▶ nuovo token
```

- **Token:** la scadenza viene da `expires_in` nella risposta di Aruba, non da un'ora fissa. Il flusso `client_credentials` non prevede un refresh token, quindi cinque minuti prima della scadenza OpenCode chiede un token nuovo usando il Client ID e il Client Secret salvati.
- **Modelli:** all'avvio, dopo ogni login e dopo ogni cambio di account il plugin chiama `GET /v1/models`. Aruba indica per ogni modello il campo `mode` (`chat`, `embedding`, `image_generation`, `image_edit`) e vengono mostrati solo i modelli `chat`. All'avvio OpenCode aspetta fino a 8 secondi questo elenco, così anche il primo prompt in una cartella nuova trova già i modelli. Se Aruba risponde più tardi, i modelli compaiono appena l'elenco arriva.
- **Limiti:** contesto e output vengono da `max_input_tokens` / `max_output_tokens` quando Aruba li riporta, altrimenti valgono 128k di contesto e 16k di output. Un limite di output grande quanto tutto il contesto viene ignorato, perché non lascerebbe spazio al prompt.
- **Richieste:** la chat passa dal provider OpenAI-compatible di OpenCode verso `https://apiaruba.it/aiplatform/v1`.

## Opzioni

Le opzioni si passano nella voce del plugin e sono tutte facoltative.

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

| Opzione | Default | A cosa serve |
|---|---|---|
| `tokenURL` | `https://mylogin.aruba.it/auth/realms/cmp-new-apikey-ai/protocol/openid-connect/token` | Endpoint del token |
| `baseURL` | `https://apiaruba.it/aiplatform/v1` | Endpoint OpenAI-compatible |
| `context` | `128000` | Contesto quando Aruba non lo indica |
| `output` | `16384` | Token massimi in output quando Aruba non lo indica |
| `models` | — | Impostazioni per singolo modello, con l'id esatto che usa Aruba |

Impostazioni per modello:

| Chiave | A cosa serve |
|---|---|
| `name` | Nome mostrato nel selettore dei modelli |
| `context` | Contesto, ha la precedenza su quello riportato da Aruba |
| `output` | Token massimi in output |
| `tools` | `false` per i modelli senza tool calling (default `true`) |
| `input` | Tipi di input, per esempio `["text", "image"]` per i modelli vision (default `["text"]`) |
| `disabled` | `true` nasconde il modello |

Se elenchi in `models` un modello che non è di chat, viene mostrato lo stesso.

## Risoluzione dei problemi

**Verifica le credenziali fuori da OpenCode.** Dalla cartella del plugin:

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

Lo script chiede Client ID e Client Secret, e il secret non si vede mentre lo digiti. In alternativa li legge da `ARUBA_CLIENT_ID` e `ARUBA_CLIENT_SECRET`. Non stampa mai né il secret né il token.

**Leggi il log del plugin:** `~/.local/state/opencode/aruba-ai.log` (oppure `$XDG_STATE_HOME/opencode/aruba-ai.log`). Ci sono i modelli trovati e gli eventuali errori del token o di `/models`. Token e secret non vengono mai scritti.

| Sintomo | Causa probabile |
|---|---|
| `token request failed (401) invalid_client: Invalid client or Invalid client credentials` | Client ID o Client Secret sbagliati |
| Aruba AI connesso ma senza modelli | `/models` ha dato errore: nel log trovi lo stato HTTP |
| `Model unavailable: aruba-ai/...` | Id del modello scritto male, oppure il modello è uscito dal catalogo Aruba: controlla `opencode models` |
| `configured plugin path must be a directory` | In `plugins` c'è il percorso di `index.ts` invece della sua cartella |

**Logout:**

```sh
opencode auth logout aruba-ai
```

**Disinstallazione:**

```sh
opencode plugin remove 'git+https://github.com/tonyexpo/opencode-aruba-ai-plugin.git'
```

oppure togli la sua voce da `plugins` in `opencode.json`.

## Sicurezza

- Le credenziali stanno nell'archivio credenziali di OpenCode, come le chiavi degli altri provider. Non finiscono mai in file di configurazione né in questo repository.
- Il Client Secret è salvato nel campo `refresh` dell'OAuth, accanto al token. Nei metadati della credenziale c'è solo il Client ID, usato come etichetta dell'account.
- Il plugin manda le credenziali solo al `tokenURL` configurato e i token solo al `baseURL` configurato.

## Sviluppo

```sh
npm install        # solo definizioni di tipo: @opencode/plugin, typescript, @types/node
npm run typecheck
```

Il plugin è un solo file, `index.ts`, scritto sull'API Promise v2 di `@opencode/plugin`:
- `integration.transform` per login e rinnovo del token;
- `provider.transform` per il provider e i suoi modelli;
- `event.subscribe` per rileggere i modelli dopo il login.

## Licenza

[Apache 2.0](LICENSE). Progetto non affiliato né approvato da Aruba S.p.A. o dal progetto OpenCode.
