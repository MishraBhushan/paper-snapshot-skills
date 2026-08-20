# Contributing

## Before you open a PR

```bash
npm run lint
```

It runs in CI on every PR and takes no dependencies and no model calls.

## The one rule that is not negotiable

Every `SKILL.md` carries a `## Requirements` section that is **byte-identical** to the canonical
block in [REQUIREMENTS.md](REQUIREMENTS.md). It is copied, never linked.

A linked file is one the model *may* read. That is not good enough for the checks that stop a run
from failing three steps later and blaming the wrong thing. The lint asserts byte-identity, so
duplication is mechanical rather than something anyone has to remember.

## What makes a good addition

A skill here should be something you have actually run end to end against a real application, with
the text gate green. Reference material belongs in `reference/gotchas.md`, and the most valuable
entries are the failures — what looked like success, why it was not, and how you found out.

Please do not add a skill that has only been reasoned about.

## What does not belong

- Anything that logs in, bypasses an auth wall, or works around a permission gate.
- Identifiers from your own codebase. The lint fails on tenant slugs, private hostnames, and bare
  file ids, but it only knows the patterns it has seen — check your diff.
- Screenshot-tracing. This repo is about editable layers; if the output is an image, it is off-topic.

## Reporting a defect

Include the route type, the viewport, which skill, and what the text gate reported. "It looked
wrong" is hard to act on; "the gate reported 12 missing text runs, all inside a below-fold table" is
a bug report someone can fix.
