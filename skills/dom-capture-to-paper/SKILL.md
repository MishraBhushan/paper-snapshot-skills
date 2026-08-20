---
name: dom-capture-to-paper
description: >
  Serializes a live route's rendered DOM into Paper-compatible HTML, then rebuilds it with
  write_html as editable, token-bindable artboards. Use when someone says "import all our screens
  into Paper", "refresh the imported artboards", or "bring the app into Paper without the
  extension". Works on any OS. Does not need a browser extension — for the one-paste path, see
  `route-to-paper`.
compatibility: "Any OS. Needs Paper Desktop + its MCP and a Chrome DevTools MCP that can write script output to a file."
---

# DOM capture to Paper

You get one Paper artboard per route per viewport, built from the page's own computed styles and
bounding boxes — nested frames, real text runs, inline SVG with its paint inlined. No extension, no
synthetic keystrokes, no clipboard. Everything runs through MCP tools, so it batches and it repeats.

This is the **portable** path. It costs more steps than `route-to-paper` and produces a smaller
payload, and it is the only one of the two that can run unattended across many routes.

## Requirements

Confirm all of these before the first tool call. Stop and tell the user which line failed — do not
work around a missing prerequisite.

| # | Requirement | How to confirm |
|---|---|---|
| 1 | **Paper Desktop is installed and running** | `osascript -e 'tell application "System Events" to return (name of processes) contains "Paper"'` returns `true` |
| 2 | **The Paper MCP server is connected** | `list_files` returns the user's files. If the tool is missing, the plugin is not installed or the app was started after the agent session |
| 3 | **A browser the agent can drive** | A Chrome DevTools MCP (or equivalent) that can navigate and evaluate scripts in the page |
| 4 | **The target route is reachable and already authenticated** | Navigate to it and read back `location.href` plus a non-empty `document.body.innerText`. Never attempt a login; report a redirect to a sign-in page instead |
| 5 | **The viewport is pinned and verified** | After resizing, read back `window.innerWidth` in the page. A resize request that the window silently refuses is the most common cause of a wrong-width artboard |

Never paste into a file you have not identified. `get_basic_info` first, and create a new file
rather than writing into one whose contents you have not read.

On a non-macOS host, requirement 1 has no shell equivalent — confirm it through requirement 2
instead. If the MCP answers, the app is running.

## Quick start

```
1. Pin the viewport. Navigate. Screenshot and confirm content is really there.
2. Run scripts/capture.js in the page → window.__paperCap = {w,h,bg,chunks[]}.
3. Write it to a file. Sanitize unparseable colour values.
4. create_artboard at the captured size, then write_html each chunk.
5. Bind literals to tokens. Loop until the count stops falling.
6. Gate: text runs in == Text nodes out. Zero missing.
```

## Workflow

**1 — Pin the viewport, then read it back.** Never trust the resize request. Compare
`window.innerWidth` to what you asked for and stop if they differ.

**2 — Navigate, settle, and prove the page rendered.** Screenshot first. Entrance animations can
leave a page structurally present but visually mid-flight, and the capture will happily record it.
Record any redirect and skip duplicates rather than importing the same page twice.

**3 — Capture.** Evaluate [scripts/capture.js](scripts/capture.js) in the page. It walks the DOM,
and for every visible element reads `getBoundingClientRect()` and `getComputedStyle()`, emitting
absolutely-positioned divs with real text runs, `<img>` at absolute URLs, and inline SVG. Assert the
returned `w` equals your pinned width before continuing.

**4 — Persist to a file, not to the transcript.** Use the browser MCP's file-output parameter. If
the only available surface truncates its return value, store the payload on `window` and pull it in
base64 slices, verifying total length before assembling.

**5 — Sanitize.** Paper cannot parse an `oklch` hue of `none`. Replace both forms — `" none)"` with
`" 0)"`, and `"none /"` with `"0 /"` — before any write.

**6 — Build the artboard.** `create_artboard` at the captured width and height with the captured
background. **Always set an explicit pixel height.** `fit-content` collapses to zero against
absolutely-positioned children and silently yields an empty artboard.

**7 — Write in chunks.** `write_html` with `insert-children`. Past roughly 100 KB, split with
[split_tree.py](scripts/split_tree.py) and [gen_plan.py](scripts/gen_plan.py), which emit a shell
plus inserts that preserve nesting and z-order. Note that `lxml` lowercases `viewBox` — restore it,
or every SVG breaks.

**8 — Reuse repeated structure.** Headers and side rails are usually byte-identical across routes.
Build once, then clone. But clone *structure* only: duplicating a row and leaving its placeholder
text is a defect, not a shortcut. Set each field to that row's real captured value.

**9 — Bind tokens.** Read the target token set, create matching names, then migrate literals with
`find_nodes` + `update_styles`, one property class at a time so parallel workers never collide.
Swap literal for a token of the *identical* value — nothing may look different.

## Verify

**Text gate — mandatory.** Regex every `>text<` run from the sanitized capture, HTML-unescape, and
compare against every Text node in the artboard. **Zero missing.** This is the whole point of the
skill: workers report "match" on artboards that are missing entire sections, and only the diff
catches it.

**Completion is a count that stops falling.** `find_nodes` truncates its result set, so one query
never proves a migration finished. Loop: query, update every hit, re-query, repeat until zero.
Colour queries are the exception — a literal colour query also returns already-tokenized usages
that resolve to the same value, so judge those by whether any returned value is still a raw literal.

**Structural audit.** Artboard count must equal route count. Any `childCount: 0` or `height: 0`
artboard is a defect. Delete orphans from rebuilds.

## Known ceilings

- **iframes are empty.** Their content never exists in the parent document. Capture the frame's URL
  as its own route.
- **One runtime state.** No hover, no focus, no open menus.
- **Inner-scroll routes.** Document height and inner container height differ; the content imports
  fully while the artboard clips at the captured height, matching the live fold.
- **Canvas and video.** Canvas via `toDataURL` when the context is readable; video falls back to its
  poster or a placeholder box.
- **Gradient text.** `background-clip: text` does not survive, so the gradient paints the whole box
  and the words vanish. The bundled capture flattens it to the gradient's first colour — a solid
  headline, which is an approximation. Hunt for survivors by searching for text with a fully
  transparent colour; every hit is an invisible text node.
- **SVG painted by CSS classes.** The stylesheet does not travel with cloned markup, so a stroked
  ring becomes a filled blob. The bundled capture inlines computed paint onto every SVG descendant.
  Attribute-styled icon sets were never affected. Screenshot any chart or dial against the live page.

## Reference

- [gotchas.md](reference/gotchas.md) — failures found the hard way.
- [scripts/capture.js](scripts/capture.js) — the in-page serializer.
- [scripts/split_tree.py](scripts/split_tree.py) and [scripts/gen_plan.py](scripts/gen_plan.py) — chunking for large routes.
- [REQUIREMENTS.md](../../REQUIREMENTS.md) — the canonical preflight.
