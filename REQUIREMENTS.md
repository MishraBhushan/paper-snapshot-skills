# Requirements

Every skill in this repo drives two applications that must already be running and connected. If any
line below is not true, the skill fails late and confusingly — a paste that reports success and
does nothing, or an artboard at the wrong width. Check first; the check costs seconds.

The block between the markers is copied **verbatim** into every `SKILL.md` under `## Requirements`.
`scripts/lint-skills.mjs` asserts byte-identity, so it cannot drift. Do not reword it, do not link
to it.

<!-- CANONICAL:START -->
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
<!-- CANONICAL:END -->

## Per-skill additions

`route-to-paper` also needs:

- **The Paper Snapshot Chrome extension**, installed in the same Chrome profile the agent drives.
  Confirm by reading the extension's manifest on disk rather than trusting the toolbar.
- **macOS with Accessibility permission granted** to whatever process runs `osascript`. Confirm with
  `osascript -e 'tell application "System Events" to return name of first process whose frontmost is true'` —
  if it errors, the permission is missing.

`dom-capture-to-paper` needs neither. It is the portable path.

## Why these are hard requirements

Requirement 2 has no graceful degradation: without the MCP there is no way to verify what landed,
and an unverified import is the failure mode this repo exists to prevent.

Requirement 5 looks pedantic and is not. A viewport that reports 1512 when you asked for 1440
produces artboards that are quietly the wrong size, and the error is only visible once a whole
batch is done.
