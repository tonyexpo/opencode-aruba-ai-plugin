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

All'avvio, a ogni login e a ogni cambio di account il plugin legge `GET /v1/models`. Aruba indica per ogni modello il campo `mode` (`chat`, `embedding`, `image_generation`, `image_edit`): nel selettore finiscono solo i modelli `chat`. Un modello escluso si può forzare elencandolo in `models` nelle opzioni.

Contesto e output massimi vengono da `max_input_tokens` / `max_output_tokens` quando Aruba li riporta. Altrimenti il plugin usa 128k token di contesto e 16k di output, valori che puoi cambiare, anche modello per modello, con le opzioni. Il plugin non contiene dati fissi sui singoli modelli.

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

## Diagnostica

Il plugin scrive in `~/.local/state/opencode/aruba-ai.log` l'elenco dei modelli trovati e gli eventuali errori (token o `/models`). Nel log non finiscono mai token né secret.

## Licenza

[Apache 2.0](LICENSE)
