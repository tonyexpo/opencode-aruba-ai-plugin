#!/usr/bin/env node
// Checks Aruba AI credentials and lists the models the account can use.
// Never prints the client secret or the access token.
//
// Usage:
//   node scripts/probe.mjs [--out models.json]
// Credentials come from ARUBA_CLIENT_ID / ARUBA_CLIENT_SECRET, or are asked
// interactively (the secret is not echoed).

import { createInterface } from "node:readline"
import { writeFile } from "node:fs/promises"

const TOKEN_URL =
  process.env.ARUBA_TOKEN_URL ??
  "https://mylogin.aruba.it/auth/realms/cmp-new-apikey-ai/protocol/openid-connect/token"
const BASE_URL = (process.env.ARUBA_BASE_URL ?? "https://apiaruba.it/aiplatform/v1").replace(/\/+$/, "")

const outIndex = process.argv.indexOf("--out")
const out = outIndex > -1 ? process.argv[outIndex + 1] : undefined

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (hidden) {
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text)
      }
    }
    rl.question(question, (answer) => {
      rl.close()
      if (hidden) process.stdout.write("\n")
      resolve(answer.trim())
    })
  })
}

const clientId = process.env.ARUBA_CLIENT_ID || (await ask("Client ID: "))
const clientSecret = process.env.ARUBA_CLIENT_SECRET || (await ask("Client secret (hidden): ", true))
if (!clientId || !clientSecret) {
  console.error("Client ID and client secret are required.")
  process.exit(1)
}

console.log(`\n1) Token: POST ${TOKEN_URL}`)
const tokenResponse = await fetch(TOKEN_URL, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
  body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
})
const tokenBody = await tokenResponse.json().catch(() => ({}))
if (!tokenResponse.ok || !tokenBody.access_token) {
  console.error(`   ERROR ${tokenResponse.status}: ${tokenBody.error ?? ""} ${tokenBody.error_description ?? ""}`)
  process.exit(1)
}
console.log(`   OK  token_type=${tokenBody.token_type}  expires_in=${tokenBody.expires_in}s  scope=${tokenBody.scope ?? "-"}`)
console.log(`   response fields: ${Object.keys(tokenBody).join(", ")}`)

console.log(`\n2) Models: GET ${BASE_URL}/models`)
const modelsResponse = await fetch(`${BASE_URL}/models`, {
  headers: { Authorization: `Bearer ${tokenBody.access_token}`, Accept: "application/json" },
})
const modelsText = await modelsResponse.text()
if (!modelsResponse.ok) {
  console.error(`   ERROR ${modelsResponse.status}: ${modelsText.slice(0, 500)}`)
  process.exit(1)
}
let models
try {
  models = JSON.parse(modelsText)
} catch {
  console.error(`   Not a JSON response: ${modelsText.slice(0, 500)}`)
  process.exit(1)
}
const list = Array.isArray(models) ? models : (models.data ?? [])
console.log(`   OK  ${list.length} models`)
for (const model of list) console.log(`   - ${model.id ?? JSON.stringify(model)}${model.mode ? `  [${model.mode}]` : ""}`)
if (list[0]) console.log(`\n   first entry, as returned:\n${JSON.stringify(list[0], null, 2)}`)

if (out) {
  await writeFile(out, JSON.stringify(models, null, 2) + "\n")
  console.log(`\nFull /models response saved to ${out}`)
}
