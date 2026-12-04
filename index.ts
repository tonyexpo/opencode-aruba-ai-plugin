import { Integration, Plugin, type Credential, type Model, type Provider } from "@opencode/plugin"

/**
 * Aruba AI for OpenCode.
 *
 * Login asks for the Client ID and Client Secret of an Aruba Cloud AI key. The plugin exchanges them for an access
 * token (OAuth2 client_credentials) and stores the result as an OAuth credential: OpenCode sends the token as
 * `Authorization: Bearer` on every call and asks the plugin for a new one before it expires.
 * Models are discovered from the OpenAI-compatible `GET /models` endpoint.
 */

const ID = "aruba-ai"
const METHOD = Integration.MethodID.make("client-credentials")
const DEFAULT_TOKEN_URL = "https://mylogin.aruba.it/auth/realms/cmp-new-apikey-ai/protocol/openid-connect/token"
const DEFAULT_BASE_URL = "https://apiaruba.it/aiplatform/v1"
const PACKAGE = "@opencode/ai/providers/openai-compatible"
// Models that cannot chat: they are not offered in the model picker.
const NON_CHAT = /(embed|bge-|rerank|whisper|tts|transcri|moderation)/i

interface Options {
  /** Keycloak token endpoint. */
  tokenURL?: string
  /** OpenAI-compatible base URL. */
  baseURL?: string
  /** Context window used when /models does not report one. */
  context?: number
  /** Max output tokens used when /models does not report one. */
  output?: number
  /** Per-model overrides, keyed by model id: { name, context, output, tools, input }. */
  models?: Record<string, ModelOverride>
}

interface ModelOverride {
  name?: string
  context?: number
  output?: number
  tools?: boolean
  input?: string[]
  disabled?: boolean
}

interface RemoteModel {
  id: string
  name?: string
  created?: number
  context_length?: number
  max_model_len?: number
  max_context_length?: number
  max_output_tokens?: number
  [key: string]: unknown
}

export default Plugin.define({
  id: "aruba-ai",
  async setup(ctx) {
    const options = (ctx.options ?? {}) as Options
    const tokenURL = options.tokenURL ?? DEFAULT_TOKEN_URL
    const baseURL = (options.baseURL ?? DEFAULT_BASE_URL).replace(/\/+$/, "")
    const discovered: { models?: RemoteModel[] } = {}

    /** Client credentials → OAuth credential. The secret is kept in `refresh`, never in metadata. */
    async function token(clientID: string, clientSecret: string): Promise<Credential.OAuth> {
      const response = await fetch(tokenURL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientID, client_secret: clientSecret }),
      })
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
      if (!response.ok || typeof body.access_token !== "string") {
        const reason = [body.error, body.error_description].filter(Boolean).join(": ") || response.statusText
        throw new Error(`Aruba AI: token request failed (${response.status}) ${reason}`)
      }
      const seconds = typeof body.expires_in === "number" ? body.expires_in : 3600
      return {
        type: "oauth",
        methodID: METHOD,
        access: body.access_token,
        refresh: clientSecret,
        expires: Date.now() + seconds * 1000,
        metadata: { client_id: clientID },
      } satisfies Credential.OAuth
    }

    async function listModels(access: string): Promise<RemoteModel[]> {
      const response = await fetch(`${baseURL}/models`, {
        headers: { Authorization: `Bearer ${access}`, Accept: "application/json" },
      })
      if (!response.ok) throw new Error(`Aruba AI: GET /models failed (${response.status})`)
      const body = (await response.json()) as { data?: RemoteModel[] } | RemoteModel[]
      const list = Array.isArray(body) ? body : (body.data ?? [])
      return list.filter((model) => typeof model?.id === "string").sort((a, b) => a.id.localeCompare(b.id))
    }

    /** Loads the models of the active connection and reloads providers when the list changed. */
    async function discover(access?: string) {
      try {
        if (!access) {
          const connection = await ctx.integration.connection.active(ID)
          const credential = connection ? await ctx.integration.connection.resolve(connection) : undefined
          if (credential?.type !== "oauth") return
          access = credential.access
        }
        const models = await listModels(access)
        const changed = JSON.stringify(models) !== JSON.stringify(discovered.models)
        discovered.models = models
        if (changed) await ctx.provider.reload()
      } catch (error) {
        console.warn(error instanceof Error ? error.message : String(error))
      }
    }

    await ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID: ID,
        method: {
          id: METHOD,
          type: "oauth",
          label: "Client ID + Client Secret",
          form: [
            { type: "string", key: "client_id", title: "Client ID", required: true },
            { type: "string", key: "client_secret", title: "Client Secret", required: true },
          ],
        },
        authorize: async (answer) => {
          const clientID = String(answer.client_id ?? "").trim()
          const clientSecret = String(answer.client_secret ?? "").trim()
          if (!clientID || !clientSecret) throw new Error("Aruba AI: Client ID and Client Secret are required")
          // Fail here, during login, when the credentials are wrong.
          const credential = await token(clientID, clientSecret)
          void discover(credential.access)
          return {
            mode: "auto",
            url: "https://www.cloud.it/ai-stack/ai-models/",
            instructions: "Aruba AI: credentials verified.",
            callback: Promise.resolve(credential),
          }
        },
        refresh: async (credential) => {
          const clientID = String(credential.metadata?.client_id ?? "")
          const next = await token(clientID, credential.refresh)
          return next
        },
        label: (credential) => `Aruba AI (${String(credential.metadata?.client_id ?? "")})`,
      })
      editor.update(ID, (integration) => {
        integration.name = "Aruba AI"
      })
    })

    await ctx.provider.transform((editor) => {
      const info = {
        id: ID,
        integrationID: ID,
        name: "Aruba AI",
        activation: "auto",
        package: PACKAGE,
        settings: { baseURL },
      } as unknown as Provider.Info
      const models = (discovered.models ?? [])
        .filter((remote) => !NON_CHAT.test(remote.id) || options.models?.[remote.id])
        .filter((remote) => !options.models?.[remote.id]?.disabled)
        .map((remote) => toModel(remote, options))
      editor.add({ info, models })
    })

    // Startup: the stored credential (refreshed if needed) gives the current model list.
    void discover()
  },
})

function toModel(remote: RemoteModel, options: Options): Model.Info {
  const override = options.models?.[remote.id] ?? {}
  const context =
    override.context ??
    remote.context_length ??
    remote.max_model_len ??
    remote.max_context_length ??
    options.context ??
    128_000
  const output = override.output ?? remote.max_output_tokens ?? options.output ?? Math.min(16_384, context)
  return {
    id: remote.id,
    modelID: remote.id,
    providerID: ID,
    name: override.name ?? remote.name ?? remote.id,
    capabilities: {
      tools: override.tools ?? true,
      input: override.input ?? ["text"],
      output: ["text"],
    },
    variants: [],
    time: { released: typeof remote.created === "number" ? remote.created * 1000 : 0 },
    cost: [],
    status: "active",
    enabled: true,
    limit: { context, output },
  } as unknown as Model.Info
}
