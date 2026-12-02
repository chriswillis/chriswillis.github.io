/* Shared by the five prototype pages: one demo draft, its compass, and small helpers.
   Every "model reply" in these pages was written once, by Claude, while the prototypes were being
   designed. Nothing here calls a model. */
export const COMPASS = {
  intent: "Persuade the leadership team to trial a written weekly update in place of the status meeting",
  audience: "Six department heads who like the meeting",
  point: "A written update gives everyone the hour back and leaves a better record",
}

export const TITLE = "The hour we could have back"

export const DRAFT = [
  "Every Monday at nine, twelve of us sit in the glass room and take turns saying what we did last week.",
  "I have been in that room for three years. I know who will talk longest, who will say “no blockers”, and who will answer email under the table. Nobody is behaving badly. The format asks for nothing more.",
  "Going forward, if we want to leverage the time of our most senior people, we need to recognise that a meeting whose only purpose is to transfer information from one head to eleven others, at the speed of speech, with no record afterwards except what each person happens to remember, is the most expensive way we could have chosen to do something a page of writing does better.",
  "Studies show that unnecessary meetings cost American companies $37 billion a year.",
  "When I ran the support team remotely for a year, we had no status meeting at all. People wrote two paragraphs on Friday. What surprised me was not the time we saved. It was that people started telling the truth. It is easier to write “I am stuck” than to say it in front of eleven colleagues.",
  "Trust, it turns out, is built in writing as much as in rooms. A written update is a small weekly act of candour, and candour compounds.",
  "So here is the proposal: for six weeks, replace Monday’s meeting with a written update, due Friday at four. Everyone gets the hour back, and we get a record we can search.",
  "Every Monday at nine, twelve of us could be doing something else.",
]

export const $ = (selector, root = document) => root.querySelector(selector)
export const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
export const words = (text) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length
export const sentences = (text) => text.match(/[^.!?]+[.!?]+[”"’']*\s*|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? []

/* Header, compass strip and the draft, the same on every page. Returns the paragraph elements. */
export function frame({ name, job }) {
  document.title = name + " · editor prototype"
  document.body.prepend(
    el("header", { className: "bar" },
      el("a", { href: "./", textContent: "← Prototypes" }),
      el("strong", { textContent: name }),
      el("span", { className: "job", textContent: job }),
      el("span", { className: "spacer" }),
      el("span", { className: "recorded", textContent: "Recorded model replies", title: "Written once by Claude while designing these pages. Nothing here calls a model." })
    ),
    el("section", { className: "compass", ariaLabel: "Compass" },
      el("div", {}, el("span", { textContent: "Why" }), el("b", { id: "c-intent", textContent: COMPASS.intent })),
      el("div", {}, el("span", { textContent: "For" }), el("b", { id: "c-audience", textContent: COMPASS.audience })),
      el("div", {}, el("span", { textContent: "Point" }), el("b", { id: "c-point", textContent: COMPASS.point }))
    )
  )
  const draft = $(".draft")
  draft.append(el("h1", { textContent: TITLE }))
  return DRAFT.map((text, index) => {
    const p = el("p", { textContent: text })
    p.dataset.i = index
    draft.append(p)
    return p
  })
}

/* The same compression the editor's Share link uses, so lengths here are real. */
export async function linkLength(markdown) {
  const bytes = new TextEncoder().encode(markdown)
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))
  const packed = new Uint8Array(await new Response(stream).arrayBuffer())
  return "https://cewillis.com/markdown-editor.html#d=1.".length + Math.ceil((packed.length * 4) / 3)
}
