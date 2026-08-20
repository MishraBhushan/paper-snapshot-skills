# Authoring a skill

Structural rules, all enforced by `npm run lint`.

## Layout

```
skills/<name>/
  SKILL.md              required, <= 300 lines
  reference/gotchas.md  required
  reference/…           optional, singular "reference", never "references"
  scripts/…             optional
```

The directory name, the frontmatter `name`, and the invocation are the same string. Lowercase,
digits, single hyphens.

## Frontmatter

Only `name`, `description`, and `compatibility` are allowed. Keys belonging to a private skill
loader — `slug`, `agent`, `verb`, `version`, `risk_class`, and friends — are rejected outright.

## The description does the routing

Between 40 and 70 words, and it must contain:

- a **"Use when"** clause,
- at least **three quoted user utterances**, in the words someone would actually type,
- a **negative-scope clause** — "Does not …" or a pointer to the sibling skill.

With two skills that both import a page into Paper, the negative clause is the only thing stopping
both from firing. Do not start with "This skill" — say what the user gets.

## Required sections, in order

```
## Requirements     ← byte-identical to REQUIREMENTS.md, copied not linked
## Quick start
## Workflow
## Verify
## Known ceilings
## Reference
```

`## Verify` is not optional and is not decorative. A skill without a mechanical check is a skill
whose failures get reported as successes.

`## Known ceilings` is where you are honest about what the method cannot do. Anything a user would
otherwise discover as a bug belongs here.

## Keep SKILL.md short

300 lines is the hard cap. Detail goes to `reference/`. A skill that has to be read in full before
the first tool call is too long to be read at all.
