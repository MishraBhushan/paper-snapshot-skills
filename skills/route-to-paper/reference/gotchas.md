# Gotchas — route-to-paper

Each of these cost real time. They are listed in the order you are likely to hit them.

## A synthetic keystroke cannot activate a browser extension

Sending the extension's shortcut through the browser's own debugging protocol does **not** work.
Those events are injected into the page renderer, one layer below the browser's command handler,
so the extension never sees them. What happens instead is worse than nothing: the application under
test receives the keys and reacts. In one case the app's own command palette opened, which looked
enough like *something happening* to be mistaken for success.

Extensions gate their page access on a genuine user gesture. That is a security boundary, not a bug
to route around. OS-level input — `osascript` posting real events through System Events — is
indistinguishable from a human, which is why it works and why it needs Accessibility permission.

## Focus does not persist between osascript calls

Activate and keystroke must be in the **same** script. Between two separate calls, focus returns to
whatever was frontmost before — usually the agent's own application. A capture command sent this way
went into a chat window and copied the last message typed there. The clipboard then held a plausible
looking payload, and the next step "succeeded" on the wrong content.

Always assert what you captured: `osascript -e 'clipboard info'` should report a large
`«class HTML»` entry. A small text-only clipboard means the capture never happened.

## ⌘V into Paper silently does nothing

This is the one that wastes the most time, because every layer reports success. The keystroke is
delivered, `osascript` exits zero, and the file stays empty. The canvas simply does not hold
keyboard focus after a file is opened programmatically.

Use the menu item instead. It is deterministic, needs no coordinates, and survives window layout:

```bash
osascript -e 'tell application "System Events" to tell process "Paper" to click menu item "Paste" of menu "Edit" of menu bar item "Edit" of menu bar 1'
```

Verify with `get_basic_info` — node count and artboard count, not a screenshot. If the count did not
move, the paste did not happen, whatever the exit code said.

## Locally-served images do not arrive

Images from public URLs come through as real image nodes. Images served by a local development
server do not: Paper's renderer cannot reach that host. The failure is quiet, because most avatar
and logo components render initials or a coloured block underneath the image, so the artboard looks
complete and is simply wrong.

If image fidelity matters, capture against a deployed URL.

## A resize request can be ignored

Asking for a 1440-wide viewport and getting 1512 is common — the window cannot shrink to the
requested size at its current position, and nothing errors. Every artboard in the batch then carries
the wrong width, and it is only obvious after the whole batch is done.

Read `window.innerWidth` back from the page every time and compare.

## The shortcut is not stable

The extension's activation shortcut lives in its manifest and can change between versions. Read it
from disk at the start of a run rather than hardcoding a key combination into the workflow.
