---
name: route-to-paper
description: >
  Drives the Paper Snapshot Chrome extension end to end so a live, authenticated route lands in
  Paper as editable layers. Use when someone says "get this screen into Paper", "snapshot my app
  into Paper", or "mirror this route in Paper". macOS only. Does not design anything new — for a
  portable path with no extension, see `dom-capture-to-paper`.
compatibility: "macOS. Needs Paper Desktop + its MCP, the Paper Snapshot extension, a Chrome DevTools MCP, and Accessibility permission for osascript."
---

# Route to Paper

You get one Paper artboard per route, holding real frames, text, and vector nodes — the same thing
you would get by pressing the extension yourself, except the agent sets the page up, fires it,
pastes it, and then proves nothing was dropped.

This is the **fast** path. One paste replaces a whole serialization pipeline. It is also the
**fragile** path: it depends on a browser extension, on macOS, and on synthetic keystrokes landing
in the right application. Read `## Known ceilings` before promising anyone a batch of 20 routes.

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

Also required for this skill:

- **The Paper Snapshot extension**, in the same Chrome profile you drive. Confirm from disk, not
  from the toolbar — read `manifest.json` under the browser's extension directory and check the
  `commands` entry for the current shortcut. Do not assume it is still `⌘⇧P`.
- **Accessibility permission** for whatever process runs `osascript`. Confirm with
  `osascript -e 'tell application "System Events" to return name of first process whose frontmost is true'`.
  If that errors, stop: the permission is missing and only the user can grant it.

## Quick start

```
1. Pin the viewport, navigate, verify content is really there.
2. Create a target Paper file and open it.
3. One osascript: activate Chrome → shortcut → capture. One script, not three.
4. One osascript: click Paper's Edit ▸ Paste menu item.
5. Gate: text runs in == Text nodes out. Zero missing, or it is not done.
```

## Workflow

**1 — Pin the viewport and prove it took.**

Resize, then read `window.innerWidth` back from the page. If it does not equal what you asked for,
say so and stop. A window that cannot shrink to the requested width produces artboards that are
quietly wrong, and nobody notices until the batch is finished.

**2 — Navigate and confirm the page actually rendered.**

Wait for settle, then read back `location.href`, `document.title`, and the length of
`document.body.innerText`. Entrance animations mean a page can be present in the DOM and still
mid-flight visually. A redirect is information, not a failure — record where it went and why.

**3 — Create and open the destination file.**

Use the Paper MCP to create a new file and open it. Do not paste into whatever happened to be
frontmost. If the user names an existing file, read it with `get_basic_info` first.

**4 — Capture, in exactly one script.**

Activation and keystrokes must live in a single `osascript` invocation. Focus returns to the agent's
own application between separate calls, and the keys land there instead:

```bash
osascript <<'EOF'
tell application "Google Chrome" to activate
delay 0.8
tell application "System Events"
  keystroke "p" using {command down, shift down}
  delay 1.5
  keystroke return using {command down}
end tell
delay 3.5
EOF
```

Confirm the capture landed before going further — `osascript -e 'clipboard info'` should report a
large `«class HTML»` payload. An empty or text-only clipboard means the shortcut never reached the
extension.

**5 — Paste through the menu, never the keystroke.**

`keystroke "v" using {command down}` reports success and does nothing, because the canvas does not
hold keyboard focus after the file opens. Use the menu item:

```bash
osascript -e 'tell application "Paper" to activate' -e 'delay 1' \
  -e 'tell application "System Events" to tell process "Paper" to click menu item "Paste" of menu "Edit" of menu bar item "Edit" of menu bar 1'
```

**6 — Name the artboard** after the route and viewport, so a file of twenty reads as an inventory
rather than twenty things called `Frame`.

## Verify

A worker's own "looks like a match" is not evidence. Two checks, in this order:

**Text gate — mandatory.** Regex every `>text<` run out of the captured payload, HTML-unescape it,
and compare the count and content against every Text node in the artboard via `find_nodes` with
`textValue: "*"`. **Zero missing, or the import is not done.** Eyeballing misses whole sections —
below-fold cards, table rows, a footer — and the diff catches every one.

**Structural check.** `get_basic_info` must show the artboard count you expect. Any artboard with
`childCount: 0` or `height: 0` is a defect, not a quirk. Then `get_screenshot` and compare against
the live page for colour, icons, and layout.

Accept: sub-pixel text width drift, cross-engine line breaks. Fix: anything missing, overlapping,
clipped, recoloured, or collapsed.

## Known ceilings

State these in the final report rather than letting the user discover them.

- **Images are split by host.** Publicly reachable images arrive as real image nodes. Images served
  from a local dev server do **not** — Paper's renderer cannot reach it, and any avatar or logo
  falls back to whatever sits underneath, often initials. Capture against a public URL when image
  fidelity matters.
- **No design tokens.** The paste arrives with every colour as a literal. Binding to a token set is
  a separate pass with `find_nodes` + `update_styles`, and a single query never proves completion —
  loop until the count stops changing.
- **Payload is large.** Expect several hundred KB for one dense route, because the extension writes
  full longhand computed styles.
- **One runtime state.** No hover, no focus, no open menus. Set the state you want before capturing.
- **Inner-scroll routes clip.** Content below the fold imports as nodes but is clipped by the
  captured height, matching the live fold. That is faithful, not broken.
- **macOS only,** and it takes over the real keyboard while it runs.
- **The shortcut is not a contract.** It comes from the extension's manifest and can change.

## Reference

- [gotchas.md](reference/gotchas.md) — the failures that cost real time, and how each was diagnosed.
- [REQUIREMENTS.md](../../REQUIREMENTS.md) — the canonical preflight and why each line is hard.
