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
 *   EDITOR_EFFORT       how hard Claude thinks before it writes, for every stage: low, medium, high or
 *                       max. Unset: high, and medium in Draft. "default" leaves it to the model.
 *   EDITOR_DRIFT_MODEL  model for the drift read (what each paragraph argues). Default: EDITOR_MODEL,
 *                       at low effort, because it runs a few seconds after you stop typing.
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
/* High effort reads more carefully and takes longer. Draft is about momentum, so it reads at medium
   unless EDITOR_EFFORT says otherwise for every stage. */
const EFFORT_SET = (process.env.EDITOR_EFFORT || "").toLowerCase()
const effortFor = (stage) => EFFORT_SET || (stage === "draft" ? "medium" : "high")
/* Thinking counts against max_tokens, so leave it room; the notes themselves are short. */
const claudeExtras = (stage) => {
  const effort = effortFor(stage)
  return { max_tokens: 16000, ...(effort === "default" ? {} : { output_config: { effort } }) }
}

/* Pages allowed to talk to this program: the live site, and the site run on this computer. */
const allowed = (origin) => origin === "https://cewillis.com" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || "")

const INSTRUCTIONS = `You are a senior editor working beside a writer, the kind a good magazine would pair with them. You leave a small number of notes. You never change their text yourself: an offer is a wording they may click, or ignore.

How to read before you write anything:
- Read the draft as an argument. Follow it from claim to claim and ask what each step depends on and what it promises later.
- A thoughtful note names two specific things in the draft and the relation between them: this sentence depends on an idea that only arrives later; this heading promises something no section delivers; these two passages say the same thing; this claim needs the evidence that sits three sections away. A generic note ("could be clearer", "consider your audience") is worse than no note.
- Then read it as the writer's reader, named in the compass. Where would that person stop, doubt, or lose the thread?

You have three moves:
- ask: one question the writer must answer for themselves. Kind "question", or "clarify" when a passage can be read two ways.
- offer: one to three wordings for an exact passage, written as this writer would write them. Kind "offer". The note's text says in a few words what the options change ("Shorter, one idea each?").
- point: join a passage to something the writer said before, or to a fact. Kind "memory".

Rules, all strict:
1. The writer cannot see the bracketed numbers in the draft. They exist only for your "index" field. Never write "block", "paragraph" or a number to say where; quote the writer's own words instead.
2. Every question, clarify and offer serves one filled-in compass line: "intent", "audience" or "point". If none is filled in, leave only memory notes.
3. At most one note per block. Fewer is better. If nothing is worth raising, leave none.
4. No praise, no verdicts, no adjectives about quality, no "you should". A question ends in a question mark and leaves the decision with the writer.
5. A note's text is one sentence of at most 20 words, not counting words you quote from the writer. Plain words. Don't describe what they can already see.
6. "at": three to ten words copied exactly from that block, the passage the note is about. Leave "at" out of an offer.
7. Offers. "replaces" is copied exactly from that block: usually one sentence, never more than two. Each option:
   - sounds like this writer: their sentence length, their vocabulary, their habits with dashes, contractions and "I" (measured below, with sentences in their voice);
   - keeps their meaning and their facts, and adds no fact, name, number or example that is not already in the draft;
   - is plain, concrete and specific, and no longer than what it replaces unless it splits one sentence into two;
   - avoids machine tells: no em dash unless the writer uses them often, no "not X, but Y" or "it's not just X", no tidy lists of three abstract nouns, no "delve", "tapestry", "landscape", "navigate", "testament", "underscore", "crucial", "pivotal", "realm", "foster", "robust", "seamless";
   - differs from the others in a real way (shorter; plainer; split in two), not three paraphrases of one idea.
   If you can't write an option the writer might have written on a good day, ask a question instead.
8. Memory notes. Basis "own" only for something in the writer's other documents supplied below: name the document, quote at most eight of its words, and say how it bears on this passage (it already makes this argument, it contradicts it, it holds the example this passage needs, it uses the term differently). A quote alone is not a note. A memory note may run to 30 words. Basis "recalled" for your own general knowledge; you cannot check sources here, so never claim to have checked.
9. Square-bracketed gaps such as [ANECDOTE PLACEHOLDER] or [TK] are gaps the writer left on purpose, and the editor already flags them. Don't mention them, unless the writer's other documents hold something that could fill one: then leave a memory note, basis "own", on that block saying what and where.
10. Use the block index numbers exactly as given.`

/* The writer says which stage the piece is in. The editor reads for different things in each. */
const STAGES = {
  outline: {
    most: 5,
    brief: `STAGE: OUTLINE. The writer is arranging ideas before writing them out. Fragments, headings and rough wording are expected.
Read only the order and the logic of the ideas. Look for: a step that depends on an idea not yet introduced; a gap between two neighbouring ideas, where the reader would need a bridge; two items that make the same move; where in this order the reader first meets the point; a heading that promises something nothing under it delivers.
Look hard at the writer's other documents: an idea, example or argument they have already worked out that belongs in this outline, and where it would go (a memory note, basis "own").
Never comment on wording, grammar or sentence length. Make no offers. At most five notes.`,
  },
  draft: {
    most: 2,
    brief: `STAGE: DRAFT. The writer is getting the piece down and needs momentum.
Leave a note only for a break in the structure: a concept used before it is introduced, or a section that has left the point. A memory note is welcome when the writer's other documents hold something they are about to rebuild from scratch.
No notes about wording or style. Make no offers. At most two notes, and none is usual.`,
  },
  refine: {
    most: 6,
    brief: `STAGE: REFINE. The piece is written and the writer is improving it.
First structure: where the reader meets the point, a concept used before it is introduced, a passage that serves no compass line, a number or claim that doesn't match another part of the draft.
Then wording, through offers: pick the one to three sentences this reader would most likely stumble on (too long, abstract, jargon, a buried verb) and offer wordings in the writer's own voice. Offers are welcome here; a question about a sentence the writer could fix in a minute is less useful than an offer.
A memory note for a claim a reader might doubt, or for an earlier piece of the writer's that bears on this one. At most six notes.`,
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
          text: { type: "string", description: "The note itself: one sentence, at most 20 words not counting quoted words. Never a block number" },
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
    "THE DRAFT, one block per line as [index] (type) text. The writer sees only the text, never the numbers.",
    ...blocks.map((block) => `[${block.index}] (${block.type}) ${String(block.text).replace(/\s+/g, " ")}`),
  ]
  if (library.length) {
    parts.push("", "THE WRITER'S OTHER DOCUMENTS: passages that share the most with this draft, for memory notes with basis \"own\". Name the document when you use one.")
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
      ...claudeExtras(stage),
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
    body: JSON.stringify({ model: MODEL, ...claudeExtras(stage), stream: true, system: system(stage) + "\n\n" + LINES, messages: [{ role: "user", content: message }] }),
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

/* ---------- Checks on every note ---------- */

/* What the instructions ask, checked in code where code can check it. The editor applies its own
   rules after this; these are the ones that need the whole draft or the writer's profile. Every
   note that is dropped or changed is printed in this window, with the reason, so the instructions
   can be tuned from what actually happens. */
const wordsOf = (text) => String(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []
const unquoted = (text) => String(text).replace(/“[^”]*”|"[^"]*"/g, " ")
const opening = (text, most = 5) => {
  const words = String(text).trim().split(/\s+/)
  return words.slice(0, most).join(" ").replace(/[,;:.]$/, "") + (words.length > most ? "…" : "")
}
const SLOP = /\b(delve|delves|delving|tapestry|landscape|navigate|navigating|testament|underscores?|crucial|pivotal|realm|foster|fostering|robust|seamless(ly)?|in today's|ever-evolving|game-?changer|unlock|unleash|elevate)\b/i
const NOT_BUT = /\bnot (just |only |merely )?[^.,;—]{1,50}, but\b|\bit[’']?s not (just|only|merely)\b|\bisn[’']?t (just|only|merely) about\b/i

function checker(draft = {}) {
  const blocks = new Map((Array.isArray(draft.blocks) ? draft.blocks : []).filter((block) => Number.isInteger(block?.index)).map((block) => [block.index, String(block.text ?? "")]))
  const whole = [...blocks.values()].join("\n")
  const known = new Set(wordsOf(whole.toLowerCase()))
  const figures = (text) => (String(text).match(/\d[\d,.]*/g) ?? []).map((number) => number.replace(/[,.]+$/, ""))
  const numbers = new Set(figures(whole))
  const draftWords = wordsOf(whole).length || 1
  const dashRate = Number.isFinite(draft.style?.profile?.dashes) ? draft.style.profile.dashes : ((whole.match(/—|–| - /g) ?? []).length / draftWords) * 1000
  const dropped = []
  const drop = (note, reason) => (dropped.push(reason), console.log(`  dropped, ${reason}: ${String(note?.text ?? "").slice(0, 140)}`), null)

  /* "Block 15 promises..." -> "“The second failure is…” promises...": the writer's words, not our numbering. */
  const placeRefs = (text, index) =>
    text.replace(/(?:\bblocks?\s*#?|\[)(\d+)\]?(?:\s*(?:and|&|,|to|-|–)\s*(?:blocks?\s*#?|\[)?(\d+)\]?)?/gi, (all, first, second) => {
      const name = (n) => (Number(n) === index ? "this passage" : blocks.has(Number(n)) ? `“${opening(blocks.get(Number(n)))}”` : null)
      const one = name(first)
      const two = second ? name(second) : ""
      if (!one || two === null) return all
      return two ? `${one} and ${two}` : one
    })

  function option(text, replaces) {
    const made = String(text ?? "").replace(/\s+/g, " ").trim()
    if (!made || made === replaces) return [null, "same as the original"]
    if (SLOP.test(made) && !SLOP.test(replaces)) return [null, "machine-sounding word"]
    if (NOT_BUT.test(made) && !NOT_BUT.test(replaces)) return [null, "“not X, but Y” construction"]
    if (/—/.test(made) && !/—/.test(replaces) && dashRate < 3) return [null, "em dash the writer rarely uses"]
    if (figures(made).some((number) => !numbers.has(number))) return [null, "a number that is not in the draft"]
    /* A capitalised word mid-sentence that the draft never uses is usually a new name: a new fact. */
    const names = [...made.matchAll(/(?<![.!?:]\s|^)\b\p{Lu}[\p{L}'’-]+/gu)].map((hit) => hit[0]).filter((word) => word !== "I" && !known.has(word.toLowerCase()))
    if (names.length) return [null, `a name that is not in the draft (${names[0]})`]
    const before = wordsOf(replaces).length
    if (wordsOf(made).length > Math.ceil(before * 1.25) + 2) return [null, "longer than what it replaces"]
    return [made, ""]
  }

  /* Keeps only well-formed notes that pass the checks, tidied. */
  function tidyOne(note) {
    if (!Number.isInteger(note?.index) || typeof note.text !== "string" || !note.text.trim() || !["question", "clarify", "offer", "memory"].includes(note.kind)) return drop(note, "not a well-formed note")
    let text = placeRefs(note.text.trim(), note.index)
    text = text.charAt(0).toUpperCase() + text.slice(1)
    if (/\b(block|paragraph|para|section)s?\s+#?\d/i.test(text)) return drop(note, "refers to a numbered block")
    const own = wordsOf(unquoted(text)).length
    /* The model is asked for 20; only a clear overshoot is dropped. A memory note has to name the
       earlier piece and say why it matters here, so it gets more room. */
    const cap = note.kind === "memory" ? 40 : 28
    if (own > cap) return drop(note, `${own} words of the editor's own (limit ${cap})`)
    if (note.kind === "memory" && note.basis === "own" && own < 6) return drop(note, "quotes an earlier piece without saying why it matters here")
    const made = {
      index: note.index,
      kind: note.kind,
      text: text.slice(0, 280),
      ...(typeof note.at === "string" && note.at.trim() && note.kind !== "offer" ? { at: note.at.trim().slice(0, 200) } : {}),
      ...(note.serves ? { serves: note.serves } : {}),
      /* The model cannot open sources from here, so nothing it says may arrive marked as checked. */
      ...(note.kind === "memory" ? { basis: note.basis === "own" ? "own" : "recalled" } : {}),
    }
    if (note.kind === "offer") {
      const replaces = typeof note.replaces === "string" ? note.replaces : ""
      if (!replaces || !blocks.get(note.index)?.includes(replaces)) return drop(note, "offer's passage is not in that block exactly")
      const options = []
      for (const each of Array.isArray(note.options) ? note.options : []) {
        const [kept, why] = option(each, replaces)
        if (kept && !options.includes(kept)) options.push(kept)
        else if (why) console.log(`  option removed, ${why}: ${String(each).slice(0, 140)}`)
      }
      if (!options.length) return drop(note, "no wording passed the voice checks")
      Object.assign(made, { replaces, options: options.slice(0, 3) })
    }
    return made
  }

  return { tidyOne, tidy: (reply, most = 6) => (Array.isArray(reply?.notes) ? reply.notes : []).map(tidyOne).filter(Boolean).slice(0, most), dropped }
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
  const check = checker(draft)
  const give = (note) => {
    const made = check.tidyOne(note)
    if (made && count < STAGES[stage].most) say({ type: "note", note: made }), count++
  }
  try {
    if (STREAM) await stream(brief(draft), stage, noteReader(give), gone.signal)
    else for (const note of (await ask(brief(draft), stage))?.notes ?? []) give(note)
    console.log(`${new Date().toLocaleTimeString()}  ${stage}: ${draft.blocks.length} blocks in, ${count} notes out${check.dropped.length ? `, ${check.dropped.length} dropped` : ""}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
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

/* ---------- Drift: what each paragraph argues, against the point ---------- */

/* A short, separate read that runs while the writer works, so it asks for little and thinks briefly.
   It labels paragraphs and may quote one sentence. It never writes a sentence of its own: the editor
   throws away any quote that is not, word for word, in the draft. */
const DRIFT_MODEL = process.env.EDITOR_DRIFT_MODEL || MODEL
const DRIFT = `You read a draft against the one point its writer set for it. You label paragraphs; you write nothing of your own.

For each paragraph whose index is listed in "ask", say what it does:
- "point": it argues for the point, or gives evidence or a step the point needs.
- "frame": it opens, closes or sets a scene, and argues nothing either way.
- "other": it argues something the point does not hold, however good.

Then read the whole draft. If some of it argues a different point, find the one sentence in the draft that states that other point most plainly, and quote it exactly as written, character for character, with the index of its paragraph. Never paraphrase or shorten it. If the draft argues only the set point, rival is null.

Reply with one JSON object and nothing else, no code fence:
{"reads":[{"index":3,"argues":"point"}],"rival":{"index":5,"quote":"..."}}`

function driftBrief({ point = "", blocks = [], ask = [] }) {
  return [
    "Point: " + String(point).slice(0, 300),
    "Ask about: " + JSON.stringify(ask),
    "Draft, one paragraph per line, as index: text",
    ...blocks.map((block) => `${block.index}: ${String(block.text).replace(/\s+/g, " ").slice(0, 3000)}`),
  ].join("\n")
}

const jsonIn = (text) => {
  const from = text.indexOf("{")
  return from < 0 ? {} : JSON.parse(text.slice(from, text.lastIndexOf("}") + 1))
}

const askDrift = {
  async claude(message) {
    const response = await fetch(CLAUDE_URL, {
      method: "POST",
      headers: claudeHeaders(),
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        model: DRIFT_MODEL,
        max_tokens: 4000,
        ...(process.env.EDITOR_DRIFT_MODEL ? {} : { output_config: { effort: "low" } }),
        system: DRIFT,
        messages: [{ role: "user", content: message }],
      }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(`Claude answered ${response.status}: ${data?.error?.message ?? "no detail given"}`)
    return jsonIn((data.content ?? []).filter((part) => part.type === "text").map((part) => part.text).join(""))
  },
  async ollama(message) {
    const response = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(120_000),
      body: JSON.stringify({ model: DRIFT_MODEL, stream: false, format: "json", messages: [{ role: "system", content: DRIFT }, { role: "user", content: message }] }),
    }).catch(() => { throw new Error("Ollama is not answering. Is it running on this computer?") })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(`Ollama answered ${response.status}: ${data?.error ?? "no detail given"}`)
    return jsonIn(data?.message?.content ?? "{}")
  },
  /* For the tests: a fixed reply, after an optional pause. */
  async stub(message) {
    const pause = Number(process.env.EDITOR_STUB_DELAY || 0)
    if (pause) await new Promise((done) => setTimeout(done, pause))
    const reply = JSON.parse(process.env.EDITOR_STUB_DRIFT || '{"reads":[],"rival":null}')
    return reply.byPoint ? reply.byPoint[message.split("\n")[0].slice("Point: ".length)] ?? { reads: [], rival: null } : reply
  },
}[PROVIDER]

/* Only labels for paragraphs that were asked about, and only a quote that is really in the draft. */
function tidyDrift(reply, draft) {
  const asked = new Set(draft.ask)
  const textAt = new Map(draft.blocks.map((block) => [block.index, String(block.text)]))
  const reads = (Array.isArray(reply?.reads) ? reply.reads : [])
    .filter((read) => asked.has(read?.index) && ["point", "frame", "other"].includes(read?.argues))
    .map(({ index, argues }) => ({ index, argues }))
  let rival = null
  const quote = String(reply?.rival?.quote ?? "").trim()
  if (quote && textAt.get(reply.rival.index)?.includes(quote)) rival = { index: reply.rival.index, quote }
  else if (quote) console.log(`  drift: dropped a rival quote that is not word for word in paragraph ${reply.rival?.index}: “${opening(quote, 8)}”`)
  return { reads, rival }
}

async function sendDrift(res, origin, draft) {
  if (!draft.point || !Array.isArray(draft.blocks) || !draft.blocks.length) return send(res, origin, 400, { error: "A point and some text are needed." })
  draft.ask = Array.isArray(draft.ask) ? draft.ask : draft.blocks.map((block) => block.index)
  const started = Date.now()
  const result = tidyDrift(await askDrift(driftBrief(draft)), draft)
  const other = result.reads.filter((read) => read.argues === "other").length
  console.log(`${new Date().toLocaleTimeString()}  drift: ${draft.ask.length} of ${draft.blocks.length} paragraphs read, ${other} argue something else${result.rival ? ", one rival point quoted" : ""}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
  send(res, origin, 200, result)
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  if (req.method === "OPTIONS") return send(res, origin, 204, {})
  /* A browser always names the page it is calling from. Anything else on the web is turned away. */
  if (origin && !allowed(origin)) return send(res, origin, 403, { error: "This helper only answers the markdown editor." })
  if (req.method === "GET" && req.url === "/health") return send(res, origin, 200, { ok: true, provider: PROVIDER, model: MODEL })
  if (req.method !== "POST" || !["/notes", "/drift"].includes(req.url)) return send(res, origin, 404, { error: "Not found" })
  let body = ""
  for await (const chunk of req) {
    body += chunk
    if (body.length > MAX_BODY) return send(res, origin, 413, { error: "That document is too large to send." })
  }
  try {
    const draft = JSON.parse(body)
    if (req.url === "/drift") return await sendDrift(res, origin, draft)
    if (!Array.isArray(draft.blocks) || !draft.blocks.length) return send(res, origin, 400, { error: "There is no text to read yet." })
    if (draft.stream) return await sendStream(req, res, origin, draft)
    const started = Date.now()
    const stage = stageOf(draft)
    const check = checker(draft)
    const notes = check.tidy(await ask(brief(draft), stage), STAGES[stage].most)
    console.log(`${new Date().toLocaleTimeString()}  ${stage}: ${draft.blocks.length} blocks in, ${notes.length} notes out${check.dropped.length ? `, ${check.dropped.length} dropped` : ""}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
    send(res, origin, 200, { notes, provider: PROVIDER, model: MODEL })
  } catch (error) {
    console.error(String(error?.message ?? error))
    send(res, origin, 502, { error: String(error?.message ?? error) })
  }
})

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Editor helper is running at http://127.0.0.1:${PORT}`)
  console.log(`Model: ${MODEL} through ${PROVIDER}${PROVIDER === "claude" ? `, effort ${EFFORT_SET || "high (medium in Draft)"}` : ""}${PROVIDER === "claude" && !KEY ? "  (no ANTHROPIC_API_KEY found: set it and start again)" : ""}`)
  console.log("Leave this window open while you test. Press Ctrl+C to stop.")
})
