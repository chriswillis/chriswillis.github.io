#!/usr/bin/env node
/*
 * Editor helper: a small program that runs on your own computer and lets the markdown editor ask a
 * language model for notes while you test. It is not part of the published site.
 *
 *   node scripts/editor-helper.mjs
 *
 * It needs Node 20 or newer and nothing else. Settings come from the environment:
 *
 *   ANTHROPIC_API_KEY   your Claude API key. With it set, Claude is used.
 *   EDITOR_PROVIDER     "claude" or "ollama". Defaults to claude when a key is set, else ollama.
 *   EDITOR_MODEL        model name. Defaults: claude-opus-5-5, or llama3.1 for Ollama.
 *   EDITOR_PORT         port to listen on. Default 8787.
 *   EDITOR_STREAM       "off" to wait for the whole reply instead of showing notes as they arrive.
 *   ANTHROPIC_VERSION, ANTHROPIC_WORKSPACE_ID, OLLAMA_URL   only if your setup needs them.
 *
 * What it does, and all it does: the editor sends the draft, its compass and the writer's style
 * measurements; this program adds the editorial instructions below, asks the model, and returns
 * notes. The instructions live here, not in the page, so the page cannot be used to ask a model
 * anything else. The key never leaves this program. The editor then checks every note against
 * its own rules, and no note can change the text.
 */
import http from "node:http"

const PORT = Number(process.env.EDITOR_PORT || 8787)
const KEY = process.env.ANTHROPIC_API_KEY || ""
const PROVIDER = (process.env.EDITOR_PROVIDER || (KEY ? "claude" : "ollama")).toLowerCase()
const MODEL = process.env.EDITOR_MODEL || (PROVIDER === "claude" ? "claude-opus-5-5" : "llama3.1")
const CLAUDE_URL = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com") + "/v1/messages"
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434") + "/api/chat"
const MAX_BODY = 300_000
const STREAM = (process.env.EDITOR_STREAM || "on").toLowerCase() !== "off"

/* Pages allowed to talk to this program: the live site, and the site run on this computer. */
const allowed = (origin) => origin === "https://cewillis.com" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || "")

const INSTRUCTIONS = `You are an editor working beside a writer. You never write for them and you never change their text. You leave a small number of notes.

You have three moves:
- ask: one short question the writer must answer for themselves. Use kind "question", or "clarify" when a passage can be read two ways.
- offer: up to three alternative wordings for an exact passage. Use kind "offer". The writer may click one or ignore them all.
- point: join a passage to something remembered. Use kind "memory".

Rules, all of them strict:
1. Every question, clarify and offer must serve one line of the writer's compass: "intent", "audience" or "point". Only use a line that is filled in. If none is filled in, leave no such notes.
2. At most one note per block. Fewer notes is better. If there is nothing worth raising, leave none: silence is an answer.
3. No praise, no verdicts, no adjectives about quality. Do not tell the writer what they should do. A question ends in a question mark and leaves the decision with them.
4. Each note is one sentence of at most 20 words. Plain words. Do not describe what the writer can already see; go straight to the question.
5. Say where. Give "at": three to ten words copied exactly from the block, the passage the note is about. Leave "at" out of an offer.
6. An offer's "replaces" must be copied exactly from that block's text. Each option must sound like this writer: stay near their usual sentence length, use their vocabulary, and never add a fact that is not in the draft.
7. A memory note must say how you know it. Use basis "own" only for something found in the writer's other documents supplied below, and quote it in the text. Use basis "recalled" for anything from your own general knowledge; you cannot check sources here, so never claim to have checked.
8. Use the block index numbers exactly as given.`

/* The writer says which stage the piece is in. The editor reads for different things in each. */
const STAGES = {
  outline: {
    most: 5,
    brief: `STAGE: OUTLINE. The writer is arranging ideas before writing them out. Fragments and rough wording are expected.
Read only the order and the logic. Look for: a step that depends on an idea not yet introduced; a gap between two neighbouring ideas; two items that say the same thing; where a reader would meet the point; an idea in the writer's other documents that belongs here (a memory note, basis "own").
Never comment on wording, grammar or sentence length. Make no offers. At most five notes.`,
  },
  draft: {
    most: 2,
    brief: `STAGE: DRAFT. The writer is getting the piece down and needs momentum.
Leave a note only for a break in the structure: a concept used before it is introduced, or a section that has left the point.
No notes about wording or style. Make no offers. At most two notes, and none is usual.`,
  },
  refine: {
    most: 6,
    brief: `STAGE: REFINE. The piece is written and the writer is improving it.
Look first for structure: where a reader meets the point, a concept used before it is introduced, a paragraph that serves no compass line.
Then wording: an offer for a passage this audience would stumble on, in the writer's own voice; a memory note for a claim a reader might doubt. At most six notes.`,
  },
}
const stageOf = (draft) => (Object.hasOwn(STAGES, draft?.stage) ? draft.stage : "refine")
const system = (stage) => INSTRUCTIONS + "\n\n" + STAGES[stage].brief

/* Asked for when notes are shown as they arrive: plain text, one note per line, so each can be read as soon as it is finished. */
const LINES = `Reply with the notes and nothing else: one JSON object per line, no list around them, no code fence, no commentary. Each object has "index", "kind" and "text", with "at", "serves", "replaces", "options" and "basis" where they apply. If there is nothing worth raising, reply with the single word NONE.`

const SCHEMA = {
  type: "object",
  properties: {
    notes: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          index: { type: "integer", description: "The index of the block the note is about" },
          kind: { type: "string", enum: ["question", "clarify", "offer", "memory"] },
          text: { type: "string", description: "The note itself: one sentence, at most 20 words" },
          at: { type: "string", description: "Three to ten words copied exactly from the block: the passage the note is about. Not for offers" },
          serves: { type: "string", enum: ["intent", "audience", "point"], description: "Compass line served. Required unless kind is memory" },
          replaces: { type: "string", description: "Offer only: the exact passage in the block" },
          options: { type: "array", items: { type: "string" }, maxItems: 3, description: "Offer only: alternative wordings" },
          basis: { type: "string", enum: ["own", "recalled"], description: "Memory only: how you know it" },
        },
        required: ["index", "kind", "text"],
      },
    },
  },
  required: ["notes"],
}

/* The writer's measured voice, for offers. Habits to stay near, not rules to enforce. */
function voiceLines(profile) {
  if (!profile || typeof profile !== "object") return []
  const number = (value) => (Number.isFinite(value) ? value : "?")
  const lines = [
    `Half of their sentences run ${number(profile.sentenceFrom)} to ${number(profile.sentenceTo)} words; ${number(profile.shortSentences)}% are 8 words or fewer and ${number(profile.longSentences)}% are 30 or more.`,
    `Openers: ${number(profile.firstPersonOpeners)}% of sentences start with I or We, ${number(profile.joinedOpeners)}% with And, But or So. ${number(profile.questions)}% are questions.`,
    `Per 1,000 words: ${number(profile.dashes)} dashes, ${number(profile.semicolons)} semicolons, ${number(profile.colons)} colons, ${number(profile.brackets)} brackets, ${number(profile.contractions)} contractions, ${number(profile.firstPerson)} first-person words.`,
    `Words: ${number(profile.wordLetters)} letters on average, ${number(profile.longWords)}% are 9 letters or more.`,
    "These describe habits. Keep offers near them; never comment on them.",
  ]
  const examples = (Array.isArray(profile.examples) ? profile.examples : []).filter((each) => typeof each === "string").slice(0, 6)
  if (examples.length) lines.push("Sentences in the writer's own voice:", ...examples.map((each) => `  “${each.slice(0, 300)}”`))
  return lines
}

/* Turns what the editor sent into the one message the model reads. */
function brief({ compass = {}, style = {}, blocks = [], library = [] }) {
  blocks = blocks.filter((block) => Number.isInteger(block?.index))
  const line = (name, value) => `${name}: ${value ? value : "(not filled in)"}`
  const parts = [
    "COMPASS",
    line("intent", compass.intent),
    line("audience", compass.audience),
    line("point", compass.point),
    "",
    "THE WRITER'S HABITS, measured from their own documents",
    style.sentences >= 20 ? `About ${style.sentenceWords} words a sentence and ${style.paragraphWords} a paragraph, from ${style.documents} documents.` : "Not enough writing yet to measure.",
    ...voiceLines(style.profile),
    "",
    "THE DRAFT, one block per line as [index] (type) text",
    ...blocks.map((block) => `[${block.index}] (${block.type}) ${String(block.text).replace(/\s+/g, " ")}`),
  ]
  if (library.length) {
    parts.push("", "THE WRITER'S OTHER DOCUMENTS, for memory notes with basis \"own\"")
    for (const doc of library) parts.push(`--- ${doc.name}`, String(doc.text))
  }
  return parts.join("\n")
}

function claudeHeaders() {
  if (!KEY) throw new Error("ANTHROPIC_API_KEY is not set in the terminal that started this helper.")
  const headers = { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": process.env.ANTHROPIC_VERSION || "2023-06-01" }
  if (process.env.ANTHROPIC_WORKSPACE_ID) headers["anthropic-workspace-id"] = process.env.ANTHROPIC_WORKSPACE_ID
  return headers
}

async function askClaude(message, stage) {
  const response = await fetch(CLAUDE_URL, {
    method: "POST",
    headers: claudeHeaders(),
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      system: system(stage),
      messages: [{ role: "user", content: message + "\n\nReply only by calling the leave_notes tool, once." }],
      tools: [{ name: "leave_notes", description: "Leave the editor's notes on the draft. Call this once, with an empty list if there is nothing worth saying.", input_schema: SCHEMA }],
      /* Newer models refuse a forced tool, so the tool is offered and the message asks for it. */
      tool_choice: { type: "auto" },
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`Claude answered ${response.status}: ${data?.error?.message ?? "no detail given"}`)
  const call = (data.content ?? []).find((part) => part.type === "tool_use" && part.name === "leave_notes")
  if (call) return call.input
  /* If it answered in words instead, accept a JSON reply, and otherwise treat it as no notes. */
  const text = (data.content ?? []).filter((part) => part.type === "text").map((part) => part.text).join("")
  try {
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1))
  } catch {
    return { notes: [] }
  }
}

async function askOllama(message, stage) {
  let response
  try {
    response = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({ model: MODEL, stream: false, format: SCHEMA, messages: [{ role: "system", content: system(stage) + "\n\nReply with JSON only." }, { role: "user", content: message }] }),
    })
  } catch {
    throw new Error("Ollama is not answering. Is it running on this computer?")
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`Ollama answered ${response.status}: ${data?.error ?? "no detail given"}`)
  return JSON.parse(data?.message?.content ?? "{}")
}

/* ---------- Notes as they arrive ---------- */

/* Reads a model's text as it comes in and hands over each note the moment its closing brace
   arrives. It does not care whether the notes come one per line, inside a list, or with words
   around them: any finished object that has an index and a kind is a note. */
function noteReader(onNote) {
  let text = ""
  let at = 0
  let inString = false
  let escaped = false
  const open = []
  return (piece) => {
    text += piece
    for (; at < text.length; at++) {
      const char = text[at]
      if (inString) {
        if (escaped) escaped = false
        else if (char === "\\") escaped = true
        else if (char === '"') inString = false
      } else if (char === '"') inString = open.length > 0
      else if (char === "{") open.push(at)
      else if (char === "}" && open.length) {
        const from = open.pop()
        try {
          const made = JSON.parse(text.slice(from, at + 1))
          if (Number.isInteger(made?.index) && typeof made.kind === "string") onNote(made)
        } catch {}
      }
    }
  }
}

/* Calls onText with each piece of an event stream's lines ("data: {...}" or bare JSON lines). */
async function eachLine(response, onLine) {
  const decoder = new TextDecoder()
  let rest = ""
  for await (const chunk of response.body) {
    rest += decoder.decode(chunk, { stream: true })
    const lines = rest.split("\n")
    rest = lines.pop()
    for (const line of lines) if (line.trim()) onLine(line.trim())
  }
  if (rest.trim()) onLine(rest.trim())
}

async function streamClaude(message, stage, onText, signal) {
  const response = await fetch(CLAUDE_URL, {
    method: "POST",
    headers: claudeHeaders(),
    signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
    body: JSON.stringify({ model: MODEL, max_tokens: 2000, stream: true, system: system(stage) + "\n\n" + LINES, messages: [{ role: "user", content: message }] }),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(`Claude answered ${response.status}: ${data?.error?.message ?? "no detail given"}`)
  }
  await eachLine(response, (line) => {
    if (!line.startsWith("data:")) return
    let event
    try {
      event = JSON.parse(line.slice(5))
    } catch {
      return
    }
    if (event.type === "error") throw new Error(`Claude stopped: ${event.error?.message ?? "no detail given"}`)
    if (typeof event.delta?.text === "string") onText(event.delta.text)
  })
}

async function streamOllama(message, stage, onText, signal) {
  let response
  try {
    response = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
      body: JSON.stringify({ model: MODEL, stream: true, format: SCHEMA, messages: [{ role: "system", content: system(stage) + "\n\nReply with JSON only." }, { role: "user", content: message }] }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error("Ollama is not answering. Is it running on this computer?")
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(`Ollama answered ${response.status}: ${data?.error ?? "no detail given"}`)
  }
  await eachLine(response, (line) => {
    try {
      const piece = JSON.parse(line)?.message?.content
      if (typeof piece === "string") onText(piece)
    } catch {}
  })
}

/* The tests' stand-in, a few characters at a time with a pause between, the way a model writes. */
async function streamStub(message, stage, onText, signal) {
  const text = process.env.EDITOR_STUB_TEXT || (JSON.parse(process.env.EDITOR_STUB_REPLY || '{"notes":[]}').notes ?? []).map((note) => JSON.stringify(note)).join("\n") || "NONE"
  const pause = Number(process.env.EDITOR_STUB_DELAY || 0)
  for (const line of text.split("\n")) {
    if (signal.aborted) return
    if (pause) await new Promise((done) => setTimeout(done, pause))
    for (let from = 0; from < line.length; from += 17) onText(line.slice(from, from + 17))
    onText("\n")
  }
}

/* A stand-in used by the tests: no model, a fixed reply. */
const askStub = async () => JSON.parse(process.env.EDITOR_STUB_REPLY || '{"notes":[]}')

const ask = { claude: askClaude, ollama: askOllama, stub: askStub }[PROVIDER]
const stream = { claude: streamClaude, ollama: streamOllama, stub: streamStub }[PROVIDER]
if (!ask) {
  console.error(`EDITOR_PROVIDER must be "claude" or "ollama", not "${PROVIDER}".`)
  process.exit(1)
}

/* Keep only well-formed notes. The editor applies its own, stricter rules after this. */
function tidyOne(note) {
  if (!Number.isInteger(note?.index) || typeof note.text !== "string" || !note.text.trim() || !["question", "clarify", "offer", "memory"].includes(note.kind)) return null
  return {
    index: note.index,
    kind: note.kind,
    text: note.text.trim().slice(0, 280),
    ...(typeof note.at === "string" && note.at.trim() && note.kind !== "offer" ? { at: note.at.trim().slice(0, 200) } : {}),
    ...(note.serves ? { serves: note.serves } : {}),
    ...(note.kind === "offer" ? { replaces: note.replaces, options: note.options } : {}),
    /* The model cannot open sources from here, so nothing it says may arrive marked as checked. */
    ...(note.kind === "memory" ? { basis: note.basis === "own" ? "own" : "recalled" } : {}),
  }
}

function tidy(reply, most = 6) {
  return (Array.isArray(reply?.notes) ? reply.notes : []).map(tidyOne).filter(Boolean).slice(0, most)
}

const cors = (origin) => ({
  "access-control-allow-origin": allowed(origin) ? origin : "null",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-allow-private-network": "true",
  vary: "Origin",
})

function send(res, origin, status, body) {
  res.writeHead(status, { "content-type": "application/json", ...cors(origin) })
  res.end(JSON.stringify(body))
}

/* Notes as they arrive: one line of JSON for each thing that happens, ending with "done" or "error". */
async function sendStream(req, res, origin, draft) {
  const stage = stageOf(draft)
  const started = Date.now()
  const gone = new AbortController()
  res.on("close", () => gone.abort())
  res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store", ...cors(origin) })
  const say = (event) => !res.writableEnded && res.write(JSON.stringify(event) + "\n")
  say({ type: "start", provider: PROVIDER, model: MODEL, stage })
  let count = 0
  const give = (note) => {
    const made = tidyOne(note)
    if (made && count < STAGES[stage].most) say({ type: "note", note: made }), count++
  }
  try {
    if (STREAM) await stream(brief(draft), stage, noteReader(give), gone.signal)
    else for (const note of tidy(await ask(brief(draft), stage), STAGES[stage].most)) give(note)
    console.log(`${new Date().toLocaleTimeString()}  ${stage}: ${draft.blocks.length} blocks in, ${count} notes out, ${((Date.now() - started) / 1000).toFixed(1)}s`)
    say({ type: "done", count })
  } catch (error) {
    if (gone.signal.aborted) console.log(`${new Date().toLocaleTimeString()}  stopped by the writer after ${count} notes`)
    else {
      console.error(String(error?.message ?? error))
      say({ type: "error", message: String(error?.message ?? error) })
    }
  }
  res.end()
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  if (req.method === "OPTIONS") return send(res, origin, 204, {})
  /* A browser always names the page it is calling from. Anything else on the web is turned away. */
  if (origin && !allowed(origin)) return send(res, origin, 403, { error: "This helper only answers the markdown editor." })
  if (req.method === "GET" && req.url === "/health") return send(res, origin, 200, { ok: true, provider: PROVIDER, model: MODEL })
  if (req.method !== "POST" || req.url !== "/notes") return send(res, origin, 404, { error: "Not found" })
  let body = ""
  for await (const chunk of req) {
    body += chunk
    if (body.length > MAX_BODY) return send(res, origin, 413, { error: "That document is too large to send." })
  }
  try {
    const draft = JSON.parse(body)
    if (!Array.isArray(draft.blocks) || !draft.blocks.length) return send(res, origin, 400, { error: "There is no text to read yet." })
    if (draft.stream) return await sendStream(req, res, origin, draft)
    const started = Date.now()
    const stage = stageOf(draft)
    const notes = tidy(await ask(brief(draft), stage), STAGES[stage].most)
    console.log(`${new Date().toLocaleTimeString()}  ${stage}: ${draft.blocks.length} blocks in, ${notes.length} notes out, ${((Date.now() - started) / 1000).toFixed(1)}s`)
    send(res, origin, 200, { notes, provider: PROVIDER, model: MODEL })
  } catch (error) {
    console.error(String(error?.message ?? error))
    send(res, origin, 502, { error: String(error?.message ?? error) })
  }
})

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Editor helper is running at http://127.0.0.1:${PORT}`)
  console.log(`Model: ${MODEL} through ${PROVIDER}${PROVIDER === "claude" && !KEY ? "  (no ANTHROPIC_API_KEY found: set it and start again)" : ""}`)
  console.log("Leave this window open while you test. Press Ctrl+C to stop.")
})
