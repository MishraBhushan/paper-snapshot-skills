#!/usr/bin/env node
// Enforces AUTHORING.md. Zero dependencies, no model calls, runs on every PR.
//
// The rule this file exists for: `## Requirements` in every SKILL.md must be byte-identical to
// the canonical block in REQUIREMENTS.md. A skill that silently drops a prerequisite fails late
// and blames the wrong thing. Everything else here is guard rails around that one check.

import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "./frontmatter.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = join(ROOT, "skills");

const ALLOWED_KEYS = new Set(["name", "description", "compatibility"]);

/** Keys from private skill loaders. Valid in a product repo, meaningless in a published skill. */
const BANNED_KEYS = ["slug", "agent", "verb", "version", "risk_class", "model_mode", "requires_approval"];

/**
 * Identifiers from the codebase this method was developed against. None of them mean anything to
 * someone installing this plugin, and a tenant slug in a public repo is a leak, not a typo.
 */
const LEAKS = [
  "lali-son",
  "lalison",
  "chaatwala",
  "semperi",
  "@nuxa/",
  "fleksa",
  "01KZEV0Y0DHHK5B1NXRXP2Y6MY",
  "01KZW76MM6MF4YPBTZJTFKSTMF",
];
const LEAK_PATTERNS = [
  /\bNuxa\b/,
  /localhost:30\d\d/,
  /\b01[A-HJKMNP-TV-Z0-9]{24}\b/, // a bare ULID is somebody's real file or node id
];

const HEADINGS = [
  "## Requirements",
  "## Quick start",
  "## Workflow",
  "## Verify",
  "## Known ceilings",
  "## Reference",
];

const MAX_LINES = 300;
const DESC_MIN_WORDS = 40;
const DESC_MAX_WORDS = 70;

const errors = [];
const fail = (skill, msg) => errors.push(`${skill}: ${msg}`);

function canonicalRequirementsBlock() {
  const text = readFileSync(join(ROOT, "REQUIREMENTS.md"), "utf8");
  const start = text.indexOf("<!-- CANONICAL:START -->");
  const end = text.indexOf("<!-- CANONICAL:END -->");
  if (start === -1 || end === -1) {
    console.error("REQUIREMENTS.md: CANONICAL:START / CANONICAL:END markers missing.");
    process.exit(1);
  }
  return text.slice(start + "<!-- CANONICAL:START -->".length, end).trim();
}

function checkDescription(skill, description) {
  if (!description) return fail(skill, "frontmatter `description` is missing.");

  const words = description.trim().split(/\s+/).length;
  if (words < DESC_MIN_WORDS || words > DESC_MAX_WORDS) {
    fail(skill, `description is ${words} words; AUTHORING.md requires ${DESC_MIN_WORDS}-${DESC_MAX_WORDS}.`);
  }
  if (!description.includes("Use when")) {
    fail(skill, 'description has no "Use when" clause, so the model has no trigger to match.');
  }
  const utterances = description.match(/"[^"]{3,}"/g) ?? [];
  if (utterances.length < 3) {
    fail(skill, `description quotes ${utterances.length} user utterance(s); at least 3 are required.`);
  }
  if (!/Does not|Do not use|For [^.]+, see `[a-z0-9-]+`/.test(description)) {
    fail(skill, "description has no negative-scope clause. With two sibling skills, this is what stops both from firing.");
  }
  if (/^(This skill|The skill)\b/i.test(description.trim())) {
    fail(skill, 'description starts with "This skill" — say what the user gets instead.');
  }
}

function checkHeadings(skill, body) {
  if (!/^# .+$/m.test(body)) fail(skill, "no H1 title.");

  let cursor = 0;
  for (const heading of HEADINGS) {
    const at = body.indexOf(`\n${heading}`, cursor);
    if (at === -1) return fail(skill, `missing or out-of-order section "${heading}".`);
    cursor = at + heading.length;
  }
}

function checkLeaks(skill, file, text) {
  const haystack = text.toLowerCase();
  for (const leak of LEAKS) {
    if (haystack.includes(leak.toLowerCase())) {
      fail(skill, `${file} leaks a private identifier: "${leak}".`);
    }
  }
  for (const pattern of LEAK_PATTERNS) {
    if (pattern.test(text)) fail(skill, `${file} matches a banned pattern: ${pattern}.`);
  }
}

function checkLinks(skill, dir, body) {
  for (const [, target] of body.matchAll(/\]\((?!https?:|mailto:|#)([^)]+)\)/g)) {
    if (!existsSync(join(dir, target.split("#")[0]))) fail(skill, `broken relative link: ${target}`);
  }
}

function noPluralReferences(skill, dir) {
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === "references") {
        fail(skill, "directory is named `references/`. This repo uses `reference/` (singular).");
      }
      walk(join(current, entry.name));
    }
  };
  walk(dir);
}

/**
 * Three manifests on purpose: `plugin.json` at the root is the open Agent Plugins standard
 * (https://agent-plugins.org), while Codex and Claude Code read their own manifests. Same plugin,
 * three readers — so they must not drift.
 */
const AGENT_PLUGINS_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const SPEC_KEYS = new Set([
  "$schema", "name", "version", "description", "author",
  "homepage", "repository", "license", "keywords", "extensions",
]);

function checkManifests() {
  const read = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));
  const spec = read("plugin.json");
  const codex = read(".codex-plugin/plugin.json");
  const claude = read(".claude-plugin/plugin.json");
  const market = read(".claude-plugin/marketplace.json");
  const pkg = read("package.json");

  if (spec.$schema !== AGENT_PLUGINS_SCHEMA) {
    fail("plugin.json", `$schema must be "${AGENT_PLUGINS_SCHEMA}".`);
  }
  // The spec's schema is closed: one unknown root key invalidates the whole manifest.
  for (const key of Object.keys(spec)) {
    if (!SPEC_KEYS.has(key)) fail("plugin.json", `unknown key "${key}" — the Agent Plugins schema is closed.`);
  }
  if (!/^[a-z0-9]([a-z0-9.-]{0,62}[a-z0-9])?$/.test(spec.name ?? "") || /--|\.\./.test(spec.name ?? "")) {
    fail("plugin.json", `name "${spec.name}" is not a valid Agent Plugins name.`);
  }
  if (spec.name !== claude.name) {
    fail("plugin.json", `name "${spec.name}" != .claude-plugin/plugin.json name "${claude.name}".`);
  }
  if (spec.name !== codex.name) {
    fail("plugin.json", `name "${spec.name}" != .codex-plugin/plugin.json name "${codex.name}".`);
  }
  if (market.plugins[0].name !== spec.name) {
    fail("marketplace.json", `entry name "${market.plugins[0].name}" != plugin name "${spec.name}".`);
  }
  if (market.plugins[0].source !== "./") {
    fail("marketplace.json", 'a single-plugin repo needs source "./" — without it, install fails.');
  }

  const versions = {
    "plugin.json": spec.version,
    ".codex-plugin/plugin.json": codex.version,
    ".claude-plugin/plugin.json": claude.version,
    "marketplace.json metadata": market.metadata.version,
    "marketplace.json entry": market.plugins[0].version,
  };
  for (const [where, version] of Object.entries(versions)) {
    if (version !== pkg.version) fail(where, `version ${version} != package.json ${pkg.version}.`);
  }
}

// ---------------------------------------------------------------------------

checkManifests();

const canonical = canonicalRequirementsBlock();

if (!existsSync(SKILLS)) {
  console.error("skills/ directory not found.");
  process.exit(1);
}

const skillDirs = readdirSync(SKILLS).filter((name) => statSync(join(SKILLS, name)).isDirectory());
if (skillDirs.length === 0) {
  console.error("skills/ contains no skills.");
  process.exit(1);
}

for (const skill of skillDirs) {
  const dir = join(SKILLS, skill);
  const skillFile = join(dir, "SKILL.md");

  if (!existsSync(skillFile)) {
    fail(skill, "no SKILL.md.");
    continue;
  }
  const text = readFileSync(skillFile, "utf8");
  const parsed = parseFrontmatter(text);
  if (!parsed) {
    fail(skill, "SKILL.md has no YAML frontmatter.");
    continue;
  }
  const { data, body } = parsed;

  if (data.name !== skill) {
    fail(skill, `frontmatter name is "${data.name}"; it must equal the directory name.`);
  }
  if (!/^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/.test(skill)) {
    fail(skill, "directory name must be lowercase letters, digits, and single hyphens.");
  }
  for (const key of Object.keys(data)) {
    if (BANNED_KEYS.includes(key)) {
      fail(skill, `frontmatter key "${key}" belongs to a private loader, not to an agent skill.`);
    } else if (!ALLOWED_KEYS.has(key)) {
      fail(skill, `unknown frontmatter key "${key}".`);
    }
  }

  checkDescription(skill, data.description);
  checkHeadings(skill, body);
  checkLinks(skill, dir, body);
  noPluralReferences(skill, dir);

  if (!body.includes(canonical)) {
    fail(skill, "`## Requirements` is not byte-identical to the canonical block in REQUIREMENTS.md. Copy it verbatim — do not link to it, do not reword it.");
  }

  const lineCount = text.split("\n").length;
  if (lineCount > MAX_LINES) {
    fail(skill, `SKILL.md is ${lineCount} lines; the limit is ${MAX_LINES}. Move detail into reference/.`);
  }
  if (!existsSync(join(dir, "reference", "gotchas.md"))) {
    fail(skill, "no reference/gotchas.md. Every ceiling found the hard way belongs there.");
  }

  checkLeaks(skill, "SKILL.md", body);
  const gotchas = join(dir, "reference", "gotchas.md");
  if (existsSync(gotchas)) checkLeaks(skill, "reference/gotchas.md", readFileSync(gotchas, "utf8"));
}

if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):\n`);
  for (const error of errors) console.error(`  ✗ ${error}`);
  console.error("");
  process.exit(1);
}

console.log(`✓ ${skillDirs.length} skill(s) pass: ${skillDirs.sort().join(", ")}`);
