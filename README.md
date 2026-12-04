# opencode-aruba-ai-plugin

Plugin per [OpenCode](https://opencode.ai) (v2.4.4 o successiva) che aggiunge **Aruba Cloud AI** come provider:

- **login con Client ID e Client Secret** della chiave AI creata nella console Aruba Cloud;
- **token gestito in automatico**: il plugin scambia le credenziali per un token OAuth2 (`client_credentials`) e OpenCode lo rinnova da solo pochi minuti prima della scadenza;
- **modelli letti da Aruba**: l'elenco arriva da `GET /v1/models` e compare nel selettore dei modelli come per gli altri provider.

Le chiamate vanno all'endpoint OpenAI-compatible `https://apiaruba.it/aiplatform/v1` con `Authorization: Bearer <token>`.

## Installazione

### Da cartella locale

```bash
git clone https://github.com/tonyexpo/opencode-aruba-ai-plugin.git
```

In `~/.config/opencode/opencode.json` aggiungi il percorso **della cartella** (non del file `index.ts`):

```json
{
  "$schema": "https://opencode.ai/v2/config.json",
  "plugins": ["/percorso/assoluto/opencode-aruba-ai-plugin"]
}
```

Poi `opencode reload`. Con `opencode plugin list` dovresti vedere `aruba-ai`.

## Login

```bash
opencode auth login
```

Scegli **Aruba AI** → **Client ID + Client Secret** e incolla le due credenziali. Il plugin chiede subito un token: se le credenziali sono sbagliate l'errore arriva in questo momento, non alla prima chat.

Le credenziali restano nell'archivio credenziali di OpenCode: il Client ID come metadato, il Client Secret nel campo riservato al refresh dell'OAuth. Non finiscono in file di configurazione.

> Il form di OpenCode non nasconde i caratteri mentre li digiti: se registri lo schermo, oscura quel passaggio.

## Modelli

All'avvio, e a ogni login, il plugin legge `GET /v1/models` e registra i modelli di chat. Quelli che non servono per la chat (embedding, rerank, trascrizione...) sono esclusi.

Quando `/models` non indica il contesto massimo, il plugin usa 128k token di contesto e 16k di output. Puoi cambiare questi valori, modello per modello, con le opzioni.

## Opzioni

Le opzioni si passano nella voce del plugin:

```json
{
  "plugins": [
    {
      "package": "/percorso/assoluto/opencode-aruba-ai-plugin",
      "options": {
        "context": 131072,
        "output": 8192,
        "models": {
          "nome-modello": { "name": "Nome leggibile", "context": 32768, "tools": false },
          "modello-da-nascondere": { "disabled": true }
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
| `context` | `128000` | Contesto quando `/models` non lo indica |
| `output` | `16384` | Output massimo quando `/models` non lo indica |
| `models` | — | Correzioni per modello: `name`, `context`, `output`, `tools`, `input`, `disabled` |

## Verificare le credenziali fuori da OpenCode

```bash
node scripts/probe.mjs --out models.json
```

Lo script chiede Client ID e Client Secret (il secret non viene mostrato), oppure li legge da `ARUBA_CLIENT_ID` e `ARUBA_CLIENT_SECRET`. Prende un token, elenca i modelli e, con `--out`, salva la risposta di `/models`. Non stampa mai né il secret né il token.

## Licenza

[Apache 2.0](LICENSE)
