/**
 * Minimal YAML frontmatter reader: flat scalars plus folded (`>`) and literal (`|`) blocks.
 *
 * ponytail: no YAML dependency. Only three keys are legal (see AUTHORING.md), and the lint
 * reports an unparseable key as an unknown key rather than dropping it silently — which is the
 * failure mode a hand-rolled parser usually has.
 *
 * Shared by scripts/lint-skills.mjs and .github/scripts/sync-skills.mjs so the two can never
 * disagree about what a skill's frontmatter says.
 */
export function parseFrontmatter(text) {
  if (!text.startsWith("---\n")) return null;
  const close = text.indexOf("\n---", 4);
  if (close === -1) return null;

  const lines = text.slice(4, close).split("\n");
  const out = {};
  let key = null;

  for (const line of lines) {
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (match && !/^\s/.test(line)) {
      key = match[1];
      const raw = match[2].trim();
      const folded = raw === ">" || raw === ">-" || raw === "|" || raw === "|-";
      out[key] = folded ? "" : raw.replace(/^["']|["']$/g, "");
      continue;
    }
    if (key && /^\s+\S/.test(line)) {
      const piece = line.trim();
      out[key] = out[key] ? `${out[key]} ${piece}` : piece;
    }
  }

  return { data: out, body: text.slice(close + 4).replace(/^\n/, "") };
}

/** The quoted owner utterances embedded in a description, e.g. `"reply to this review"`. */
export function utterances(description) {
  return (description.match(/"[^"]{3,}"/g) ?? []).map((q) => q.slice(1, -1));
}

/** The description up to its `Use when` clause — what the skill does, without the triggers. */
export function summary(description) {
  return description.split(/\s*Use when\b/)[0].trim().replace(/\s+/g, " ");
}
