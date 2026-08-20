# Paper Snapshot Skills

Agent skills for getting a **live, authenticated web route into [Paper](https://paper.design) as
editable layers** — real frames, text, and vector nodes, not a screenshot.

Two skills, two paths to the same result, with different trade-offs:

| Skill | How | Best for | Costs |
|---|---|---|---|
| **`route-to-paper`** | Drives the Paper Snapshot Chrome extension end to end | One or a few screens, fastest to set up | macOS only, needs the extension, takes over the keyboard |
| **`dom-capture-to-paper`** | Serializes the rendered DOM, rebuilds it with `write_html` | Batches, unattended runs, repeatable refreshes | More steps, more moving parts |

Both finish the same way, and this is the part that matters: **a text-diff gate that must hit zero.**

## Why the gate exists

Given a captured page and a rebuilt artboard, people and agents compare them by eye and conclude
"match" while whole sections are missing — a row of cards, a below-fold catalogue, a footer. Every
such miss in this method's development was caught mechanically and none by looking.

So the definition of done is not "it looks right". It is: every text run in the capture exists as a
Text node in the artboard, zero missing. If you take one idea from this repo, take that one.

## Requirements

These are hard. A missing prerequisite fails late and blames the wrong thing — a paste that reports
success and does nothing, or a batch of artboards quietly at the wrong width.

1. **Paper Desktop installed and running.**
2. **The Paper MCP server connected** — this is what makes verification possible at all. Start Paper
   *before* the agent session; a server that was not running at startup will not be connected.
3. **A browser the agent can drive** — a Chrome DevTools MCP or equivalent that can navigate and
   evaluate scripts in the page.
4. **The route reachable and already signed in.** These skills never attempt a login. A redirect to
   a sign-in page is reported, not worked around.
5. **A viewport you pin and then verify** by reading `window.innerWidth` back from the page.

`route-to-paper` additionally needs the **Paper Snapshot extension** in the profile you drive, plus
**macOS with Accessibility permission** for `osascript`.

Full detail, and why each line is non-negotiable: [REQUIREMENTS.md](REQUIREMENTS.md).

## Install

### Codex

Ask Codex's built-in installer to install both skills from this repository:

```text
$skill-installer install both skills from https://github.com/MishraBhushan/paper-snapshot-skills
```

The repository also includes `.codex-plugin/plugin.json` for plugin distribution.

### Claude Code

```bash
claude plugin marketplace add MishraBhushan/paper-snapshot-skills
claude plugin install paper-snapshot
```

Or point any agent that reads `SKILL.md` files at `skills/`.

## Use

Ask in plain language. The skills route on intent:

- "get this screen into Paper" → `route-to-paper`
- "import all our screens into Paper" → `dom-capture-to-paper`
- "refresh the imported artboards" → `dom-capture-to-paper`

## What you will hit

Honest list, because these are cheaper to read than to discover:

- **Locally-served images do not arrive.** Paper's renderer cannot reach your dev server. Public
  URLs work. Capture against a deployed URL when image fidelity matters.
- **No design tokens.** Everything lands as literal values. Binding to a token set is a separate
  pass, and a single query never proves it finished.
- **One runtime state.** No hover, no focus, no open menus. Set the state before capturing.
- **iframes import empty.** Their content is not in the parent document.
- **`⌘V` into Paper silently does nothing.** The canvas has no keyboard focus after a file opens
  programmatically. Use the Edit ▸ Paste menu item. Full explanation in the skill's gotchas.

## Status

`v0.1.0`. Both paths have been run end to end against a real authenticated application — the
extension path on a single route with a clean 160/160 text gate, the DOM path across roughly twenty
routes. Expect rough edges outside that envelope, and please open an issue when you find one.

The `route-to-paper` AppleScript bridge exists only because Paper currently has no MCP paste
primitive and its canvas loses keyboard focus. If either is fixed upstream, that half of this repo
should get shorter — which would be a good outcome, not a regression.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AUTHORING.md](AUTHORING.md). `npm run lint` enforces the
structure, including that each skill's `## Requirements` block is byte-identical to the canonical
one.

## License

[MIT](LICENSE).

Not affiliated with Paper. "Paper" and "Paper Snapshot" belong to their owners.
