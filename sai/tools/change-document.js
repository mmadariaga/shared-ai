#!/usr/bin/env node

'use strict';

/**
 * change-document — the deterministic tool of the change document.
 *
 * A change document is the issue format of sai/policies/issue-format.md of one
 * crystallized change (its `## Change` section and file form are in
 * sai/policies/change-document-format.md), stored as one file: the first line is `# <title>`, the
 * description follows, and the last section is `## Change`, the metadata of the
 * change as visible `Key: value` lines. This tool owns the format: it parses a
 * document into its sections (fenced code is skipped, so a heading or a `---`
 * line inside a fence is content), validates whether the document is
 * dispatchable and names each failed check, hashes it (sha256 over the whole
 * file, line endings normalized to LF), verifies a stored file against its hash,
 * compares an amendment with the stored text, reads the sections of an issue
 * description for `/sai-explore`'s issue intake, and runs the lexical hygiene
 * pre-filter with the judgment verdicts over the whole document.
 *
 * Dispatchable: the document passes every check below and every line the
 * pre-filter flags carries a `context` verdict.
 *   - first line `# <title>` with a title, and no second level-1 heading;
 *   - only the known `##` sections, each once, in the agreed order;
 *   - the mandatory sections present and agreed (Problem, Goal, Scope,
 *     Non-goals), no optional section present but empty;
 *   - `Open questions` reads `None.` and `Maturity` reads `Ready to propose`;
 *   - the `E#`/`I#` items carry an identifier, and an `I#` appears once;
 *   - `## Change` present, with `Change name` (kebab-case) and only the known
 *     keys, each with a valid form.
 * In a slice set each document also carries at least one `I#` in
 * `Implementation notes`, every `I#` of an out-of-scope list is in scope of one
 * document, every document covers each `I#` of the set once, in order, with one
 * text, and the names and dependencies of the set are consistent. `check-set` is
 * the pre-emit check: per document what `check` reports, plus the set rules and,
 * with `--cwd`, the reference precheck of `issue-precheck.js`.
 *
 * Usage:
 *   node sai/tools/change-document.js check --document-file <path> [--verdicts-file <path>] [--slice]
 *   node sai/tools/change-document.js check-set --document-file <path> [--verdicts-file <path>] [--document-file <path> [--verdicts-file <path>] ...] [--cwd <project-root>] [--slice] [--dependency-states-file <path>]
 *   node sai/tools/change-document.js hash --document-file <path>
 *   node sai/tools/change-document.js verify-file --document-file <path> --document-hash <sha256>
 *   node sai/tools/change-document.js blockers --document-file <path>
 *   node sai/tools/change-document.js compare --stored-file <path> --document-file <path>
 *   node sai/tools/change-document.js sections [--origin <issue-url>] [--input-file <path>]  (issue description on stdin without a file)
 *   node sai/tools/change-document.js compose --input-file <issue> --output-file <path> [--backlog-origin <issue-url>] [--change-name <name>] [--explore-origin "<harness> <session>[, ...]" ...] [--specs <value>]
 *   node sai/tools/change-document.js split --document-file <path> [--document-hash <sha256>]
 *   node sai/tools/change-document.js set-origin --document-file <path> --origin <issue-url> [--replace-origin] [--harness <claude|opencode>]
 *   node sai/tools/change-document.js attach-origin [--harness <claude|opencode>] --input-file <path>
 *   node sai/tools/change-document.js plan-metadata --change <name> [--document-file <path>] [--proposal <path>] [--cwd <project-root>]
 *
 * Publication: the title line of a document is the issue title and the rest is the
 * issue description (`split`, `splitDocument`); `readSet` reads a published set and
 * `attach-origin` gives each document its child issue URL as `Backlog origin:`.
 *
 * Every verdict is one JSON object on stdout. Exit codes: 0 = valid
 * (`check`: `dispatchable` is true), 1 = violations, a failed verification, or
 * judgment pending, 2 = usage or I/O error.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const inputReader = require('./input-reader');
const usageKit = require('./usage');
const { exploreOriginHarness } = require('./openspec-yaml');

const VERDICT_VALUES = ['violation', 'context'];

/**
 * The four hygiene clauses of the dispatchable contract: what a document must
 * not request as implementation work. The ids are the single source;
 * sai/policies/block-hygiene-judgment.md lists the same ids. Each pattern is a
 * lexical pre-filter only: a match flags a line for judgment and never rejects
 * it.
 */
const HYGIENE_CLAUSES = [
  {
    id: 'planning-artifact',
    summary: 'creating the planning artifacts design.md, tasks.md, or implementation.md',
    patterns: [/(?<![\w-])(?:design|tasks|implementation)\.md\b/i],
  },
  {
    id: 'mutating-git',
    summary: 'running a mutating git command',
    patterns: [
      /\bgit\s+(?:add|commit|push|pull|branch|tag|stash|reset|rebase|merge|checkout|switch|cherry-pick|revert|clean|rm|mv|restore|apply|am)\b/i,
    ],
  },
  {
    id: 'subagent-dispatch',
    summary: 'dispatching subagents',
    patterns: [
      /\bsub-?agents?\b/i,
      /\bdispatch(?:es|ed|ing)?\s+(?:(?:a|an|the)\s+)?(?:[\w-]+\s+)?(?:worker|agent)s?\b/i,
      /\bspawn(?:s|ed|ing)?\s+(?:(?:a|an|the)\s+)?(?:[\w-]+\s+)?agents?\b/i,
    ],
  },
  {
    id: 'published-spec-edit',
    summary: 'editing published specs under openspec/specs/** as implementation work',
    patterns: [/\bopenspec\/specs\b/i],
  },
];

/**
 * The sections of a change document in their agreed order. `mandatory` sections
 * are always present; `ids` names the identifier letter of a list section;
 * `Change` is optional in an issue and required for a dispatchable document.
 */
const SECTIONS = [
  { name: 'Problem', mandatory: true },
  { name: 'Goal', mandatory: true },
  { name: 'Scope', mandatory: true },
  { name: 'Non-goals', mandatory: true, noneAllowed: true },
  { name: 'Capabilities' },
  { name: 'Terms' },
  { name: 'Edge cases', ids: 'E' },
  { name: 'Implementation notes', ids: 'I' },
  { name: 'Out-of-scope implementation notes', ids: 'I' },
  { name: 'Decisions' },
  { name: 'Alternatives considered' },
  { name: 'Trade-offs accepted' },
  { name: 'Research leads' },
  { name: 'Additional notes' },
  { name: 'Open questions', mandatory: true },
  { name: 'Maturity', mandatory: true },
  { name: 'Change' },
];

const MANDATORY_SECTIONS = SECTIONS.filter((section) => section.mandatory).map((section) => section.name);
const OPTIONAL_SECTIONS = SECTIONS.filter((section) => !section.mandatory && section.name !== 'Change').map((section) => section.name);
const MATURITY_VALUES = ['Idea', 'Scope agreed', 'Edge cases agreed', 'Ready to propose'];
const READY_MATURITY = 'Ready to propose';

/** The keys of the `## Change` section, in their documented order. */
const CHANGE_KEYS = ['Change name', 'Depends on', 'Blocked by', 'Backlog origin', 'Explore origin', 'Specs', 'Creates', 'Parent', 'Child'];

/** The `Change` keys an amendment may change without changing the agreement. */
const AMEND_METADATA_KEYS = ['Backlog origin', 'Explore origin'];

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SPECS_NONE = /^none\s*—(.*)$/;
const CREATES_ITEM = /^`([^`\n,]+)`$/;

/** The references a `Creates:` value declares: comma-separated backticked references, or null when the form is wrong. */
function parseCreates(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const items = value.split(',').map((part) => CREATES_ITEM.exec(part.trim()));
  if (items.some((item) => !item || item[1].trim() === '')) return null;
  return [...new Set(items.map((item) => item[1].trim()))];
}
const NOT_AGREED = /^not agreed yet\.?$/i;
const NONE = /^(?:none|n\/a)\.?$/i;
const NOT_AGREED_OR_NONE = /^(?:not agreed yet|none|n\/a)\.?$/i;
const EXPLORE_ORIGIN_FORM = '"<harness> <sessionID>[, <harness> <sessionID>…]" (harness: opencode or claude; an entry without one inherits the previous entry\'s)';

function normalize(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n');
}

function violation(line, problem, detail) {
  return { line, problem, detail };
}

/**
 * Whether the text is a `Ready to Propose` block, the retired crystallized
 * format: a `## Ready to Propose` heading line, or the block's bold
 * `**Change name**:` field label. A block is rejected, never converted.
 */
const RETIRED_FORMAT_DETAIL = 'the "Ready to Propose" block is a retired format; a change is crystallized as a change document (first line "# <title>"), and a block is rejected, never converted';

function isRetiredBlockFormat(text) {
  const normalized = normalize(text);
  return /^\s*##[ \t]+Ready to Propose\b/m.test(normalized) || /^\s*\*\*Change name\*\*[ \t]*:/m.test(normalized);
}

/** sha256 hex of a document's text (newlines normalized to LF); it covers the whole file. */
function hashDocument(text) {
  return crypto.createHash('sha256').update(normalize(text), 'utf8').digest('hex');
}

/**
 * The explore-origin value: `<harness> <id>[, [<harness> ]<id>…]`, harness `opencode`
 * (`ses_…`) or `claude` (a UUID). The first entry names its harness; a later entry
 * without one inherits the previous entry's. Returns the bare ids in order, or null.
 */
function parseExploreOrigin(value) {
  const ids = [];
  let harness = null;
  for (const entry of value.split(', ')) {
    const parts = entry.split(' ');
    if (parts.length > 2 || parts.some((part) => part === '')) return null;
    if (parts.length === 2) {
      if (!['opencode', 'claude'].includes(parts[0])) return null;
      harness = parts[0];
    }
    const id = parts[parts.length - 1];
    if (harness === null || exploreOriginHarness(id) !== harness) return null;
    ids.push(id);
  }
  return ids;
}

/** The canonical issue URL of a backlog origin, or null when the value is not one. */
function canonicalBacklogOrigin(value) {
  try {
    const identity = require('./backlog-slice-identity');
    return identity.normalize(value, identity.platformFor(value)) === value ? value : null;
  } catch {
    return null;
  }
}

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;

function cleanHeading(text) {
  return text.replace(/[*_`]/g, '').trim();
}

/**
 * Parse Markdown into its sections. Fenced code blocks are content: a heading
 * or a `---` line inside a fence starts and separates nothing.
 *
 * Document mode (the default): line 1 is the `# <title>` line, every later
 * level-1 heading is a second document (`extraTitles`), a `##` heading starts a
 * section, and deeper headings are content of their section. Lenient mode (the
 * issue intake of historical descriptions) makes every heading start a section.
 *
 * Each section is `{ key, heading, line, bodyStart, body, fenced }`: `key` is
 * the lowercase cleaned heading, `body` its raw lines and `fenced` which of them
 * are inside a fenced block. A heading that repeats keeps every occurrence in
 * `sections`; `first(key)` of the result is the first one.
 */
function parseIssueSections(text, { lenient = false } = {}) {
  const lines = normalize(text).split('\n');
  const doc = { lines, title: null, titleLine: null, titleProblem: null, extraTitles: [], sections: [] };
  let start = 0;
  if (!lenient) {
    const titleMatch = /^#(?:[ \t]+(.*))?$/.exec(lines[0] ?? '');
    if (titleMatch) {
      doc.titleLine = 1;
      doc.title = (titleMatch[1] || '').replace(/[ \t]+#+[ \t]*$/, '').trim();
      doc.titleProblem = doc.title === '' ? 'EMPTY_TITLE' : null;
      start = 1;
    } else {
      doc.titleProblem = 'MISSING_TITLE';
    }
  }
  let fence = null;
  let current = null;
  const push = (line, fenced) => {
    if (current) {
      current.body.push(line);
      current.fenced.push(fenced);
    }
  };
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      push(line, true);
      const close = new RegExp(`^ {0,3}${fence.char === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`).test(line);
      if (close) fence = null;
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      fence = { char: open[1][0], length: open[1].length };
      push(line, true);
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const level = heading[1].length;
      if (!lenient && level === 1) {
        doc.extraTitles.push(i + 1);
        current = null;
        continue;
      }
      if (lenient || level === 2) {
        const text = cleanHeading(heading[2]);
        current = { key: text.toLowerCase(), heading: text, level, line: i + 1, bodyStart: i + 2, body: [], fenced: [] };
        doc.sections.push(current);
        continue;
      }
    }
    push(line, false);
  }
  doc.first = (key) => doc.sections.find((section) => section.key === key) || null;
  return doc;
}

/** `{ lowercase heading -> body lines }` of the first occurrence of each section: the reading of the issue intake. */
function sectionMap(parsed) {
  const map = new Map();
  for (const section of parsed.sections) {
    if (!map.has(section.key)) map.set(section.key, section.body);
  }
  return map;
}

/**
 * The lines of a section with HTML comments removed (outside fences): `{ text, line, fenced }`
 * per line, the line number counted in the whole document. Blank results are kept so the line numbers stay.
 */
function visibleLines(section) {
  const out = [];
  let inComment = false;
  section.body.forEach((raw, index) => {
    const line = section.bodyStart + index;
    if (section.fenced[index]) {
      out.push({ text: raw, line, fenced: true });
      return;
    }
    let rest = raw;
    let text = '';
    while (rest !== '') {
      if (inComment) {
        const end = rest.indexOf('-->');
        if (end === -1) { rest = ''; break; }
        inComment = false;
        rest = rest.slice(end + 3);
      } else {
        const begin = rest.indexOf('<!--');
        if (begin === -1) { text += rest; rest = ''; break; }
        text += rest.slice(0, begin);
        inComment = true;
        rest = rest.slice(begin + 4);
      }
    }
    out.push({ text, line, fenced: false });
  });
  return out;
}

/** One-line text of a section: non-empty visible lines joined, list markers dropped. */
function visibleText(section) {
  return visibleLines(section)
    .map((entry) => entry.text.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, ''))
    .filter((text) => text !== '')
    .join(' ');
}

/** The list items of a section: a column-0 bullet or paragraph line starts an item, an indented line continues it. */
function listItems(section) {
  const items = [];
  for (const entry of visibleLines(section)) {
    if (entry.fenced || entry.text.trim() === '') continue;
    const bullet = /^(?:[-*+]|\d+[.)])[ \t]+(.*\S)[ \t]*$/.exec(entry.text);
    if (bullet) items.push({ text: bullet[1], line: entry.line });
    else if (/^\s/.test(entry.text) && items.length > 0) items[items.length - 1].text += ` ${entry.text.trim()}`;
    else items.push({ text: entry.text.trim(), line: entry.line });
  }
  return items;
}

function itemId(text, letter) {
  const match = new RegExp(`^(?:\\*\\*)?(${letter}\\d+)(?:\\*\\*)?(?=[\\s:.)\\-\\u2013]|$)`).exec(text);
  return match ? match[1] : null;
}

/** The lexical pre-filter: every (line, clause) pair the patterns match in the document. */
function flagDocument(lines) {
  const flagged = [];
  lines.forEach((text, index) => {
    for (const clause of HYGIENE_CLAUSES) {
      if (clause.patterns.some((pattern) => pattern.test(text))) flagged.push({ line: index + 1, clause: clause.id });
    }
  });
  return flagged;
}

/**
 * Resolve the judgment verdicts against the flagged lines. A flagged line is
 * cleared only by a `context` verdict that carries evidence; a `violation`
 * verdict, a missing verdict, a verdict for a line that is not flagged, and a
 * malformed verdict each keep the document from being dispatchable.
 */
function resolveJudgment(flagged, verdicts) {
  const invalid = [];
  const entries = [];
  (Array.isArray(verdicts) ? verdicts : []).forEach((raw, i) => {
    const ok = raw && typeof raw === 'object'
      && Number.isInteger(raw.line) && raw.line > 0
      && typeof raw.clause === 'string'
      && HYGIENE_CLAUSES.some((clause) => clause.id === raw.clause)
      && VERDICT_VALUES.includes(raw.verdict)
      && typeof raw.evidence === 'string' && raw.evidence.trim() !== '';
    if (ok) entries.push({ line: raw.line, clause: raw.clause, evidence: raw.evidence, verdict: raw.verdict });
    else invalid.push({ position: i + 1, detail: 'verdict needs integer line, known clause, verdict violation|context, and non-empty evidence' });
  });

  const flaggedKeys = new Set(flagged.map((f) => `${f.line}:${f.clause}`));
  const byKey = new Map();
  const unknown = [];
  for (const entry of entries) {
    const key = `${entry.line}:${entry.clause}`;
    if (!flaggedKeys.has(key)) {
      unknown.push({ line: entry.line, clause: entry.clause });
      continue;
    }
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(entry);
  }

  const pending = [];
  const violations = [];
  const cleared = [];
  for (const f of flagged) {
    const found = byKey.get(`${f.line}:${f.clause}`);
    if (!found) {
      pending.push({ line: f.line, clause: f.clause });
      continue;
    }
    const bad = found.find((entry) => entry.verdict === 'violation');
    if (bad) violations.push({ line: f.line, clause: f.clause, evidence: bad.evidence });
    else cleared.push({ line: f.line, clause: f.clause, evidence: found[0].evidence, verdict: 'context' });
  }
  return {
    ok: invalid.length === 0 && unknown.length === 0 && pending.length === 0 && violations.length === 0,
    pending,
    violations,
    unknown,
    invalid,
    cleared,
  };
}

/**
 * The entries of a reference key (`Depends on`, `Blocked by`, `Parent`, `Child`): `None`, or comma-separated
 * change names or canonical issue URLs. Returns null when one entry is neither (a short reference such as `#17` is not).
 */
function parseReferenceList(value) {
  if (/^none$/i.test(value)) return [];
  const parts = value.split(',').map((part) => part.trim());
  return parts.every((part) => KEBAB_CASE.test(part) || canonicalBacklogOrigin(part)) ? parts : null;
}

// Compare issue identities without changing the URL that travels with the agreement.
function blockerIdentity(url) {
  const platform = require('./backlog-slice-identity').platformFor(url);
  if (platform === 'azuredevops') {
    const { organization, number } = require('./from-backlog-azuredevops').resolveLink(url);
    return `${organization.toLowerCase()}/${number}`;
  }
  if (platform === 'github') return url.toLowerCase();
  return url.replace(/\/-\/work_items\/(\d+)$/, '/-/issues/$1');
}

// The identity two reference entries share: a change name, or the identity of an issue URL.
const referenceIdentity = (entry) => (KEBAB_CASE.test(entry) ? `name:${entry}` : `url:${blockerIdentity(entry)}`);

/** The `## Change` section: its `Key: value` lines, the violations of their forms, and the parsed change. */
function readChangeSection(section, violations) {
  const change = { name: null, depends_on: [], blocked_by: [], backlog_origin: null, explore_origin: [], specs_none: false, specs_reason: null, skip_specs: false, creates: [], parent: null, children: [] };
  if (!section) {
    violations.push(violation(1, 'MISSING_CHANGE_SECTION', 'the document has no "## Change" section'));
    violations.push(violation(1, 'MISSING_CHANGE_NAME', 'the "## Change" section must carry a "Change name:" line'));
    return change;
  }
  const seen = new Map();
  for (const entry of visibleLines(section)) {
    if (entry.fenced || entry.text.trim() === '') continue;
    const match = /^\s*(?:[-*+][ \t]+)?([A-Za-z][A-Za-z ]*?)[ \t]*:[ \t]*(.*?)[ \t]*$/.exec(entry.text);
    if (!match) {
      violations.push(violation(entry.line, 'INVALID_CHANGE_LINE', `"## Change" lines read "Key: value": ${entry.text.trim()}`));
      continue;
    }
    const [, key, value] = match;
    if (!CHANGE_KEYS.includes(key)) {
      violations.push(violation(entry.line, 'UNKNOWN_CHANGE_KEY', `unknown key "${key}" in "## Change" (known keys: ${CHANGE_KEYS.join(', ')})`));
      continue;
    }
    if (seen.has(key)) {
      violations.push(violation(entry.line, 'DUPLICATE_CHANGE_KEY', `key "${key}" appears more than once in "## Change"`));
      continue;
    }
    seen.set(key, { value, line: entry.line });
  }

  const name = seen.get('Change name');
  if (!name) {
    violations.push(violation(section.line, 'MISSING_CHANGE_NAME', 'the "## Change" section must carry a "Change name:" line'));
  } else if (!KEBAB_CASE.test(name.value)) {
    violations.push(violation(name.line, 'INVALID_CHANGE_NAME', `change name "${name.value}" must be kebab-case`));
  } else {
    change.name = name.value;
  }

  const depends = seen.get('Depends on');
  const dependencies = depends && depends.value !== '' ? parseReferenceList(depends.value) : null;
  if (depends) {
    if (!dependencies) {
      violations.push(violation(depends.line, 'DEPENDENCY_FORMAT', 'Depends on reads comma-separated change names or issue URLs, or None'));
    } else if (new Set(dependencies.map(referenceIdentity)).size !== dependencies.length) {
      violations.push(violation(depends.line, 'DUPLICATE_DEPENDENCY', 'an immediate dependency may appear only once'));
    } else if (change.name && dependencies.includes(change.name)) {
      violations.push(violation(depends.line, 'SELF_DEPENDENCY', `${change.name} cannot depend on itself`));
    } else {
      change.depends_on = dependencies;
    }
  }

  const specs = seen.get('Specs');
  if (specs) {
    const declaration = SPECS_NONE.exec(specs.value);
    if (!declaration) {
      violations.push(violation(specs.line, 'INVALID_SPECS_FIELD', 'Specs reads "none — <reason>"'));
    } else if (declaration[1].trim() === '') {
      violations.push(violation(specs.line, 'EMPTY_SPECS_REASON', 'Specs: none needs a reason after the dash'));
    } else {
      change.specs_none = true;
      change.specs_reason = declaration[1].trim();
      change.skip_specs = true;
    }
  }

  const creates = seen.get('Creates');
  if (creates) {
    const declared = parseCreates(creates.value);
    if (declared) change.creates = declared;
    else violations.push(violation(creates.line, 'INVALID_CREATES', 'Creates reads comma-separated backticked references, such as `src/new-file.js`, `NewClass`'));
  }

  const backlog = seen.get('Backlog origin');
  if (backlog) {
    const url = backlog.value === '' ? null : canonicalBacklogOrigin(backlog.value);
    if (url) change.backlog_origin = url;
    else violations.push(violation(backlog.line, 'INVALID_BACKLOG_ORIGIN', 'Backlog origin must be a canonical GitHub, GitLab or Azure DevOps issue URL'));
  }

  // A reference that names the document's own Backlog origin is refused on Depends on and on Blocked by.
  const isOrigin = (entry) => change.backlog_origin !== null && !KEBAB_CASE.test(entry) && blockerIdentity(entry) === blockerIdentity(change.backlog_origin);
  if (depends && change.depends_on.some(isOrigin)) {
    violations.push(violation(depends.line, 'DEPENDENCY_IS_ORIGIN', 'Depends on cannot name the document\'s own Backlog origin'));
    change.depends_on = [];
  }

  const blocked = seen.get('Blocked by');
  if (blocked) {
    const blockers = parseReferenceList(blocked.value);
    if (!blockers) {
      violations.push(violation(blocked.line, 'INVALID_BLOCKED_BY', 'Blocked by reads None or comma-separated change names or full issue URLs in the canonical Backlog origin form, such as https://github.com/owner/repo/issues/17'));
    } else if (new Set(blockers.map(referenceIdentity)).size !== blockers.length) {
      violations.push(violation(blocked.line, 'DUPLICATE_BLOCKER', 'an issue may appear only once on Blocked by'));
    } else if (blockers.some(isOrigin)) {
      violations.push(violation(blocked.line, 'BLOCKER_IS_ORIGIN', 'Blocked by cannot name the document\'s own Backlog origin'));
    } else {
      change.blocked_by = blockers;
    }
  }

  // Parent holds one change name or issue URL; Child holds one or more, each once. Both are informative links.
  const parent = seen.get('Parent');
  if (parent) {
    const parents = parseReferenceList(parent.value);
    if (!parents || parents.length > 1 || parent.value === '') {
      violations.push(violation(parent.line, 'INVALID_PARENT', 'Parent reads one change name or one issue URL, or None'));
    } else {
      change.parent = parents[0] || null;
    }
  }
  const child = seen.get('Child');
  if (child) {
    const children = parseReferenceList(child.value);
    if (!children) {
      violations.push(violation(child.line, 'INVALID_CHILD', 'Child reads comma-separated change names or issue URLs, or None'));
    } else if (new Set(children.map(referenceIdentity)).size !== children.length) {
      violations.push(violation(child.line, 'DUPLICATE_CHILD', 'a child may appear only once on Child'));
    } else {
      change.children = children;
    }
  }

  const explore = seen.get('Explore origin');
  if (explore) {
    const sessions = explore.value === '' ? null : parseExploreOrigin(explore.value);
    if (sessions) change.explore_origin = sessions;
    else violations.push(violation(explore.line, 'INVALID_EXPLORE_ORIGIN', `Explore origin must read ${EXPLORE_ORIGIN_FORM}`));
  }
  return change;
}

/**
 * The structural checks of one document (no judgment). `sliced` marks a member
 * of a slice set, which owes at least one in-scope `I#`.
 */
function checkStructure(text, { sliced = false } = {}) {
  const doc = parseIssueSections(text);
  const violations = [];

  if (isRetiredBlockFormat(text)) violations.push(violation(1, 'RETIRED_FORMAT', RETIRED_FORMAT_DETAIL));
  if (doc.titleProblem === 'MISSING_TITLE') violations.push(violation(1, 'MISSING_TITLE', 'the first line must be "# <title>"'));
  if (doc.titleProblem === 'EMPTY_TITLE') violations.push(violation(1, 'EMPTY_TITLE', 'the title after "# " must not be empty'));
  for (const line of doc.extraTitles) {
    violations.push(violation(line, 'MULTIPLE_DOCUMENTS', 'a second "# " heading starts a second document; one file holds one document'));
  }

  const rank = new Map(SECTIONS.map((section, i) => [section.name.toLowerCase(), i]));
  const present = new Map();
  let highest = -1;
  for (const section of doc.sections) {
    if (!rank.has(section.key)) {
      violations.push(violation(section.line, 'UNKNOWN_SECTION', `unknown section "## ${section.heading}"`));
      continue;
    }
    if (present.has(section.key)) {
      violations.push(violation(section.line, 'DUPLICATE_SECTION', `section "## ${section.heading}" appears more than once`));
      continue;
    }
    present.set(section.key, section);
    const position = rank.get(section.key);
    if (position < highest) {
      violations.push(violation(section.line, 'WRONG_SECTION_ORDER', `section "## ${section.heading}" is out of the agreed order`));
    } else {
      highest = position;
    }
  }

  for (const definition of SECTIONS) {
    const section = present.get(definition.name.toLowerCase());
    if (!section) {
      if (definition.mandatory) violations.push(violation(1, 'MISSING_SECTION', `required section "## ${definition.name}" is missing`));
      continue;
    }
    if (definition.name === 'Change') continue;
    const sectionText = visibleText(section);
    if (sectionText === '') {
      violations.push(violation(section.line, 'EMPTY_SECTION', `section "## ${section.heading}" is empty${definition.mandatory ? '' : '; omit an empty optional section'}`));
      continue;
    }
    if (definition.mandatory && definition.name !== 'Open questions' && definition.name !== 'Maturity' && NOT_AGREED.test(sectionText)) {
      violations.push(violation(section.line, 'NOT_AGREED', `section "## ${section.heading}" reads "Not agreed yet."`));
    } else if (!definition.mandatory && NONE.test(sectionText)) {
      violations.push(violation(section.line, 'EMPTY_SECTION', `section "## ${section.heading}" says none; omit an empty optional section`));
    } else if (definition.mandatory && !definition.noneAllowed && definition.name !== 'Open questions' && definition.name !== 'Maturity' && NONE.test(sectionText)) {
      violations.push(violation(section.line, 'EMPTY_SECTION', `section "## ${section.heading}" has no agreed content`));
    }
  }

  const maturity = present.get('maturity');
  if (maturity) {
    const value = visibleText(maturity).replace(/[*_`]/g, '').replace(/\.$/, '').trim();
    if (value.toLowerCase() !== READY_MATURITY.toLowerCase()) {
      violations.push(violation(maturity.line, 'MATURITY_NOT_READY', `Maturity must read "${READY_MATURITY}", not "${value}"`));
    }
  }
  const questions = present.get('open questions');
  if (questions) {
    const value = visibleText(questions);
    if (value !== '' && !/^none\.?$/i.test(value)) {
      violations.push(violation(questions.line, 'OPEN_QUESTIONS_PRESENT', 'Open questions must read "None."'));
    }
  }

  const ids = { E: [], I: [], O: [] };
  for (const definition of SECTIONS.filter((entry) => entry.ids)) {
    const section = present.get(definition.name.toLowerCase());
    if (!section) continue;
    for (const item of listItems(section)) {
      if (NONE.test(item.text)) continue;
      const id = itemId(item.text, definition.ids);
      if (!id) {
        violations.push(violation(item.line, 'UNIDENTIFIED_ITEM', `"${definition.name}" item has no ${definition.ids}# identifier: ${item.text}`));
        continue;
      }
      ids[definition.name === 'Out-of-scope implementation notes' ? 'O' : definition.ids].push({ id, line: item.line });
    }
  }
  const seenIds = new Set();
  for (const entry of ids.I.concat(ids.O)) {
    if (seenIds.has(entry.id)) {
      violations.push(violation(entry.line, 'DUPLICATE_IMPLEMENTATION_ITEM', `"${entry.id}" must appear exactly once across "Implementation notes" and "Out-of-scope implementation notes"`));
    }
    seenIds.add(entry.id);
  }
  if (sliced && ids.I.length === 0) {
    const section = present.get('implementation notes');
    violations.push(violation(section ? section.line : 1, 'NO_IMPLEMENTATION_ITEM', 'a document of a slice set carries at least one "I#" in "Implementation notes"'));
  }

  const change = readChangeSection(present.get('change'), violations);
  return {
    doc,
    change,
    violations,
    sections: [...present.values()].map((section) => section.heading),
    edge_cases: ids.E.map((entry) => entry.id),
    implementation_notes: ids.I.map((entry) => entry.id),
    out_of_scope_notes: ids.O.map((entry) => entry.id),
  };
}

/**
 * Check one document: the structural result, the hygiene pre-filter over every
 * line, and the judgment of the optional verdicts. `ok` is the deterministic
 * structural result; `dispatchable` also needs the judgment to be clean.
 */
function checkDocument(text, { verdicts = [], sliced = false } = {}) {
  const structure = checkStructure(text, { sliced });
  const flagged = flagDocument(structure.doc.lines);
  const judgment = resolveJudgment(flagged, verdicts);
  const ok = structure.violations.length === 0;
  return {
    ok,
    profile: 'document',
    title: structure.doc.title,
    name: structure.change.name,
    hash: hashDocument(text),
    change: structure.change,
    sections: structure.sections,
    edge_cases: structure.edge_cases,
    implementation_notes: structure.implementation_notes,
    out_of_scope_notes: structure.out_of_scope_notes,
    violations: structure.violations,
    flagged,
    judgment,
    dispatchable: ok && judgment.ok,
  };
}

/**
 * The text of a document with the closed dependencies removed from its
 * `Depends on:` line; `None` when no dependency remains.
 */
function removeClosedDependencies(text, closed) {
  const remaining = checkDocument(text).change.depends_on.filter((name) => !closed.includes(name));
  return setChangeLine(text, 'Depends on', remaining.length ? remaining.join(', ') : 'None');
}

/** The text of a document with the delivered blockers removed from its `Blocked by:` line; `None` when none remains. */
function removeDeliveredBlockers(text, delivered) {
  const remaining = checkDocument(text).change.blocked_by.filter((url) => !delivered.includes(url));
  return setChangeLine(text, 'Blocked by', remaining.length ? remaining.join(', ') : 'None');
}

/**
 * The `I#` items of a document in the order they are written: `{ id, text, section }`, `section` being
 * `in` (Implementation notes) or `out` (Out-of-scope implementation notes). Items without an identifier are skipped.
 */
function implementationItemsOf(text) {
  const doc = parseIssueSections(text);
  const items = [];
  for (const [key, section] of [['implementation notes', 'in'], ['out-of-scope implementation notes', 'out']]) {
    const found = doc.first(key);
    if (!found) continue;
    for (const item of listItems(found)) {
      const id = itemId(item.text, 'I');
      if (id) items.push({ id, text: item.text.replace(/\s+/g, ' ').trim(), section });
    }
  }
  return items;
}

const idNumber = (id) => Number(id.slice(1));

/**
 * The implementation-item rules of a set of two or more documents: every document covers the union of the set's
 * `I#` ids across its two implementation sections (`IMPLEMENTATION_ITEM_NOT_COVERED`), each section lists its ids in
 * ascending global order (`IMPLEMENTATION_ITEM_ORDER`), and one id has the same text in every document
 * (`IMPLEMENTATION_ITEM_TEXT_DIFFERS`). Exactly once per document is `DUPLICATE_IMPLEMENTATION_ITEM` of each document.
 */
function implementationCoverage(texts) {
  const violations = [];
  const perDocument = texts.map(implementationItemsOf);
  const union = [...new Set(perDocument.flat().map((item) => item.id))].sort((a, b) => idNumber(a) - idNumber(b));
  const firstText = new Map();
  perDocument.forEach((items, index) => {
    const document = index + 1;
    const own = new Set(items.map((item) => item.id));
    const absent = union.filter((id) => !own.has(id));
    if (absent.length) {
      violations.push(Object.assign(violation(1, 'IMPLEMENTATION_ITEM_NOT_COVERED', `document ${document} lists ${absent.join(', ')} in neither "Implementation notes" nor "Out-of-scope implementation notes": every document covers each "I#" of the set exactly once across the two sections`), { document }));
    }
    for (const section of ['in', 'out']) {
      const ids = items.filter((item) => item.section === section).map((item) => item.id);
      const sorted = ids.slice().sort((a, b) => idNumber(a) - idNumber(b));
      if (ids.join(',') !== sorted.join(',')) {
        const heading = section === 'in' ? 'Implementation notes' : 'Out-of-scope implementation notes';
        violations.push(Object.assign(violation(1, 'IMPLEMENTATION_ITEM_ORDER', `document ${document} lists "${heading}" as ${ids.join(', ')}; each section keeps the global order ${sorted.join(', ')}`), { document }));
      }
    }
    for (const item of items) {
      if (!firstText.has(item.id)) {
        firstText.set(item.id, { text: item.text, document });
        continue;
      }
      const first = firstText.get(item.id);
      if (first.text !== item.text && !first.reported?.has(document)) {
        violations.push(Object.assign(violation(1, 'IMPLEMENTATION_ITEM_TEXT_DIFFERS', `"${item.id}" of document ${document} reads differently from document ${first.document}: the same "I#" has the same text in every document`), { document }));
        first.reported = (first.reported || new Set()).add(document);
      }
    }
  });
  return violations;
}

/** The reference precheck of one document (`issue-precheck.js` logic): `{checked, missing, unchecked}`, or `{missing: [], unchecked: null, error}`. */
function documentReferences(text, cwd) {
  try {
    const { checkIssue } = require('./issue-precheck');
    const { checked, unchecked, missing } = checkIssue(text, { cwd });
    return { checked, missing, unchecked };
  } catch (error) {
    return { missing: [], unchecked: null, error: error.message };
  }
}

/**
 * Check a set of change documents, one document included: each document structurally with its hygiene judgment
 * (as a member of a slice set when there is more than one, or when `slice` is set), unique change names, the
 * implementation items of a set of two or more (every out-of-scope `I#` in scope of one document, plus
 * `implementationCoverage`), and the dependencies (present, acyclic, stable order).
 *
 * `states` maps a dependency name outside the set to `{state, reason}` as read by
 * `readDependencyStates`. A dependency whose state is `closed` is removed from its
 * document's `Depends on:` before the checks; the rewritten texts come back in
 * `texts`, and each removal in `removed`. Any other out-of-set dependency stays,
 * with its state and reason in `dependencies`; a change name also fails `MISSING_DEPENDENCY`, an issue URL does not.
 *
 * `coverage` adds the `implementationCoverage` rules of a crystallized set (the `check-set` command and the document
 * emit); publication reads of a stored or refined set (`readSet`) leave them out.
 *
 * `verdicts` holds the verdict list of each document by position (`null` or absent: none) and `verdictErrors` the
 * reason a document's verdicts file could not be read. With `cwd`, each document also carries `references`, the
 * reference precheck against that project root; references never change `ok` or `dispatchable`.
 */
function checkSet(texts, states = new Map(), { verdicts = [], verdictErrors = [], slice = false, cwd = null, coverage = false, slices = [] } = {}) {
  const setLevel = texts.length > 1;
  const sliced = setLevel || slice;
  // One member of a larger set re-checked alone: its dependencies live in the rest of the set, so none is judged here.
  const memberAlone = slice && texts.length === 1;
  const parsed = texts.map((text) => checkDocument(text, { sliced }));
  const declared = new Set(parsed.map((check) => check.name).filter((name) => name !== null));
  const resolve = setReferenceNames(parsed, slices);
  const removed = [];
  const rewritten = texts.map((text, index) => {
    const closed = memberAlone ? [] : parsed[index].change.depends_on.filter((entry) => !declared.has(resolve(entry)) && states.get(entry)?.state === 'closed');
    for (const name of closed) removed.push({ document: index + 1, name });
    const afterDependencies = closed.length ? removeClosedDependencies(text, closed) : text;
    // A delivered blocker is no longer a prerequisite: it leaves the line as a closed dependency does. Others stay.
    const delivered = checkDocument(afterDependencies).change.blocked_by.filter((url) => states.get(url)?.state === 'closed');
    for (const url of delivered) removed.push({ document: index + 1, blocker: url });
    return delivered.length ? removeDeliveredBlockers(afterDependencies, delivered) : afterDependencies;
  });
  const checks = rewritten.map((text, index) => {
    const check = checkDocument(text, { sliced, verdicts: verdicts[index] || [] });
    if (verdictErrors[index]) {
      check.violations.push(violation(1, 'VERDICTS_UNPARSEABLE', `the verdicts file must be a JSON array: ${verdictErrors[index]}`));
      check.ok = false;
      check.dispatchable = false;
    }
    // A URL that names a member's Backlog origin is that member's name; any other URL is an external reference.
    check.change.depends_on = check.change.depends_on.map(resolve);
    return check;
  });
  const violations = [];
  if (texts.length === 0) violations.push(violation(1, 'NO_DOCUMENT', 'the set holds no document'));

  const names = checks.map((check) => check.name).filter((name) => name !== null);
  const counts = new Map();
  for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
  for (const [name, count] of counts) {
    if (count > 1) violations.push(violation(1, 'DUPLICATE_CHANGE_NAME', `change name "${name}" appears in ${count} documents`));
  }

  if (setLevel) {
    const owned = new Set(checks.flatMap((check) => check.implementation_notes));
    checks.forEach((check, index) => {
      for (const id of check.out_of_scope_notes) {
        if (!owned.has(id)) violations.push(violation(1, 'UNOWNED_IMPLEMENTATION_ITEM', `"${id}" of document ${index + 1} is in scope of no document: every implementation item appears under "Implementation notes" of at least one document`));
      }
    });
    if (coverage) violations.push(...implementationCoverage(rewritten));
  }

  const byName = new Map(checks.filter((check) => check.name).map((check) => [check.name, check]));
  const dependencies = [];
  const blockers = [];
  for (const check of checks) {
    for (const url of check.change.blocked_by) {
      const known = states.get(url) || { state: 'unknown', reason: 'no state was read' };
      blockers.push({ document: check.name, url, state: known.state, reason: known.reason });
    }
    for (const dependency of new Set(check.change.depends_on)) {
      if (check.change.depends_on.filter((entry) => entry === dependency).length > 1) {
        violations.push(violation(1, 'DUPLICATE_DEPENDENCY', `${check.name} names ${dependency} more than once on Depends on: a change name and the URL of its issue are one dependency`));
      }
      if (byName.has(dependency) || memberAlone) continue;
      const known = states.get(dependency) || { state: 'unknown', reason: 'no state was read' };
      dependencies.push({ document: check.name, name: dependency, state: known.state, reason: known.reason });
      // An external URL is read for its state only: it never raises a missing dependency or a cycle.
      if (!KEBAB_CASE.test(dependency)) continue;
      const detail = known.reason ? ` (${known.state}: ${known.reason})` : ` (${known.state})`;
      const hint = '; a change name must belong to this set, and an issue outside it is named by its URL';
      violations.push(violation(1, 'MISSING_DEPENDENCY', `${check.name} depends on absent change ${dependency}${detail}${hint}`));
    }
  }
  const order = [];
  const pending = checks.filter((check) => check.name).slice();
  while (pending.length) {
    const next = pending.findIndex((check) => check.change.depends_on.every((name) => !KEBAB_CASE.test(name) || order.includes(name) || (memberAlone && !byName.has(name))));
    if (next === -1) {
      if (!violations.some((entry) => entry.problem === 'MISSING_DEPENDENCY')) violations.push(violation(1, 'DEPENDENCY_CYCLE', 'the complete set has a dependency cycle'));
      break;
    }
    order.push(pending.splice(next, 1)[0].name);
  }

  const documents = checks.map((check, index) => Object.assign(
    { index, name: check.name, title: check.title, hash: check.hash, ok: check.ok, dispatchable: check.dispatchable, violations: check.violations, flagged: check.flagged, judgment: check.judgment },
    cwd ? { references: documentReferences(rewritten[index], cwd) } : {},
  ));
  const ok = violations.length === 0 && checks.every((check) => check.ok);
  return {
    ok,
    dispatchable: ok && checks.every((check) => check.dispatchable),
    profile: 'set',
    names,
    order,
    documents,
    dependencies,
    blockers,
    removed,
    texts: rewritten,
    violations,
  };
}

/**
 * How a set reads a `Depends on` entry: a change name stays as written; a URL that is the Backlog origin of a
 * document of the set is that document's name; any other URL stays a URL, an external reference read by its state.
 * `slices` (`[{ change_name, issue }]`) adds the issues a published marker records for the set.
 */
function setReferenceNames(checks, slices = []) {
  const byIssue = new Map(slices.map((slice) => [blockerIdentity(slice.issue), slice.change_name]));
  const byOrigin = new Map(checks.filter((check) => check.name && check.change.backlog_origin).map((check) => [blockerIdentity(check.change.backlog_origin), check.name]));
  return (entry) => (KEBAB_CASE.test(entry) ? entry : (byIssue.get(blockerIdentity(entry)) ?? byOrigin.get(blockerIdentity(entry)) ?? entry));
}

/**
 * The state of each out-of-set dependency of a document set, as `{state, reason}`
 * by change name. A dependency names its issue through the `sai-backlog-slices@1`
 * correspondence of its document's `Backlog origin:`, read through the provider
 * adapter. No origin, no correspondence, no name in it, or an unreadable issue
 * leaves the state `unknown`. A name inside the set is never read. With `cwd`, a
 * name that project's archive holds is `closed` without a provider read. `issues`
 * receives the issue URL that the correspondence records for each name read.
 */
async function readDependencyStates(texts, io, slice = false, cwd = null, issues = new Map()) {
  const { blockerState } = require('./backlog-blocker-state');
  const identity = require('./backlog-slice-identity');
  const sliced = texts.length > 1 || slice;
  const checks = texts.map((text) => checkDocument(text, { sliced }));
  const declared = new Set(checks.map((check) => check.name).filter((name) => name !== null));
  const resolve = setReferenceNames(checks);
  const states = new Map();
  for (const check of checks) {
    for (const dependency of [...check.change.blocked_by, ...check.change.depends_on].map(resolve)) {
      // A change name is read from its archive folder, then from its origin's correspondence; a URL is read by its state below.
      if (!KEBAB_CASE.test(dependency) || (slice && texts.length === 1) || declared.has(dependency) || states.has(dependency)) continue;
      const archived = cwd ? archivedChange(dependency, cwd) : null;
      if (archived) {
        states.set(dependency, { state: 'closed', reason: `archived as ${archived}` });
        continue;
      }
      const origin = check.change.backlog_origin;
      if (!origin) {
        states.set(dependency, { state: 'unknown', reason: 'the document has no Backlog origin' });
        continue;
      }
      let issue = null;
      try {
        const correspondence = await readCorrespondence(origin, io);
        // A parent origin lists its slices itself; a slice origin lists its siblings in its upper correspondence.
        for (const marker of [correspondence?.role === 'parent' ? correspondence : null, identity.upper(correspondence)]) {
          if (issue || !marker) continue;
          issue = identity.slicesOf(marker, origin).find((slice) => slice.change_name === dependency)?.issue ?? null;
        }
      } catch (error) {
        states.set(dependency, { state: 'unknown', reason: error.message });
        continue;
      }
      if (!issue) {
        states.set(dependency, { state: 'unknown', reason: `no issue corresponds to ${dependency} in ${origin}` });
        continue;
      }
      issues.set(dependency, issue);
      states.set(dependency, await blockerState(issue, io));
    }
  }
  // A blocker is keyed by its issue URL, which no change name can equal; its state is read from its own provider.
  for (const check of checks) {
    // The dependencies of one member re-checked alone are not judged, so they are not read either.
    const dependencies = slice && texts.length === 1 ? [] : check.change.depends_on.map(resolve);
    for (const url of [...check.change.blocked_by, ...dependencies].filter((entry) => !KEBAB_CASE.test(entry))) {
      if (!states.has(url)) states.set(url, await blockerState(url, io));
    }
  }
  return states;
}

/** The `sai-backlog-slices@1` correspondence of an issue, read through its provider's adapter; null when it carries none. */
async function readCorrespondence(url, io) {
  const identity = require('./backlog-slice-identity');
  const platform = identity.platformFor(url);
  if (platform !== 'azuredevops') {
    const adapter = platform === 'github' ? require('./from-backlog-github') : require('./from-backlog-gitlab');
    return identity.decode((await adapter.readIssue({ url }, io)).description, url);
  }
  const azure = require('./from-backlog-azuredevops');
  const { item, message } = await azure.read(azure.resolveLink(url), io);
  if (!item) throw new Error(message);
  // A titled description (a Bug with Repro Steps) keeps its own Description text, which holds the marker, apart.
  return identity.decode(item.description_field ? item.description_field.text : item.description, url);
}

/** The archive folder that holds a change name (`<date>-<name>`) under `<cwd>/openspec/changes/archive/`, or null. */
function archivedChange(name, cwd) {
  let entries;
  try {
    entries = fs.readdirSync(path.join(cwd, 'openspec', 'changes', 'archive'));
  } catch {
    return null;
  }
  const folder = new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${name}$`);
  return entries.find((entry) => folder.test(entry)) ?? null;
}

/** The shape failure of a document file, or null: no title line, an empty title, or more than one document. */
function documentShape(text) {
  if (isRetiredBlockFormat(text)) return RETIRED_FORMAT_DETAIL;
  const doc = parseIssueSections(text);
  if (doc.titleProblem === 'MISSING_TITLE') return 'the first line must be "# <title>"';
  if (doc.titleProblem === 'EMPTY_TITLE') return 'the title after "# " must not be empty';
  if (doc.extraTitles.length > 0) return `the file holds more than one document (a second "# " heading at line ${doc.extraTitles[0]})`;
  return null;
}

/** Verify before returning the file content; never rebuild a document from chat. */
function verifyDocumentFile(filename, hash) {
  if (typeof filename !== 'string' || !path.isAbsolute(filename)) throw new Error('--document-file must be an absolute transfer-file path');
  const transfer = require('./subagent-reports');
  transfer.checkTransferDir(path.dirname(filename));
  const stat = fs.lstatSync(filename);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Document file must be a regular file');
  const text = fs.readFileSync(filename, 'utf8');
  const shape = documentShape(text);
  if (shape) throw new Error(`Document file is not one change document: ${shape}`);
  if (!/^[0-9a-f]{64}$/.test(hash || '') || hashDocument(text) !== hash) throw new Error('Document file does not match its hash');
  return text;
}

const CITED_SPAN = /`([^`\n]+)`/g;
const CITED_LINE_RANGE = /^(.+?):\d+(?:-\d+|:\d+)?$/;
const CITED_EXTENSION = /\.(?:[cm]?js|[cm]?ts|tsx|jsx|json|jsonc|ya?ml|md|mdx|txt|sh|ps1|css|s[ac]ss|less|html?|vue|svelte|astro|py|rb|go|rs|java|kt|php|cs|swift|sql|xml|toml|ini|lock|env)$/i;

/**
 * The repository-relative path one inline code span names, or null when it names none: the token without its
 * `:line`, `:line-line`, or `:line:column` suffix, a leading `./`, and a trailing `/`. A token with whitespace, a
 * leading `-` or `~`, `://`, one of `<>*?{}[]|$`, a slash-command shape (`/name`), a `..` escape, or an absolute
 * path outside the root names none; any other token counts when it holds `/`, ends in a known file extension, or
 * exists below the root.
 */
function citedPath(token, root) {
  if (token === '' || /\s/.test(token) || /^[-~]/.test(token) || token.includes('://') || /[<>*?{}[\]|$]/.test(token)) return null;
  if (/^\/[a-z][a-z0-9-]*$/i.test(token)) return null;
  const line = CITED_LINE_RANGE.exec(token);
  const base = line ? line[1] : token;
  const absolute = path.isAbsolute(base) ? base : path.join(root, base);
  const relative = path.relative(root, absolute);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  const cited = relative.split(path.sep).join('/');
  if (!(base.includes('/') || CITED_EXTENSION.test(base) || fs.existsSync(absolute))) return null;
  return cited;
}

/** The text of each comparable field of a document, by label. */
function documentFields(text) {
  const doc = parseIssueSections(text);
  const fields = new Map();
  fields.set('Title', doc.title === null ? '' : doc.title);
  for (const section of doc.sections) {
    const definition = SECTIONS.find((entry) => entry.name.toLowerCase() === section.key);
    const label = definition ? definition.name : `## ${section.heading}`;
    if (label === 'Change') {
      for (const entry of visibleLines(section)) {
        const match = /^\s*(?:[-*+][ \t]+)?([A-Za-z][A-Za-z ]*?)[ \t]*:[ \t]*(.*?)[ \t]*$/.exec(entry.text);
        if (match && !entry.fenced) fields.set(`Change: ${match[1]}`, match[2]);
      }
      continue;
    }
    fields.set(label, section.body.map((line) => line.replace(/\s+$/, '')).join('\n').trim());
  }
  return fields;
}

const CHANGE_VERDICT_VALUES = ['typographic', 'content'];
const HUNK_CONTEXT_WORDS = 5;
// Above this many cells the word diff of one field stops looking for common words
// inside the differing middle and reports that middle as one hunk.
const DIFF_CELL_LIMIT = 4000000;

/** JSON with the keys of every object sorted: the canonical form a comparison hash is taken over. */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

function comparisonHash(hunks) {
  return crypto.createHash('sha256').update(canonicalJson(hunks), 'utf8').digest('hex');
}

const wordsOf = (text) => (text || '').split(/\s+/).filter((word) => word !== '');

/**
 * The differing runs of two word lists, in order: `{start, end}` in each list (end exclusive).
 * The common prefix and suffix are trimmed first; the middle is aligned by its longest common
 * subsequence, unless it is too large, in which case it is one run.
 */
function wordRuns(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  if (n === 0 && m === 0) return [];
  if (n === 0 || m === 0 || n * m > DIFF_CELL_LIMIT) return [{ aStart: head, aEnd: head + n, bStart: head, bEnd: head + m }];
  // lcs[i][j]: the common subsequence length of a[head+i..] and b[head+j..].
  const width = m + 1;
  const lcs = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i * width + j] = a[head + i] === b[head + j] ? lcs[(i + 1) * width + j + 1] + 1 : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  const runs = [];
  let open = null;
  let i = 0;
  let j = 0;
  const close = () => {
    if (open) runs.push({ aStart: open.aStart, aEnd: head + i, bStart: open.bStart, bEnd: head + j });
    open = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && a[head + i] === b[head + j]) {
      close();
      i += 1;
      j += 1;
      continue;
    }
    if (!open) open = { aStart: head + i, bStart: head + j };
    if (j < m && (i === n || lcs[i * width + j + 1] >= lcs[(i + 1) * width + j])) j += 1;
    else i += 1;
  }
  close();
  return runs;
}

/**
 * The field-by-field differences of two documents: `changed_fields` (every field whose text is not
 * identical, as the exact comparison reads it) and the word-level `hunks` of the fields whose text
 * still differs once each whitespace run is one space. The metadata keys never produce hunks.
 * Hunk ids are `<prefix>h<n>`, numbered from 1 in field order, then position.
 */
function diffDocuments(storedText, amendedText, prefix = '') {
  const stored = documentFields(storedText);
  const amended = documentFields(amendedText);
  const labels = [...new Set([...stored.keys(), ...amended.keys()])];
  const changed = labels.filter((label) => stored.get(label) !== amended.get(label));
  const metadata = AMEND_METADATA_KEYS.map((key) => `Change: ${key}`);
  const hunks = [];
  for (const label of changed) {
    if (metadata.includes(label)) continue;
    const a = wordsOf(stored.get(label));
    const b = wordsOf(amended.get(label));
    if (a.join(' ') === b.join(' ')) continue;
    for (const run of wordRuns(a, b)) {
      hunks.push({
        id: `${prefix}h${hunks.length + 1}`,
        field: label,
        stored: a.slice(run.aStart, run.aEnd).join(' '),
        amended: b.slice(run.bStart, run.bEnd).join(' '),
        before: a.slice(Math.max(0, run.aStart - HUNK_CONTEXT_WORDS), run.aStart).join(' '),
        after: a.slice(run.aEnd, run.aEnd + HUNK_CONTEXT_WORDS).join(' '),
      });
    }
  }
  return { changed_fields: changed, hunks };
}

/**
 * Validate a change verdicts object against the hunks of one comparison and return the verdict of
 * each hunk id. Throws an Error that names the first problem.
 */
function validateChangeVerdicts(verdicts, hunks, hash) {
  if (!verdicts || typeof verdicts !== 'object' || Array.isArray(verdicts)) throw new Error('the change verdicts file must be one JSON object {"comparison_hash", "verdicts"}');
  const extra = Object.keys(verdicts).filter((key) => !['comparison_hash', 'verdicts'].includes(key));
  if (extra.length) throw new Error(`the change verdicts file has an unknown key: ${extra[0]}`);
  if (verdicts.comparison_hash !== hash) throw new Error('the change verdicts file judges another comparison: its comparison_hash differs from this comparison\'s');
  if (!Array.isArray(verdicts.verdicts)) throw new Error('the change verdicts file needs a "verdicts" array');
  const ids = new Set(hunks.map((hunk) => hunk.id));
  const judged = new Map();
  verdicts.verdicts.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`verdict ${index + 1} must be an object {"hunk", "verdict"}`);
    const unknown = Object.keys(entry).filter((key) => !['hunk', 'verdict'].includes(key));
    if (unknown.length) throw new Error(`verdict ${index + 1} has an unknown key: ${unknown[0]}`);
    if (!ids.has(entry.hunk)) throw new Error(`verdict ${index + 1} names a hunk this comparison does not have: ${JSON.stringify(entry.hunk)}`);
    if (judged.has(entry.hunk)) throw new Error(`hunk ${entry.hunk} is judged more than once`);
    if (!CHANGE_VERDICT_VALUES.includes(entry.verdict)) throw new Error(`verdict ${index + 1} must be ${CHANGE_VERDICT_VALUES.join(' or ')}, got ${JSON.stringify(entry.verdict)}`);
    judged.set(entry.hunk, entry.verdict);
  });
  const missing = hunks.find((hunk) => !judged.has(hunk.id));
  if (missing) throw new Error(`hunk ${missing.id} has no verdict`);
  return judged;
}

/**
 * The hybrid comparison of a stored document and its amended text. Whitespace-only differences are
 * no hunks; every other difference of a non-metadata field is a word-level hunk the caller judges in
 * `changeVerdicts` (`typographic` or `content`). `amend_kind` is `metadata` without hunks or with every
 * hunk typographic, `content` with any content verdict, and null when hunks await verdicts. Invalid
 * verdicts throw. A verdicts object is not read when there are no hunks.
 */
function compareDocuments(storedText, amendedText, changeVerdicts) {
  const { changed_fields: changedFields, hunks } = diffDocuments(storedText, amendedText);
  const hash = comparisonHash(hunks);
  const result = { amend_kind: 'metadata', changed_fields: changedFields, hunks, comparison_hash: hash };
  if (hunks.length === 0) return result;
  if (changeVerdicts === undefined || changeVerdicts === null) return { ...result, amend_kind: null };
  const judged = validateChangeVerdicts(changeVerdicts, hunks, hash);
  return { ...result, amend_kind: [...judged.values()].includes('content') ? 'content' : 'metadata' };
}

const NAME_PROBLEMS = new Set(['MISSING_CHANGE_SECTION', 'MISSING_CHANGE_NAME', 'INVALID_CHANGE_NAME']);

/**
 * The change name of a document, validated by the rules `check` applies to it, before a caller builds a path from
 * it: one `## Change` section with exactly one kebab-case `Change name:` line, fenced examples ignored. Returns
 * `{ name, violations }`, with `name` null whenever a violation is found. No other structural rule is checked here.
 */
function readChangeName(text) {
  const sections = parseIssueSections(text).sections.filter((section) => section.key === 'change');
  const violations = [];
  if (sections.length > 1) violations.push(violation(sections[1].line, 'DUPLICATE_SECTION', 'section "## Change" appears more than once'));
  const found = [];
  const change = readChangeSection(sections[0] || null, found);
  for (const entry of found) {
    if (NAME_PROBLEMS.has(entry.problem) || (entry.problem === 'DUPLICATE_CHANGE_KEY' && entry.detail.includes('"Change name"'))) violations.push(entry);
  }
  return { name: violations.length ? null : change.name, violations };
}

/** Whether a value is a valid change name: kebab-case, so it is one safe path segment. */
function isChangeName(value) {
  return typeof value === 'string' && KEBAB_CASE.test(value);
}

/** The change name of a document, from its `Change name:` line (null without one). */
function changeNameOf(text) {
  const value = documentFields(text).get('Change: Change name');
  return value ? value : null;
}

/** Read and validate the published file of `compare-set`: `[{change_name, text, hash}]` in publication order. */
function readPublishedFile(file) {
  let published;
  try {
    published = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw error;
    throw new Error(`the published file is not JSON: ${error.message}`);
  }
  if (!published || typeof published !== 'object' || Array.isArray(published) || !Array.isArray(published.documents)) throw new Error('the published file must be one JSON object {"documents": [...]}');
  const extra = Object.keys(published).filter((key) => key !== 'documents');
  if (extra.length) throw new Error(`the published file has an unknown key: ${extra[0]}`);
  const names = new Set();
  return published.documents.map((entry, index) => {
    const label = `published document ${index + 1}`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`${label} must be an object {"change_name", "document_file", "hash"}`);
    const unknown = Object.keys(entry).filter((key) => !['change_name', 'document_file', 'hash'].includes(key));
    if (unknown.length) throw new Error(`${label} has an unknown key: ${unknown[0]}`);
    if (typeof entry.change_name !== 'string' || !KEBAB_CASE.test(entry.change_name)) throw new Error(`${label} needs a kebab-case change_name`);
    if (names.has(entry.change_name)) throw new Error(`${label} repeats the change name ${entry.change_name}`);
    names.add(entry.change_name);
    if (typeof entry.document_file !== 'string' || !path.isAbsolute(entry.document_file)) throw new Error(`${label} needs an absolute document_file`);
    if (typeof entry.hash !== 'string' || !/^[0-9a-f]{64}$/.test(entry.hash)) throw new Error(`${label} needs a sha256 hash`);
    const text = fs.readFileSync(entry.document_file, 'utf8');
    if (hashDocument(text) !== entry.hash) throw new Error(`the document file of ${entry.change_name} does not match its published hash`);
    return { change_name: entry.change_name, text, hash: entry.hash };
  });
}

/**
 * Compare a published document set with the current one (both in set order). Different ordered
 * names are `membership`. Otherwise each document is `unchanged` (same hash, or only whitespace or
 * metadata-line differences), or has hunks with ids `<change-name>:h<n>`, judged by one change
 * verdicts object over the hunks of the whole set (one comparison_hash).
 */
function compareSet(published, currentTexts, changeVerdicts) {
  const current = currentTexts.map((text, index) => {
    const name = changeNameOf(text);
    if (!name) throw new Error(`document ${index + 1} has no "Change name:" line`);
    return { change_name: name, text, hash: hashDocument(text) };
  });
  const publishedNames = published.map((entry) => entry.change_name);
  const currentNames = current.map((entry) => entry.change_name);
  if (JSON.stringify(publishedNames) !== JSON.stringify(currentNames)) {
    return { result: 'membership', published_names: publishedNames, current_names: currentNames, documents: [], hunks: [], comparison_hash: comparisonHash([]) };
  }
  const perDocument = current.map((entry, index) => {
    const before = published[index];
    if (before.hash === entry.hash) return { change_name: entry.change_name, hunks: [] };
    return { change_name: entry.change_name, hunks: diffDocuments(before.text, entry.text, `${entry.change_name}:`).hunks };
  });
  const hunks = perDocument.flatMap((entry) => entry.hunks);
  const hash = comparisonHash(hunks);
  const judged = hunks.length > 0 && changeVerdicts !== undefined && changeVerdicts !== null ? validateChangeVerdicts(changeVerdicts, hunks, hash) : null;
  const documents = perDocument.map((entry) => {
    let result = 'unchanged';
    if (entry.hunks.length > 0) {
      if (!judged) result = 'verdicts_required';
      else if (entry.hunks.some((hunk) => judged.get(hunk.id) === 'content')) result = 'content';
    }
    return { change_name: entry.change_name, result };
  });
  const results = documents.map((entry) => entry.result);
  const result = results.includes('content') ? 'content' : results.includes('verdicts_required') ? 'verdicts_required' : 'unchanged';
  return { result, documents, hunks, comparison_hash: hash };
}

/** Read a change verdicts file (closed format); a file that is not JSON throws. */
function readChangeVerdictsFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw error;
    throw new Error(`the change verdicts file is not JSON: ${error.message}`);
  }
}

/** The issue-URL recognition of the /sai-plan import: one complete https issue URL of a registered provider. */
function recognizedIssueUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\/\S+$/.test(value)) return false;
  const { REGISTRY_CANDIDATES } = require('./issue-import');
  const registryPath = REGISTRY_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (!registryPath) return false;
  try {
    return require('./from-backlog').detect(value, JSON.parse(fs.readFileSync(registryPath, 'utf8'))).verdict === 'issue';
  } catch {
    return false;
  }
}

/** The commands a hand-off can name: the two routes that take a crystallized change document. */
const HANDOFF_TARGETS = ['sai-plan', 'sai-direct-build'];

/**
 * The hand-off of an exported document to `target` (`sai-plan` by default, or `sai-direct-build`): form `url`, the block
 * `/<target> <url> (--unattended)`, when its `Backlog origin:` is one recognized issue URL that is this change's own issue (with `slice`,
 * the correspondence must list this change with exactly that issue; without it, the correspondence, when given, must not
 * name another issue for this change); otherwise form `placeholder`, `/<target>` and the first three non-blank lines
 * of the document, then `...`, for the user to replace with the whole document. The block carries the inert marker
 * `(--unattended)`, on its first line.
 */
function planHandoff(text, { correspondence = null, slice = false, target = 'sai-plan', placeholder = false } = {}) {
  if (!HANDOFF_TARGETS.includes(target)) throw Object.assign(new Error(`--target must be ${HANDOFF_TARGETS.join(' or ')}`), { usage: true });
  const fields = documentFields(text);
  const origin = fields.get('Change: Backlog origin') || null;
  const name = fields.get('Change: Change name') || null;
  let slices = null;
  if (correspondence !== null) slices = require('./backlog-slice-identity').checkIdentity(correspondence).slices;
  const own = slices && name ? slices.find((entry) => entry.change_name === name) : null;
  let url = !placeholder && origin !== null && recognizedIssueUrl(origin);
  if (url && slice) url = Boolean(own) && own.issue === origin;
  else if (url && own) url = own.issue === origin;
  const { fenced } = require('./backlog-slice-identity');
  const block = url
    ? fenced(`/${target} ${origin} (--unattended)`)
    : fenced([`/${target} (--unattended)`, ...normalize(text).split('\n').filter((line) => line.trim() !== '').slice(0, 3), '...'].join('\n'));
  return { form: url ? 'url' : 'placeholder', origin, block };
}

/**
 * The publication form of a document: the title line is the issue title and the
 * rest, from the first non-blank line after it, is the issue description. Nothing
 * is rewritten; a document without a title line is not publishable.
 */
function splitDocument(text) {
  const shape = documentShape(text);
  if (shape) throw new Error(`Not one change document: ${shape}`);
  const lines = normalize(text).split('\n');
  const doc = parseIssueSections(text);
  let first = 1;
  while (first < lines.length && lines[first].trim() === '') first += 1;
  return { title: doc.title, description: lines.slice(first).join('\n').replace(/\s+$/, '') };
}

/**
 * Read a document set for publication: the structural checks of the set, the
 * dependency order, and the facts each publisher needs per document (name, title,
 * description, immediate dependencies, backlog origin, text, hash). `ok` is false
 * when the set or any document fails its structural checks. `slices`, the recorded slices of an already published
 * set, lets the URL of a member count as its name when its document carries no `Backlog origin:`.
 */
function readSet(texts, { slices = [] } = {}) {
  const set = checkSet(texts, undefined, { slices });
  const documents = [];
  const violations = set.violations.slice();
  const resolve = setReferenceNames(texts.map((text) => checkDocument(text, { sliced: texts.length > 1 })), slices);
  texts.forEach((text, index) => {
    const checked = checkDocument(text, { sliced: texts.length > 1 });
    for (const entry of checked.violations) violations.push({ ...entry, document: index + 1 });
    let parts = { title: checked.title, description: '' };
    try { parts = splitDocument(text); } catch { /* the structural violation already names it */ }
    documents.push({
      name: checked.name,
      title: parts.title,
      description: parts.description,
      // The immediate dependencies of the set's own names: a URL of a member is its name, any other URL stays on the line only.
      dependencies: checked.change.depends_on.map(resolve).filter((name) => KEBAB_CASE.test(name)),
      backlog_origin: checked.change.backlog_origin,
      text,
      hash: checked.hash,
    });
  });
  return { ok: set.ok && violations.length === 0, order: set.order, documents, violations };
}

/** The section lines and their line indexes of a document, for the line-level edits below. */
function changeSectionLines(text) {
  const lines = normalize(text).split('\n');
  const section = parseIssueSections(text).first('change');
  if (!section) throw new Error('The document has no "## Change" section');
  const start = section.bodyStart - 1;
  return { lines, section, start, end: start + section.body.length };
}

/**
 * Set one `Key: value` line of the `## Change` section: replace the line of that key,
 * or insert it before the first later key of the documented order, or at the end of
 * the section. Every other line stays as it was.
 */
function setChangeLine(text, key, value) {
  const { lines, section, start, end } = changeSectionLines(text);
  const own = new RegExp(`^(\\s*(?:[-*+][ \\t]+)?)${key}[ \\t]*:`);
  const rank = CHANGE_KEYS.indexOf(key);
  let insertAt = -1;
  let lastContent = start - 1;
  let prefix = null;
  for (let i = start; i < end; i++) {
    if (section.fenced[i - start] || lines[i].trim() === '') continue;
    lastContent = i;
    const match = own.exec(lines[i]);
    if (match) {
      lines[i] = `${match[1]}${key}: ${value}`;
      return lines.join('\n');
    }
    const other = /^(\s*(?:[-*+][ \t]+)?)([A-Za-z][A-Za-z ]*?)[ \t]*:/.exec(lines[i]);
    if (other && prefix === null) prefix = other[1];
    if (insertAt === -1 && other && CHANGE_KEYS.indexOf(other[2]) > rank) insertAt = i;
  }
  // A new line takes the list marker the other lines of the section use.
  lines.splice(insertAt === -1 ? lastContent + 1 : insertAt, 0, `${prefix || ''}${key}: ${value}`);
  return lines.join('\n');
}

/**
 * The relation lines of a published body, written inside its `## Change` list (one line per key, URLs preferred).
 * `parent` sets `Parent:`, `children` (URLs) set `Child:`, and `Depends on:` and `Blocked by:` take the URL that `urls`
 * maps each name to, keeping every other value as written. `depends` (URLs) are added to `Depends on:` when absent.
 * A malformed value stays as written, for the importer's check to report it.
 * A body without a `## Change` section gets no relation line: the marker alone records the relation.
 */
function withRelations(text, { parent = null, children = [], urls = new Map(), depends = [] } = {}) {
  if (!parseIssueSections(text).first('change')) return text;
  let out = text;
  if (parent) out = setChangeLine(out, 'Parent', parent);
  if (children.length) out = setChangeLine(out, 'Child', children.join(', '));
  const values = changeLineValues(visibleChangeLines(parseIssueSections(out)));
  for (const [key, added] of [['Depends on', depends], ['Blocked by', []]]) {
    const entries = parseReferenceList(values[key] ?? 'None');
    if (!entries) continue;
    const mapped = entries.map((entry) => urls.get(entry) ?? entry);
    const known = new Set(mapped.map(referenceIdentity));
    mapped.push(...added.filter((entry) => !known.has(referenceIdentity(entry))));
    if (mapped.length) out = setChangeLine(out, key, mapped.join(', '));
  }
  return out;
}

/**
 * The violations the importer would raise on a published body: its `compose` then the document check for a part
 * (a whole document, under the title the issue carries), and only the strict reading of `## Change` for a parent.
 * An HTML body is read through the importer's own conversion. `origin` is the issue URL of the body, once it exists.
 */
function publishedBodyViolations(description, { title = null, part = true, origin = null } = {}) {
  const body = isHtmlDescription(description) ? issueToMarkdown(description) : normalize(description);
  const sectionViolations = [];
  const section = parseIssueSections(body, { lenient: true }).first('change');
  if (section) readChangeSection(section, sectionViolations);
  // A parent names no change of its own: a missing Change name is not a fault of its relation lines.
  if (!part) return sectionViolations.filter((entry) => entry.problem !== 'MISSING_CHANGE_NAME');
  if (sectionViolations.length) return sectionViolations;
  try {
    const document = composeChangeDocument(`# ${title || 'Published change'}\n\n${body}`, { backlogOrigin: origin });
    return checkDocument(document).violations;
  } catch (error) {
    return [violation(1, 'COMPOSE_FAILED', error.message)];
  }
}

/**
 * The origin a document takes from an imported issue: the imported URL fills a
 * missing `Backlog origin:`; a different existing value is kept and warned about.
 */
function resolveImportedOrigin(documentOrigin, imported) {
  if (!imported) return { value: documentOrigin || null, source: documentOrigin ? 'document' : null, warning: null };
  if (!canonicalBacklogOrigin(imported)) throw Object.assign(new Error('--origin must be a canonical GitHub, GitLab or Azure DevOps issue URL'), { usage: true });
  if (!documentOrigin) return { value: imported, source: 'imported', warning: null };
  if (documentOrigin === imported) return { value: documentOrigin, source: 'imported', warning: null };
  return {
    value: documentOrigin,
    source: 'document',
    warning: `The change document names ${documentOrigin} as its Backlog origin and the imported issue is ${imported}; the existing value is kept.`,
  };
}

/**
 * The origin `sections --origin` reports for an imported issue: the imported URL always, so the change keeps
 * its own issue. A different `Backlog origin:` named in the imported text is quoted data, named in a warning only.
 */
function reportedImportedOrigin(documentOrigin, imported) {
  if (!imported) return { value: documentOrigin || null, source: documentOrigin ? 'document' : null, warning: null };
  if (!canonicalBacklogOrigin(imported)) throw Object.assign(new Error('--origin must be a canonical GitHub, GitLab or Azure DevOps issue URL'), { usage: true });
  if (!documentOrigin || documentOrigin === imported) return { value: imported, source: 'imported', warning: null };
  return {
    value: imported,
    source: 'imported',
    warning: `The imported text names ${documentOrigin} as its Backlog origin; the origin stays the imported issue ${imported}.`,
  };
}

/**
 * Add a URL to a stored document as `Backlog origin:`. Without `replace`, a different existing value is kept.
 * With `replace` (never-published documents only, the caller's confirmation), a different existing value is replaced.
 */
function applyImportedOrigin(text, imported, { replace = false } = {}) {
  const { change } = checkStructure(text);
  if (replace) {
    if (!canonicalBacklogOrigin(imported)) throw Object.assign(new Error('--origin must be a canonical GitHub, GitLab or Azure DevOps issue URL'), { usage: true });
    const origin = { value: imported, source: 'imported', warning: null };
    if (change.backlog_origin === imported) return { text, action: 'unchanged', origin };
    return { text: setChangeLine(text, 'Backlog origin', imported), action: change.backlog_origin ? 'replaced' : 'inserted', origin };
  }
  const origin = resolveImportedOrigin(change.backlog_origin, imported);
  if (origin.source !== 'imported' || change.backlog_origin === origin.value) return { text, action: origin.warning ? 'kept' : 'unchanged', origin };
  return { text: setChangeLine(text, 'Backlog origin', origin.value), action: 'inserted', origin };
}

/**
 * Attach the verified child identities of a published set to its documents: each
 * document receives its own issue URL as `Backlog origin:`. A document that names the
 * set's parent (an adopted originating issue) takes its child URL in its place; any
 * other conflicting origin or an incomplete correspondence is refused.
 */
function attachBacklogOrigins(texts, correspondence) {
  const association = require('./backlog-slice-identity').checkIdentity(correspondence);
  if (association.role !== 'parent') throw new Error('Complete parent/child publication correspondence is required');
  const set = readSet(texts, { slices: association.slices });
  if (!set.ok || set.documents.length !== association.slices.length) throw new Error('Publication correspondence must cover the complete stored document set');
  const documents = set.documents.map((document) => {
    const slice = association.slices.find((entry) => entry.change_name === document.name);
    if (!slice || JSON.stringify(slice.depends_on.slice().sort()) !== JSON.stringify(document.dependencies.slice().sort())) throw new Error('Publication correspondence differs from the agreed slice dependencies');
    const adopted = document.backlog_origin === association.parent;
    if (document.backlog_origin && !adopted && document.backlog_origin !== slice.issue) throw new Error('Existing selected issue origin conflicts with publication; obtain a user decision');
    const text = document.backlog_origin === slice.issue ? document.text : setChangeLine(document.text, 'Backlog origin', slice.issue);
    return { name: document.name, text, hash: hashDocument(text), backlog_origin: slice.issue };
  });
  return { ok: true, order: set.order, documents };
}

/* ------------------------------------------------------------------------ *
 * The section reading of the issue intake (/sai-explore): per-stage state,
 * open questions, and the `explore-idea@1` seed, read from any issue.
 * ------------------------------------------------------------------------ */

const HTML_ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Turn an HTML issue description into Markdown; comments never survive. */
function htmlToMarkdown(text) {
  let out = text;
  out = out.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
  out = out.replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**');
  out = out.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_m, inner) => `\n\n## ${inner.replace(/<[^>]+>/g, '').trim()}\n\n`);
  out = out.replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/li>/gi, '\n');
  out = out.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:p|div|ul|ol|blockquote|tr|table)\b[^>]*>/gi, '\n');
  out = out.replace(/<[^>]+>/g, '');
  out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return Object.prototype.hasOwnProperty.call(HTML_ENTITIES, entity.toLowerCase()) ? HTML_ENTITIES[entity.toLowerCase()] : match;
  });
  return out;
}

/**
 * Structural HTML tags decide, but only outside backtick code spans and fenced code blocks, where tags are literal
 * text. An opening Markdown heading means Markdown, and so does any doubt.
 */
function looksLikeHtml(withoutComments) {
  const hasMarkdownHeading = /^#{1,6}[ \t]+\S/m.test(withoutComments);
  const hasHtmlStructure = /<(?:h[1-6]|p|div|ul|ol|li|br)\b/i.test(require('./azure-markdown').setAsideCode(withoutComments, false));
  return hasHtmlStructure && !hasMarkdownHeading;
}

/**
 * Normalize an issue description to Markdown. HTML comments are removed in both encodings, and so is the escaped
 * `<pre>sai-backlog-slices@1 …</pre>` block an HTML Azure DevOps description keeps for its marker: hidden markers
 * never carry content, and the marker is never read as a `## Change` line.
 */
function issueToMarkdown(text) {
  const withoutComments = normalize(text).replace(/<!--[\s\S]*?-->/g, '').replace(/<pre>sai-backlog-slices@1 [\s\S]*?<\/pre>/g, '');
  return looksLikeHtml(withoutComments) ? htmlToMarkdown(withoutComments) : withoutComments;
}

/** Whether an issue description is HTML rather than Markdown; text without structural HTML outside code is Markdown. */
function isHtmlDescription(text) {
  return looksLikeHtml(normalize(text).replace(/<!--[\s\S]*?-->/g, ''));
}

/** Bullet items of a section body; continuation lines join their item. */
function sectionItems(lines) {
  const items = [];
  for (const raw of lines) {
    const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.*\S)\s*$/.exec(raw);
    if (bullet) {
      items.push(bullet[1]);
    } else if (raw.trim() !== '' && items.length > 0 && /^\s+\S/.test(raw)) {
      items[items.length - 1] += ` ${raw.trim()}`;
    } else if (raw.trim() !== '') {
      items.push(raw.trim());
    }
  }
  return items;
}

/** One-line text of a section body: non-empty lines joined, bullet markers dropped. */
function sectionText(lines) {
  return lines
    .map((line) => line.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, ''))
    .filter((line) => line !== '')
    .join(' ');
}

function isEmptySource(text) {
  return text === '' || NOT_AGREED_OR_NONE.test(text);
}

/** The `/sai-explore` stage that owns each issue-derived section, in stage order. */
const SEED_STAGES = ['explore-change', 'review-edge-cases', 'implementation-details'];

const EXPLICIT_NONE = /^(?:none|n\/a)\.?$/i;

/** Which stage section an `Open questions` entry affects; an entry that maps to no single section affects `explore-change`. */
function questionAffects(text) {
  const hits = new Set();
  if (/\bE\d+\b/.test(text) || /\bedge[- ]cases?\b/i.test(text)) hits.add('review-edge-cases');
  if (/\bI\d+\b/.test(text) || /\bimplementation\b/i.test(text)) hits.add('implementation-details');
  if (hits.size === 1) return { affects: [...hits][0], single: true };
  return { affects: 'explore-change', single: false };
}

/**
 * Per-section reading of an issue of any Maturity: `present` (agreed content),
 * `explicitly-empty` (the section says none), or `absent` (missing, blank, or
 * not agreed yet), plus the section each open question affects and the
 * `explore-idea@1` seed event built from them. The seed records only each
 * section's state: a section is seeded `agreed` only when the issue holds it
 * explicitly (`present` or `explicitly-empty`) and no open question affects
 * it, otherwise `open`.
 * `sections` is the map of lowercase heading -> body lines (`sectionMap`).
 */
function analyzeIssueSections(sections) {
  const agreedText = (name) => {
    const text = sectionText(sections.get(name) || []);
    return isEmptySource(text) ? '' : text;
  };
  const changePresent = ['problem', 'goal'].every((name) => agreedText(name) !== '')
    && sectionItems(sections.get('scope') || []).some((item) => !NOT_AGREED_OR_NONE.test(item));
  const listStatus = (name) => {
    const raw = sectionItems(sections.get(name) || []);
    const items = raw.filter((item) => !NOT_AGREED_OR_NONE.test(item));
    if (items.length > 0) return { status: 'present', items };
    if (raw.some((item) => EXPLICIT_NONE.test(item))) return { status: 'explicitly-empty', items: [] };
    return { status: 'absent', items: [] };
  };
  const edge = listStatus('edge cases');
  const implementation = listStatus('implementation notes');
  const openQuestions = sectionItems(sections.get('open questions') || [])
    .filter((item) => !NOT_AGREED_OR_NONE.test(item))
    .map((text) => Object.assign({ text }, questionAffects(text)));
  const affected = new Set(openQuestions.map((entry) => entry.affects));

  const reading = {
    'explore-change': { status: changePresent ? 'present' : 'absent' },
    'review-edge-cases': { status: edge.status, items: edge.items },
    'implementation-details': { status: implementation.status, items: implementation.items },
  };
  const seedSections = {};
  for (const stage of SEED_STAGES) {
    const read = reading[stage];
    const agreed = read.status !== 'absent' && !affected.has(stage);
    seedSections[stage] = { state: agreed ? 'agreed' : 'open' };
  }
  return { sections: reading, open_questions: openQuestions, seed: { sections: seedSections } };
}

const NAME_STOP_WORDS = new Set(['a', 'an', 'the', 'to', 'of', 'for', 'in', 'on', 'and', 'or', 'every', 'that', 'is', 'are',
  'with', 'it', 'its', 'this', 'from', 'by', 'be', 'as', 'at', 'so', 'one', 'when', 'then', 'into', 'than', 'whether']);

/** A kebab-case change name proposal from the Goal text: its first five significant words. */
function proposeChangeName(goal) {
  const words = goal.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter((word) => word !== '' && !NAME_STOP_WORDS.has(word));
  return words.slice(0, 5).join('-');
}

/** The `Key: value` lines of an issue's `## Change` section, as the text each key holds (a re-imported published change document). */
function changeLineValues(lines) {
  const found = {};
  for (const raw of lines || []) {
    const match = /^\s*(?:[-*+][ \t]+)?([A-Za-z][A-Za-z ]*?)[ \t]*:[ \t]*(.*?)[ \t]*$/.exec(raw);
    if (match && CHANGE_KEYS.includes(match[1]) && !(match[1] in found)) found[match[1]] = match[2];
  }
  return found;
}

function visibleChangeLines(parsed) {
  const section = parsed.first('change');
  return section ? visibleLines(section).filter((entry) => !entry.fenced).map((entry) => entry.text) : [];
}

function readChangeLines(lines) {
  const found = changeLineValues(lines);
  const list = (value) => (value === undefined || /^none\.?$/i.test(value) || value === '' ? [] : value.split(',').map((part) => part.trim()).filter(Boolean));
  return {
    name: found['Change name'] && KEBAB_CASE.test(found['Change name']) ? found['Change name'] : null,
    depends_on: list(found['Depends on']),
    blocked_by: list(found['Blocked by']),
    backlog_origin: found['Backlog origin'] ? canonicalBacklogOrigin(found['Backlog origin']) : null,
    explore_origin: found['Explore origin'] || null,
    specs: found.Specs || null,
    creates: parseCreates(found.Creates) || [],
  };
}

/**
 * Read an issue description (Markdown or HTML) of any Maturity: its Maturity value and its section reading.
 * A re-imported published change document also reports its `## Change` lines (`change`) and the
 * `Backlog origin` the change takes: the imported URL, always; a different `Backlog origin:` in the text is named in a warning.
 */
function readIssue(text, { origin = null } = {}) {
  const parsed = parseIssueSections(issueToMarkdown(text), { lenient: true });
  const map = sectionMap(parsed);
  const maturityLines = map.get('maturity');
  const maturity = maturityLines ? sectionText(maturityLines).replace(/[*_`]/g, '').replace(/\.$/, '').trim() : null;
  const goalText = sectionText(map.get('goal') || []);
  const change = readChangeLines(visibleChangeLines(parsed));
  return Object.assign({
    ready_to_propose_form: maturity !== null && maturity.toLowerCase() === READY_MATURITY.toLowerCase(),
    maturity,
    proposed_change_name: change.name || (isEmptySource(goalText) ? null : proposeChangeName(goalText)),
    change,
    backlog_origin: reportedImportedOrigin(change.backlog_origin, origin),
  }, analyzeIssueSections(map));
}

/** The issue text without its `## Change` section: the literal text `compose` completes. */
function withoutChangeSection(text) {
  const doc = parseIssueSections(text, { lenient: true });
  const section = doc.first('change');
  if (!section) return normalize(text);
  const lines = doc.lines.slice();
  const start = section.line - 1;
  const end = section.bodyStart - 1 + section.body.length;
  lines.splice(start, end - start);
  return lines.join('\n').replace(/\s+$/, '');
}

/** The production request parse and payload check of attach-origin, shared by the CLI and the help-example test. */
function parseAttachOriginInput(text) {
  const request = JSON.parse(text);
  if (!Array.isArray(request.document_files)) throw new Error('attach-origin needs document_files: [{document_file, hash}]');
  return request;
}

function prepareAttachOrigin(text, readDocument = verifyDocumentFile) {
  const request = parseAttachOriginInput(text);
  return attachBacklogOrigins(request.document_files.map(({ document_file, hash }) => readDocument(document_file, hash)), request.correspondence);
}

/**
 * The entries of an explore-origin value, `[{ harness, id }]` in order (an entry without a harness inherits the
 * previous entry's), or null when the value is not one.
 */
function exploreOriginEntries(value) {
  const entries = [];
  let harness = null;
  for (const entry of String(value).split(',').map((part) => part.trim())) {
    const parts = entry.split(' ');
    if (entry === '' || parts.length > 2 || parts.some((part) => part === '')) return null;
    if (parts.length === 2) {
      if (!HARNESSES.includes(parts[0])) return null;
      harness = parts[0];
    }
    const id = parts[parts.length - 1];
    if (harness === null || exploreOriginHarness(id) !== harness) return null;
    entries.push({ harness, id });
  }
  return entries;
}

/**
 * The `Explore origin:` value after merging: the inherited value as written, then every entry of `additions` (each
 * a full list value such as `claude <uuid>, opencode ses_x`) whose session id the list does not hold yet, each with
 * its own harness prefix. Null when there is neither. An addition that is not a valid list is a usage error.
 */
function mergeExploreOrigin(inherited, additions) {
  const known = new Set((inherited ? exploreOriginEntries(inherited) || [] : []).map((entry) => entry.id));
  const appended = [];
  for (const value of additions) {
    const entries = exploreOriginEntries(value);
    if (!entries) throw Object.assign(new Error(`--explore-origin reads "<harness> <session>[, <harness> <session>...]", harness opencode or claude: ${value}`), { usage: true });
    for (const { harness, id } of entries) {
      if (known.has(id)) continue;
      known.add(id);
      appended.push(`${harness} ${id}`);
    }
  }
  const parts = [...(inherited ? [inherited] : []), ...appended];
  return parts.length ? parts.join(', ') : null;
}

/**
 * Compose the change document of a mature issue: the literal issue text with
 * the `## Change` lines the intake settled on. It reads no repository and no
 * clock; the caller supplies every value. Every `## Change` line the issue
 * already carries is preserved as written (Change name, Depends on, Blocked by, Backlog
 * origin, Explore origin, Specs, Creates, Parent, Child), and the flags add or override:
 * `--change-name`, `--backlog-origin`, and `--specs` replace the inherited
 * line; each `--explore-origin` value (one entry or a full list) is merged into
 * the inherited `Explore origin:` list, an id already listed being skipped.
 * compose runs no check.
 */
function composeChangeDocument(text, { backlogOrigin = null, exploreOrigins = [], specs = null, changeName = null } = {}) {
  const usage = (message) => Object.assign(new Error(message), { usage: true });
  if (backlogOrigin !== null && backlogOrigin !== undefined && (typeof backlogOrigin !== 'string' || !canonicalBacklogOrigin(backlogOrigin))) {
    throw usage('--backlog-origin must be a canonical GitHub, GitLab or Azure DevOps issue URL');
  }
  const source = isHtmlDescription(text) ? issueToMarkdown(text) : normalize(text);
  const existing = readIssue(source).change;
  const parsed = parseIssueSections(issueToMarkdown(source), { lenient: true });
  const violations = [];
  if (parsed.first('change')) readChangeSection(parsed.first('change'), violations);
  const invalid = violations.find(({ problem }) => ['UNKNOWN_CHANGE_KEY', 'DUPLICATE_CHANGE_KEY', 'INVALID_CHANGE_LINE'].includes(problem));
  if (invalid) throw usage(invalid.detail);
  const inherited = changeLineValues(visibleChangeLines(parsed));
  const name = changeName || existing.name;
  if (!name || !KEBAB_CASE.test(name)) throw usage('--change-name must be kebab-case (or the issue must carry a valid Change name)');
  const exploreOrigin = mergeExploreOrigin(inherited['Explore origin'] || null, exploreOrigins);
  if (specs !== null) {
    const declaration = SPECS_NONE.exec(specs);
    if (!declaration || declaration[1].trim() === '') throw usage('--specs reads "none — <reason>"');
  }
  const depends = existing.depends_on.length > 0 ? existing.depends_on.join(', ') : 'None';
  const backlog = backlogOrigin || inherited['Backlog origin'] || null;
  const specsValue = specs !== null ? specs : (inherited.Specs || null);
  const changeLines = ['## Change', '', `- Change name: ${name}`, `- Depends on: ${depends}`];
  if (inherited['Blocked by'] !== undefined) changeLines.push(`- Blocked by: ${inherited['Blocked by']}`);
  if (backlog) changeLines.push(`- Backlog origin: ${backlog}`);
  if (exploreOrigin) changeLines.push(`- Explore origin: ${exploreOrigin}`);
  if (specsValue) changeLines.push(`- Specs: ${specsValue}`);
  if (inherited.Creates) changeLines.push(`- Creates: ${inherited.Creates}`);
  if (inherited.Parent !== undefined) changeLines.push(`- Parent: ${inherited.Parent}`);
  if (inherited.Child !== undefined) changeLines.push(`- Child: ${inherited.Child}`);
  let output = withoutChangeSection(source);
  return `${output.replace(/\s+$/, '')}\n\n${changeLines.join('\n')}\n`;
}

/**
 * The YAML text with the top-level `key` set to `value`: its line (and any indented continuation of a block
 * value) replaced in place, or one line appended at the end. Every other line stays as written.
 */
function setYamlKey(text, key, value) {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (index === -1) return `${text === '' || text.endsWith('\n') ? text : `${text}\n`}${key}: ${value}\n`;
  let end = index + 1;
  while (end < lines.length && /^[ \t-]/.test(lines[end])) end += 1;
  lines.splice(index, end - index, `${key}: ${value}`);
  return lines.join('\n');
}

/** Read a text file as LF text, with a writer that restores its CRLF line endings when it had them. */
function readKeepingEndings(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const crlf = raw.includes('\r\n');
  return { text: normalize(raw), write: (text) => fs.writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text, 'utf8') };
}

/** Whether a directory holds any file, at any depth; a missing directory holds none. */
function holdsFile(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  return entries.some((entry) => (entry.isDirectory() ? holdsFile(path.join(dir, entry.name)) : true));
}

const REQUEST_NOTES_HEADING = '## Request Additional Notes';

/**
 * The `##` sections of Markdown lines, `[{ key, line }]` (`line` the 0-based heading index): a heading inside a
 * fenced block or an HTML comment is content.
 */
function levelTwoSections(lines) {
  const sections = [];
  let fence = null;
  let comment = false;
  lines.forEach((line, index) => {
    if (fence) {
      if (new RegExp(`^ {0,3}${fence.char === '`' ? '`' : '~'}{${fence.length},}[ \t]*$`).test(line)) fence = null;
      return;
    }
    if (comment) {
      if (line.includes('-->')) comment = line.lastIndexOf('<!--') > line.lastIndexOf('-->');
      return;
    }
    const open = FENCE_OPEN.exec(line);
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      fence = { char: open[1][0], length: open[1].length };
      return;
    }
    const heading = HEADING.exec(line);
    if (heading && heading[1].length === 2) sections.push({ key: cleanHeading(heading[2]).toLowerCase(), line: index });
    else if (line.lastIndexOf('<!--') > line.lastIndexOf('-->')) comment = true;
  });
  return sections;
}

/** The body lines of the document's `## Additional notes`, outer blank lines dropped; [] when it has none. */
function requestNotesOf(text) {
  const all = normalize(text).split('\n');
  const sections = levelTwoSections(all);
  const index = sections.findIndex((section) => section.key === 'additional notes');
  const lines = index === -1 ? [] : all.slice(sections[index].line + 1, index + 1 < sections.length ? sections[index + 1].line : all.length);
  while (lines.length && lines[0].trim() === '') lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  return lines;
}

/**
 * The proposal text with its `## Request Additional Notes` section holding `notes` byte for byte: the existing
 * section replaced, or a new one written before `## Additional Notes` (the template order), or at the end.
 * Empty `notes` removes the section.
 */
function withRequestNotes(text, notes) {
  const lines = normalize(text).split('\n');
  const sections = levelTwoSections(lines);
  const own = sections.find((section) => section.key === 'request additional notes');
  const block = notes.length ? [REQUEST_NOTES_HEADING, '', ...notes, ''] : [];
  let before;
  let after;
  if (own) {
    const next = sections.find((section) => section.line > own.line);
    before = lines.slice(0, own.line);
    after = next ? lines.slice(next.line) : [];
  } else {
    if (!notes.length) return text;
    const anchor = sections.find((section) => section.key === 'additional notes');
    before = anchor ? lines.slice(0, anchor.line) : lines.slice();
    after = anchor ? lines.slice(anchor.line) : [];
  }
  while (before.length && before[before.length - 1].trim() === '') before.pop();
  const head = before.length ? [...before, ''] : [];
  if (after.length) return [...head, ...block, ...after].join('\n');
  const tail = [...head, ...block];
  while (tail.length && tail[tail.length - 1].trim() === '') tail.pop();
  return `${tail.join('\n')}\n`;
}

/**
 * The spec worker's metadata of one planned change (`plan-metadata`): merge the document's `Backlog origin`,
 * `Explore origin`, and `Specs: none` into the change's existing `.openspec.yaml`, and with `proposalFile` write
 * the document's `## Additional notes` into the proposal as `## Request Additional Notes`. No document changes
 * nothing. Returns `{ ok, changed, changed_files, warnings }`.
 */
function planMetadata({ cwd, change, documentFile = null, proposalFile = null }) {
  const usage = (message) => Object.assign(new Error(message), { usage: true });
  if (!change || !KEBAB_CASE.test(change)) throw usage('--change must be a kebab-case change name');
  const root = path.resolve(cwd || process.cwd());
  const changeDir = path.join(root, 'openspec', 'changes', change);
  const yamlPath = path.join(changeDir, '.openspec.yaml');
  if (!fs.existsSync(yamlPath)) throw new Error(`${path.relative(root, yamlPath)} does not exist; run openspec new change first`);
  const relative = (file) => path.relative(root, file).split(path.sep).join('/');
  const warnings = [];
  const changedFiles = [];
  if (!documentFile) return { ok: true, changed: false, changed_files: [], warnings };

  const text = readDocument(documentFile);
  const section = parseIssueSections(text).first('change');
  const values = section ? changeLineValues(visibleLines(section).filter((entry) => !entry.fenced).map((entry) => entry.text)) : {};
  const yamlFile = readKeepingEndings(yamlPath);
  const before = yamlFile.text;
  let yaml = before;

  const backlog = values['Backlog origin'];
  if (backlog) {
    if (!canonicalBacklogOrigin(backlog)) {
      warnings.push(`The document's Backlog origin ${backlog} is not a canonical issue URL and was left out of .openspec.yaml.`);
    } else {
      const existing = (/^backlog_origin:[ \t]*["']?([^\s"'#]*)/m.exec(yaml) || [])[1] || null;
      if (existing && existing !== backlog && canonicalBacklogOrigin(existing)) {
        warnings.push(`.openspec.yaml keeps its backlog_origin ${existing}; the document names ${backlog}.`);
      } else if (existing !== backlog) {
        yaml = setYamlKey(yaml, 'backlog_origin', backlog);
      }
    }
  }

  const explore = values['Explore origin'];
  if (explore) {
    const ids = parseExploreOrigin(explore);
    if (!ids) warnings.push(`The document's Explore origin is not ${EXPLORE_ORIGIN_FORM} and was left out of .openspec.yaml.`);
    else if (!new RegExp(`^explore_origin:[ \\t]*\\[${ids.join(', ')}\\][ \\t]*$`, 'm').test(yaml)) yaml = setYamlKey(yaml, 'explore_origin', `[${ids.join(', ')}]`);
  }

  if (values.Specs !== undefined) {
    const declaration = SPECS_NONE.exec(values.Specs);
    if (declaration && declaration[1].trim() !== '' && !holdsFile(path.join(changeDir, 'specs')) && !/^skip_specs:[ \t]*true[ \t]*$/m.test(yaml)) {
      yaml = setYamlKey(yaml, 'skip_specs', 'true');
    }
  }

  if (yaml !== before) {
    yamlFile.write(yaml);
    changedFiles.push(relative(yamlPath));
  }

  if (proposalFile) {
    const proposalPath = path.resolve(proposalFile);
    const proposal = readKeepingEndings(proposalPath);
    const current = proposal.text;
    const next = withRequestNotes(current, requestNotesOf(text));
    if (next !== current) {
      proposal.write(next);
      changedFiles.push(relative(proposalPath));
    }
  }
  return { ok: true, changed: changedFiles.length > 0, changed_files: changedFiles, warnings };
}

const HARNESSES = ['claude', 'opencode'];
const CD = 'node sai/tools/change-document.js';

const ISSUE_EXAMPLE = [
  '# Show the greeting in a banner',
  '',
  '## Problem',
  '',
  'The greeting has no visual emphasis.',
  '',
  '## Goal',
  '',
  'Show the greeting in a banner.',
  '',
  '## Scope',
  '',
  '- The page header.',
  '',
  '## Non-goals',
  '',
  '- No other page.',
  '',
  '## Open questions',
  '',
  'None.',
  '',
  '## Maturity',
  '',
  'Ready to propose',
  '',
].join('\n');
/** The dispatchable example of `check --help`: a placeholder document the help test checks as dispatchable. */
const DISPATCHABLE_EXAMPLE = [
  '# Show the greeting in a banner',
  '',
  '## Problem',
  'The greeting is easy to miss.',
  '',
  '## Goal',
  'Show the greeting in a banner.',
  '',
  '## Scope',
  '- The banner shows the greeting text.',
  '',
  '## Non-goals',
  'None.',
  '',
  '## Edge cases',
  '- E1: An empty greeting shows no banner.',
  '',
  '## Implementation notes',
  '- I1: The banner reuses the existing renderer.',
  '',
  '## Open questions',
  'None.',
  '',
  '## Maturity',
  'Ready to propose',
  '',
  '## Change',
  '- Change name: greeting-banner',
  '- Depends on: None',
  '',
].join('\n');

/** The flagged variant of the example: line 10 asks nothing but names a mutating git command. */
const FLAGGED_EXAMPLE_LINE = { line: 10, text: '- The banner explains what git commit does.' };

/** The verdicts example of `check --help`, for the example document with line 10 replaced by FLAGGED_EXAMPLE_LINE. */
const VERDICTS_EXAMPLE = [{ clause: 'mutating-git', line: 10, evidence: 'The line describes what the command does; it asks no one to run it.', verdict: 'context' }];

const indent = (text, prefix = '    ') => text.replace(/\n$/, '').split('\n').map((line) => `${prefix}${line}`);

const CHECK_NOTES = [
  'Validates one change document and reports whether it is dispatchable; --slice checks it as a member of a slice set.',
  'Prints {ok, profile, title, name, hash, change, sections, edge_cases, implementation_notes, out_of_scope_notes, violations: [{line, problem, detail}],',
  '  flagged: [{line, clause}], judgment: {ok, pending, violations, unknown, invalid, cleared}, dispatchable}. ok is the structural result; exit 0 only when dispatchable.',
  '',
  'Dispatchable: the document fails none of these checks, and every line the lexical pre-filter flags carries a context verdict:',
  '  - the first line is "# <title>" with a title, and there is no second "# " heading (one file holds one document);',
  '  - every "##" heading is a known section, appears once, and follows the order of the issue format; an optional section that is present is not empty;',
  '  - Problem, Goal, Scope, and Non-goals are agreed (not "Not agreed yet."), and Problem, Goal, and Scope are not empty;',
  '  - Open questions reads "None." and Maturity reads "Ready to propose";',
  '  - every item of Edge cases, Implementation notes, and Out-of-scope implementation notes carries its E# or I#, and an I# appears once per document;',
  '  - "## Change" is present, with a kebab-case "Change name:" and only the known keys (' + CHANGE_KEYS.join(', ') + '), each value in its form;',
  '  - with --slice (or in a check-set of two or more documents), at least one I# in Implementation notes.',
  '  An absent Edge cases or Implementation notes section reads as agreed empty. A heading or a --- line inside a fenced code block is content.',
  '  Example of a dispatchable document (placeholder content):',
  ...indent(DISPATCHABLE_EXAMPLE),
  '',
  'Verdicts file: one JSON array (use [] when nothing is flagged), one object per flagged (line, clause) pair:',
  '    {"clause": "<clause id>", "line": <line reported in flagged>, "evidence": "<one sentence>", "verdict": "violation|context"}',
  '  clause is one of: ' + HYGIENE_CLAUSES.map((clause) => clause.id).join(', ') + '; line is counted in the document file. A flagged line without a verdict',
  '  stays in judgment.pending; a violation verdict, a verdict for a line the tool did not flag, or a malformed verdict keeps the document undispatchable.',
  `  Example: with line ${FLAGGED_EXAMPLE_LINE.line} of the document above reading "${FLAGGED_EXAMPLE_LINE.text}", flagged lists {"line": ${FLAGGED_EXAMPLE_LINE.line}, "clause": "mutating-git"} and the verdicts file reads:`,
  ...indent(JSON.stringify(VERDICTS_EXAMPLE, null, 2)),
];

/** The output example of `check-set --help`: the shape of a real result, with placeholder values. */
const CHECK_SET_OUTPUT_EXAMPLE = {
  ok: true,
  dispatchable: false,
  profile: 'set',
  names: ['first-slice', 'second-slice'],
  order: ['first-slice', 'second-slice'],
  documents: [
    {
      index: 0, name: 'first-slice', title: 'Add the first slice', hash: '<sha256>', ok: true, dispatchable: true, violations: [], flagged: [],
      judgment: { ok: true, pending: [], violations: [], unknown: [], invalid: [], cleared: [] },
      references: { checked: 2, missing: [], unchecked: 0 },
    },
    {
      index: 1, name: 'second-slice', title: 'Add the second slice', hash: '<sha256>', ok: true, dispatchable: false, violations: [], flagged: [{ line: 12, clause: 'mutating-git' }],
      judgment: { ok: false, pending: [{ line: 12, clause: 'mutating-git' }], violations: [], unknown: [], invalid: [], cleared: [] },
      references: { checked: 3, missing: [{ kind: 'path', ref: 'src/missing.js', section: 'Scope' }], unchecked: 0 },
    },
  ],
  dependencies: [],
  blockers: [],
  removed: [],
  texts: ['<document 1 text>', '<document 2 text>'],
  violations: [],
};

/** A JSON object with one top-level key per line, and each element of an array of objects on its own line. */
function compactJson(value) {
  const lines = Object.entries(value).map(([key, item]) => {
    if (Array.isArray(item) && item.some((entry) => entry && typeof entry === 'object')) {
      return `  ${JSON.stringify(key)}: [\n${item.map((entry) => `    ${JSON.stringify(entry)}`).join(',\n')}\n  ]`;
    }
    return `  ${JSON.stringify(key)}: ${JSON.stringify(item)}`;
  });
  return `{\n${lines.join(',\n')}\n}`;
}

const CHECK_SET_NOTES = [
  'The pre-emit check of a crystallized set, one document included: every document as check reports it, plus the set rules.',
  'Each --verdicts-file belongs to the --document-file just before it (at most one per document; a verdicts file before any document is a usage error).',
  'With two or more documents each one is checked as a slice; --slice does the same for a lone document (one member of a larger set re-checked alone), whose Depends on is then neither read nor judged, because its dependencies live in the rest of the set.',
  'Set rules: unique change names; dependencies present and acyclic (the order comes back in order). With two or more documents also: every',
  '  out-of-scope I# is in scope of one document (UNOWNED_IMPLEMENTATION_ITEM); every document lists each I# of the set exactly once across',
  '  Implementation notes and Out-of-scope implementation notes (IMPLEMENTATION_ITEM_NOT_COVERED); each of the two sections lists its I# in',
  '  ascending order (IMPLEMENTATION_ITEM_ORDER); one I# has the same text in every document (IMPLEMENTATION_ITEM_TEXT_DIFFERS).',
  'Depends on takes change names of the set and issue URLs. A URL that is the Backlog origin of another document of the set is that',
  '  document\'s name; any other URL is an external issue, read from its own provider, and is never a missing dependency or a cycle.',
  'The issue state of each dependency outside the set is read, or taken from --dependency-states-file ({"<change-name or issue URL>": {"state":',
  '  "closed|closed-undelivered|open|unknown", "reason": ...}}). A closed one (completed) is removed from its document, whose file is rewritten,',
  '  and reported in removed ({document: <1-based>, name}); every other one is listed in dependencies ({document, name, state, reason}).',
  'With --cwd, a change name that openspec/changes/archive/ of that root holds as <date>-<name> is closed without reading its issue.',
  'Blocked by issues are read from their own providers or by URL in the same states file. Delivered issues appear in removed ({document, blocker});',
  '  the rest stay in the document and appear in blockers ({document, url, state, reason}) without failing validation.',
  '--cwd <project-root> adds references to each document: the reference precheck of issue-precheck.js (backticked paths, path:line, and',
  '  symbols against the working tree): {checked, missing: [{kind, ref, section}], unchecked}, or {missing: [], unchecked: null, error} when',
  '  the precheck failed (nothing was checked). An abbreviated path that matches the tree adds resolved (one match) or candidates (several) to its',
  '  missing entry. References never change ok or dispatchable. unchecked counts the symbols, bare filenames, and abbreviated paths',
  '  git could not search; they are never missing.',
  '  Creates: the references the "Creates:" line of "## Change" declares are skipped, because the change creates them: a declared path also',
  '  covers its path:line references, its ./ form, and its bare filename; a declared symbol covers its dotted members (NewThing covers',
  '  NewThing.run); a declared reference is skipped even after it comes to exist. An absent line declares nothing; a line with an item that',
  '  is not backticked fails check (INVALID_CREATES) and declares nothing.',
  'Top level: ok = every document and the set structurally valid; dispatchable = ok and every document dispatchable (judgment clean);',
  '  violations = the set rules (a set-level implementation-item violation names its 1-based document); texts = the checked texts.',
  'Per document: index (0-based), name, title, hash, ok, dispatchable, violations, flagged, judgment as check prints them, and references with --cwd.',
  'Exit 0 only when dispatchable; 1 otherwise; 2 on a usage or I/O error.',
  'Example output (placeholder values; one document per line):',
  ...indent(compactJson(CHECK_SET_OUTPUT_EXAMPLE)),
];

const ATTACH_EXAMPLE = JSON.stringify({
  document_files: [{
    document_file: '/path/to/document.md',
    hash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  }],
  correspondence: {
    version: 1,
    platform: 'github',
    role: 'parent',
    parent: 'https://github.com/owner/repo/issues/7',
    slices: [{ change_name: 'add-export', issue: 'https://github.com/owner/repo/issues/8', depends_on: [] }],
  },
}, null, 2);
/** The amended variant of the compare example: a letter-case fix in Goal and a different word in Scope. */
const COMPARE_AMENDED_EXAMPLE = DISPATCHABLE_EXAMPLE
  .replace('Show the greeting in a banner.', 'Show the greeting in a Banner.')
  .replace('- The banner shows the greeting text.', '- The banner shows the welcome text.');
const COMPARE_EXAMPLE = compareDocuments(DISPATCHABLE_EXAMPLE, COMPARE_AMENDED_EXAMPLE);
/** The change verdicts example of `compare --help`, for the comparison of COMPARE_EXAMPLE. */
const CHANGE_VERDICTS_EXAMPLE = {
  comparison_hash: COMPARE_EXAMPLE.comparison_hash,
  verdicts: [{ hunk: 'h1', verdict: 'typographic' }, { hunk: 'h2', verdict: 'content' }],
};
const PUBLISHED_EXAMPLE_FILE = '/path/to/published/greeting-banner.md';
/** The published file example of `compare-set --help`: the dispatchable example published as one document. */
const PUBLISHED_EXAMPLE = { documents: [{ change_name: 'greeting-banner', document_file: PUBLISHED_EXAMPLE_FILE, hash: hashDocument(DISPATCHABLE_EXAMPLE) }] };
const HANDOFF_ORIGIN_EXAMPLE = 'https://github.com/owner/repo/issues/8';
/** The correspondence example of `plan-handoff --help`: the `correspondence` object to-backlog returns for a published set. */
const CORRESPONDENCE_EXAMPLE = {
  version: 1,
  platform: 'github',
  role: 'parent',
  parent: 'https://github.com/owner/repo/issues/7',
  slices: [{ change_name: 'greeting-banner', issue: HANDOFF_ORIGIN_EXAMPLE, depends_on: [] }],
};

const CHANGE_VERDICTS_NOTES = [
  'Change verdicts file (closed format): one JSON object, every hunk id of the comparison judged exactly once:',
  '    {"comparison_hash": "<the comparison_hash printed>", "verdicts": [{"hunk": "<hunk id>", "verdict": "typographic|content"}, ...]}',
  '  typographic: spacing, letter case, punctuation, accents or diacritics, or the spelling of the same word. Anything that can change',
  '  the meaning (a negation, a number, a name, a different word) is content. A missing or repeated hunk, an unknown hunk or key, another',
  '  comparison_hash, or another verdict value is invalid: exit 1 with {ok: false, error}. The file is not read when there are no hunks.',
];

const COMPARE_NOTES = [
  'Compares a stored document with its amended text field by field (the title, each section, each "## Change" line) and prints',
  '  {ok: true, amend_kind, changed_fields, hunks, comparison_hash}, plus verdicts_required: true when amend_kind is null.',
  'changed_fields: every field whose text is not identical. A field whose text differs only in whitespace (each run read as one space)',
  '  has no hunk; the Backlog origin and Explore origin lines never have hunks. Every other difference is one hunk per run of differing',
  '  words: {id: "h<n>", field, stored, amended, before, after} (before and after: up to 5 unchanged words of the stored text around it);',
  '  ids count from h1 in field order, then position, and the same two texts give the same hunks. comparison_hash: the sha256 of the',
  '  canonical JSON (sorted keys) of the hunks array.',
  'amend_kind: metadata without hunks, or with every hunk judged typographic; content when any hunk is judged content; null when hunks',
  '  exist and no --change-verdicts-file was given (judge each hunk, then run compare again with the verdicts file).',
  ...CHANGE_VERDICTS_NOTES,
  `  Example: with stored.md the dispatchable example of check --help, and amended.md the same text with Goal reading "Show the greeting`,
  '  in a Banner." and Scope reading "- The banner shows the welcome text.", hunks reads:',
  ...indent(compactJson({ hunks: COMPARE_EXAMPLE.hunks })),
  '  and the change verdicts file reads:',
  ...indent(compactJson(CHANGE_VERDICTS_EXAMPLE)),
  'Exit 0 with ok: true (amend_kind null included); 1 on an invalid change verdicts file; 2 on a usage or I/O error.',
];

const COMPARE_SET_NOTES = [
  'Compares a published document set with the current documents of the set, both in set order, and prints',
  '  {ok: true, result, documents: [{change_name, result}], hunks, comparison_hash}.',
  'Published file (closed format): one JSON object, the documents in publication order; each hash is the sha256 of its document file',
  '  (line endings normalized, as hash prints it):',
  ...indent(compactJson(PUBLISHED_EXAMPLE)),
  '  A file whose content does not match its hash, a repeated or non-kebab-case change_name, a relative document_file, or an unknown',
  '  key exits 1 with {ok: false, error}.',
  'Each --document-file is one current document; its change name is read from its "Change name:" line.',
  'result: membership when the ordered change names differ (published_names and current_names are added; no documents, no hunks);',
  '  otherwise each document is unchanged (same hash, or no hunks) or has hunks as compare reports them, with ids "<change-name>:h<n>".',
  '  One comparison_hash covers the hunks of the whole set, and one --change-verdicts-file judges them (same closed format as compare,',
  '  the hunk being the prefixed id). A document is content when any of its hunks is judged content, unchanged when every one is',
  '  typographic, and verdicts_required without verdicts. The set result is content when any document is content, verdicts_required',
  '  when any document needs verdicts and none is content, unchanged otherwise.',
  'Exit 0 with ok: true; 1 on an invalid published file, a hash mismatch, a document without a change name, or invalid verdicts; 2 on a usage or I/O error.',
];

const PLAN_HANDOFF_NOTES = [
  'Pass --placeholder when the issue is stale or its contents are uncertain. This overrides URL recognition without changing the document.',
  'Prints the hand-off of an exported document to /sai-plan (default) or to /sai-direct-build (--target sai-direct-build): {ok: true, form, origin, block}. origin: the document\'s Backlog origin, or null.',
  'form: url when the Backlog origin is one https issue URL of a registered provider (the recognition of the issue import of both commands),',
  '  and without --slice the correspondence, when given, names no other issue for this change; with --slice the correspondence lists',
  '  this change name with exactly that issue (no correspondence: placeholder). Otherwise placeholder.',
  'block, a fenced code block to print as is: form url reads /<target> <url> (--unattended) inside the fence; form placeholder reads',
  '  /<target> (--unattended), the first 3 non-blank lines of the document, and a "..." line, which stand for the whole document. The',
  '  fence is longer than any backtick run inside. The marker (--unattended) is inert: removing both parentheses makes the run unattended.',
  'Correspondence file: the correspondence object to-backlog returns ({version, platform, role, parent, slices: [{change_name, issue,',
  '  depends_on}]}), checked as to-backlog checks it; an invalid one exits 1 with {ok: false, error}. Example:',
  ...indent(compactJson(CORRESPONDENCE_EXAMPLE)),
  `  With it, a document named greeting-banner whose Backlog origin is ${HANDOFF_ORIGIN_EXAMPLE} gets form url under --slice.`,
  'Exit 0 with ok: true; 1 on an invalid correspondence file; 2 on a usage or I/O error.',
];

const PLAN_METADATA_EXAMPLE_YAML = ['schema: sai-workflow', 'created: 2026-01-31', ''].join('\n');
const PLAN_METADATA_EXAMPLE_CHANGE = [
  '## Change',
  '- Change name: greeting-banner',
  '- Depends on: None',
  '- Backlog origin: https://github.com/owner/repo/issues/12',
  '- Explore origin: opencode ses_0123456789abcdef, claude 88a1341a-aab7-4efe-82d8-58de66098f65',
  '- Specs: none — documentation only',
].join('\n');

const PLAN_METADATA_NOTES = [
  'The spec worker\'s metadata of one planned change. Run it after openspec new change and before writing proposal.md; run it again with',
  '  --proposal after writing proposal.md. Without --document-file nothing changes: an existing origin, explore_origin, and',
  '  "## Request Additional Notes" section stay as they are.',
  'With --document-file, the document\'s "## Change" lines are merged into openspec/changes/<name>/.openspec.yaml (which must exist), every',
  '  other key and line kept as written:',
  '  - Backlog origin: written as backlog_origin. A different valid backlog_origin already in the file is kept, with a warning; a',
  '    non-canonical URL is left out, with a warning. A parent URL never replaces the selected issue.',
  '  - Explore origin: written as the flat flow list explore_origin: [<sessionID>, <sessionID>], bare ids in document order; an invalid',
  '    value is left out, with a warning.',
  '  - Specs: none — <reason>: sets skip_specs: true only while the change\'s specs/ holds no file (files on disk win). No declaration, no marker.',
  '--proposal <path> (relative to the current directory; openspec instructions returns it absolute): the document\'s "## Additional notes" body (outer blank lines dropped) becomes the proposal\'s "## Request Additional Notes"',
  '  section byte for byte, replacing an existing one or written before "## Additional Notes" (else at the end). A document without',
  '  "## Additional notes" removes the section. A heading inside a fence or an HTML comment is content. A file with CRLF line endings keeps them.',
  'Prints {ok: true, changed, changed_files, warnings}: changed is true when a file was written; changed_files are the written paths,',
  '  relative to --cwd. Exit 0 with ok: true; 1 with {ok: false, error} when .openspec.yaml is missing; 2 on a usage error or a missing file.',
  '  Example: with .openspec.yaml reading',
  ...indent(PLAN_METADATA_EXAMPLE_YAML),
  '  and the dispatchable example of check --help with its "## Change" section reading',
  ...indent(PLAN_METADATA_EXAMPLE_CHANGE),
  '  with an empty specs/, the file afterwards reads',
  ...indent(`${PLAN_METADATA_EXAMPLE_YAML}backlog_origin: https://github.com/owner/repo/issues/12\nexplore_origin: [ses_0123456789abcdef, 88a1341a-aab7-4efe-82d8-58de66098f65]\nskip_specs: true\n`),
];

const USAGE = {
  subcommands: {
    check: {
      usage: [`${CD} check --document-file <path> [--verdicts-file <path>] [--slice]`],
      notes: CHECK_NOTES,
      examples: [`${CD} check --document-file document.md`, `${CD} check --document-file document.md --verdicts-file verdicts.json --slice`],
      flags: { '--document-file': true, '--verdicts-file': true, '--slice': false, '--json': false },
      required: ['--document-file'],
    },
    blockers: {
      usage: [`${CD} blockers --document-file <path> [--cwd <project-root>]`],
      notes: ['Reads the state of each value on the "Depends on:" and "Blocked by:" lines: a URL from its provider, a change name from openspec/changes/archive/ under --cwd (delivered), else from its issue through the Backlog origin. A prerequisite written twice (on both lines, or as a name and as its issue URL) is one entry. Each entry is {reference, state, reason} with state closed (delivered), closed-undelivered, open, or unknown. Offline checks never read it; a start asks or stops on it.'],
      examples: [`${CD} blockers --document-file document.md --cwd .`],
      flags: { '--document-file': true, '--cwd': true, '--json': false },
      required: ['--document-file'],
    },
    'check-set': {
      usage: [`${CD} check-set --document-file <path> [--verdicts-file <path>] [--document-file <path> [--verdicts-file <path>] ...] [--cwd <project-root>] [--slice] [--dependency-states-file <path>]`],
      notes: CHECK_SET_NOTES,
      examples: [
        `${CD} check-set --document-file slice-1.md --verdicts-file slice-1.verdicts.json --document-file slice-2.md --verdicts-file slice-2.verdicts.json --cwd .`,
        `${CD} check-set --document-file document.md --verdicts-file verdicts.json --cwd .`,
        `${CD} check-set --document-file slice-2.md --verdicts-file slice-2.verdicts.json --cwd . --slice`,
      ],
      flags: { '--document-file': { repeat: true }, '--verdicts-file': { repeat: true }, '--cwd': true, '--slice': false, '--dependency-states-file': true, '--json': false },
      required: ['--document-file'],
    },
    hash: {
      usage: [`${CD} hash --document-file <path>`],
      notes: ['Prints the sha256 of the whole document file, line endings normalized to LF.'],
      examples: [`${CD} hash --document-file document.md`],
      flags: { '--document-file': true, '--json': false },
      required: ['--document-file'],
    },
    'verify-file': {
      usage: [`${CD} verify-file --document-file <path> --document-hash <sha256>`],
      notes: ['Verifies an exported document file against its hash; a file without a "# <title>" first line or with more than one document fails.'],
      examples: [`${CD} verify-file --document-file document.md --document-hash 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`],
      flags: { '--document-file': true, '--document-hash': true, '--json': false },
      required: ['--document-file', '--document-hash'],
    },
    compare: {
      usage: [`${CD} compare --stored-file <path> --document-file <path> [--change-verdicts-file <path>]`],
      notes: COMPARE_NOTES,
      examples: [`${CD} compare --stored-file stored.md --document-file amended.md`, `${CD} compare --stored-file stored.md --document-file amended.md --change-verdicts-file change-verdicts.json`],
      flags: { '--stored-file': true, '--document-file': true, '--change-verdicts-file': { once: true }, '--json': false },
      required: ['--stored-file', '--document-file'],
    },
    'compare-set': {
      usage: [`${CD} compare-set --published-file <path> --document-file <path> [--document-file <path> ...] [--change-verdicts-file <path>]`],
      notes: COMPARE_SET_NOTES,
      examples: [
        `${CD} compare-set --published-file published.json --document-file first-slice.md --document-file second-slice.md`,
        `${CD} compare-set --published-file published.json --document-file document.md --change-verdicts-file change-verdicts.json`,
      ],
      flags: { '--published-file': { once: true }, '--document-file': { repeat: true }, '--change-verdicts-file': { once: true }, '--json': false },
      required: ['--published-file', '--document-file'],
    },
    'plan-handoff': {
      usage: [`${CD} plan-handoff --document-file <path> [--target <sai-plan|sai-direct-build>] [--correspondence-file <path>] [--slice] [--placeholder]`],
      notes: PLAN_HANDOFF_NOTES,
      examples: [`${CD} plan-handoff --document-file document.md`, `${CD} plan-handoff --document-file document.md --target sai-direct-build`, `${CD} plan-handoff --document-file document.md --correspondence-file correspondence.json --slice`],
      flags: { '--document-file': { once: true }, '--target': { once: true }, '--correspondence-file': { once: true }, '--slice': false, '--placeholder': false, '--json': false },
      required: ['--document-file'],
    },
    sections: {
      usage: [`${CD} sections [--origin <issue-url>] [--input-file <path>]`],
      notes: ['Reads the sections of an issue description (from the input file, or stdin) for the issue intake; --origin is the imported issue URL, which the reported backlog_origin always takes (a different Backlog origin named in the text is warned about, not taken).'],
      examples: [`${CD} sections --origin https://github.com/owner/repo/issues/12 --input-file issue.md`],
      content: [{ invocation: `${CD} sections --origin https://github.com/owner/repo/issues/12 --input-file issue.md`, text: ISSUE_EXAMPLE }],
      flags: { '--origin': true, '--input-file': true, '--json': false },
    },
    compose: {
      usage: [`${CD} compose --input-file <issue> --output-file <path> [--backlog-origin <issue-url>] [--change-name <name>] [--explore-origin "<harness> <session>[, <harness> <session>...]" ...] [--specs <value>]`],
      notes: [
        'Writes the literal issue text with its "## Change" section rebuilt as one change document, and prints {document_file, hash}. It reads no repository and runs no check.',
        'Every "## Change" line the issue carries is kept as written (Change name, Depends on, Blocked by, Backlog origin, Explore origin, Specs, Creates, Parent, Child); the flags add or override:',
        '  --change-name, --backlog-origin, and --specs ("none — <reason>") replace the inherited line;',
        '  --explore-origin is repeatable and takes one entry or a full list (the value change-telemetry.js explore-origin returns); its entries are appended',
        '  to the inherited Explore origin list in order, each with its harness prefix, skipping a session id the list already holds; the inherited list stays as written.',
        'Without --backlog-origin and without an inherited line there is no Backlog origin line.',
      ],
      examples: [
        `${CD} compose --input-file issue.md --backlog-origin https://github.com/owner/repo/issues/12 --change-name greeting-banner --output-file document.md`,
        `${CD} compose --input-file issue.md --backlog-origin https://github.com/owner/repo/issues/12 --change-name greeting-banner --explore-origin "claude 88a1341a-aab7-4efe-82d8-58de66098f65, opencode ses_0123456789abcdef" --specs "none — documentation only" --output-file document.md`,
      ],
      content: [
        { invocation: `${CD} compose --input-file issue.md --backlog-origin https://github.com/owner/repo/issues/12 --change-name greeting-banner --output-file document.md`, text: ISSUE_EXAMPLE },
        { invocation: `${CD} compose --input-file issue.md --backlog-origin https://github.com/owner/repo/issues/12 --change-name greeting-banner --explore-origin "claude 88a1341a-aab7-4efe-82d8-58de66098f65, opencode ses_0123456789abcdef" --specs "none — documentation only" --output-file document.md`, text: `${ISSUE_EXAMPLE}\n## Change\n\n- Change name: greeting-banner\n- Explore origin: opencode ses_0123456789abcdef\n` },
      ],
      flags: { '--input-file': true, '--backlog-origin': true, '--output-file': true, '--change-name': true, '--explore-origin': true, '--specs': true, '--json': false },
      required: ['--input-file', '--output-file'],
    },
    split: {
      usage: [`${CD} split --document-file <path> [--document-hash <sha256>]`],
      notes: ['Prints the title line and the description of a verified document: the issue title and description of its publication.'],
      examples: [`${CD} split --document-file document.md --document-hash 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`],
      flags: { '--document-file': true, '--document-hash': true, '--json': false },
      required: ['--document-file'],
    },
    'set-origin': {
      usage: [`${CD} set-origin --document-file <path> --origin <issue-url> [--replace-origin] [--harness <claude|opencode>]`],
      notes: [
        'Writes a copy of a stored document whose Backlog origin is the given issue URL, from a completed single publication or an imported issue; a different existing value is kept and reported.',
        '--replace-origin replaces a different existing Backlog origin with the given URL (action "replaced"). It applies only to a document that was never published; the caller confirms that from the store, the tool does not.',
      ],
      examples: [
        `${CD} set-origin --document-file document.md --origin https://github.com/owner/repo/issues/12 --harness claude`,
        `${CD} set-origin --document-file document.md --origin https://github.com/owner/repo/issues/12 --replace-origin --harness claude`,
      ],
      flags: { '--document-file': true, '--origin': true, '--replace-origin': false, '--harness': HARNESSES, '--json': false },
      required: ['--document-file', '--origin'],
    },
    'attach-origin': {
      usage: [`${CD} attach-origin --input-file <path> [--harness <claude|opencode>]`],
      notes: ['Use the verified document paths and hashes of the complete set and the parent/child correspondence returned by publication. Each document takes its child issue URL as Backlog origin, and the amended documents go to a private directory.'],
      examples: [`${CD} attach-origin --input-file attach.json --harness opencode`],
      content: [{ invocation: `${CD} attach-origin --input-file attach.json --harness opencode`, text: ATTACH_EXAMPLE }],
      flags: { '--input-file': true, '--harness': HARNESSES, '--json': false },
      required: ['--input-file'],
    },
    'plan-metadata': {
      usage: [`${CD} plan-metadata --change <name> [--document-file <path>] [--proposal <path>] [--cwd <project-root>]`],
      notes: PLAN_METADATA_NOTES,
      examples: [
        `${CD} plan-metadata --change greeting-banner --document-file /path/to/document.md --cwd /path/to/project`,
        `${CD} plan-metadata --change greeting-banner --document-file /path/to/document.md --proposal /path/to/project/openspec/changes/greeting-banner/proposal.md --cwd /path/to/project`,
      ],
      flags: { '--change': { once: true }, '--document-file': { once: true }, '--proposal': { once: true }, '--cwd': { once: true }, '--json': false },
      required: ['--change'],
    },
  },
};

function usage() {
  return usageKit.render(USAGE);
}

const VALUE_FLAGS = ['--document-file', '--document-hash', '--verdicts-file', '--stored-file', '--input-file', '--origin', '--harness', '--dependency-states-file',
  '--backlog-origin', '--explore-origin', '--specs', '--change-name', '--output-file', '--cwd', '--change-verdicts-file', '--published-file', '--correspondence-file',
  '--change', '--proposal', '--target'];

function parseArgs(argv) {
  // `pairedVerdicts[i]` is the verdicts file that follows the i-th --document-file (check-set); `orphanVerdicts` marks one with no document before it.
  const opts = { command: null, help: false, slice: false, exploreOrigins: [], documents: [], pairedVerdicts: [], orphanVerdicts: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      // Always JSON.
    } else if (arg === '--slice') {
      opts.slice = true;
    } else if (arg === '--placeholder') {
      opts.placeholder = true;
    } else if (arg === '--replace-origin') {
      opts.replaceOrigin = true;
    } else if (VALUE_FLAGS.includes(arg)) {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) return { error: `${arg} requires a value` };
      const value = argv[++i];
      if (arg === '--document-file') {
        opts.documents.push(value);
        opts.pairedVerdicts.push(undefined);
      } else if (arg === '--explore-origin') opts.exploreOrigins.push(value);
      else if (arg === '--verdicts-file') {
        opts[arg.slice(2)] = value;
        const last = opts.pairedVerdicts.length - 1;
        if (last < 0 || opts.pairedVerdicts[last] !== undefined) opts.orphanVerdicts = true;
        else opts.pairedVerdicts[last] = value;
      }
      else opts[arg.slice(2)] = value;
    } else if (arg.startsWith('--')) {
      return { error: `unknown flag: ${arg}` };
    } else if (opts.command === null) {
      opts.command = arg;
    } else {
      return { error: `unexpected positional argument: ${arg}` };
    }
  }
  return { opts };
}

function readDocument(file) {
  return fs.readFileSync(file, 'utf8');
}

function main(argv, readStdin = () => fs.readFileSync(0, 'utf8'), dependencyStates = new Map()) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const parsed = parseArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n${usage()}\n`);
    return 2;
  }
  const { opts } = parsed;
  if (opts.help) {
    process.stdout.write(`${usage()}\n`);
    return 0;
  }
  const single = () => {
    if (opts.documents.length !== 1) throw Object.assign(new Error(`${opts.command} requires exactly one --document-file`), { usage: true });
    return opts.documents[0];
  };
  const emit = (value) => process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);

  try {
    if (opts.command === 'blockers') return blockersCommand(readDocument(single()), opts.cwd);
    if (opts.command === 'verify-file') {
      verifyDocumentFile(single(), opts['document-hash']);
      process.stdout.write(`${JSON.stringify({ ok: true, hash: opts['document-hash'], document_file: opts.documents[0] })}\n`);
      return 0;
    }
    if (opts.command === 'hash') {
      const text = readDocument(single());
      const shape = documentShape(text);
      if (shape) {
        emit({ ok: false, error: shape });
        return 1;
      }
      emit({ ok: true, hash: hashDocument(text) });
      return 0;
    }
    if (opts.command === 'check') {
      const text = readDocument(single());
      let verdicts = [];
      if (opts['verdicts-file']) {
        try {
          verdicts = JSON.parse(fs.readFileSync(opts['verdicts-file'], 'utf8'));
          if (!Array.isArray(verdicts)) throw new Error('verdicts must be a JSON array');
        } catch (error) {
          const result = checkDocument(text, { sliced: opts.slice });
          result.violations.push(violation(1, 'VERDICTS_UNPARSEABLE', `the verdicts file must be a JSON array: ${error.message}`));
          result.ok = false;
          result.dispatchable = false;
          emit(result);
          return 1;
        }
      }
      const result = checkDocument(text, { verdicts, sliced: opts.slice });
      emit(result);
      return result.dispatchable ? 0 : 1;
    }
    if (opts.command === 'check-set') {
      if (opts.orphanVerdicts) throw Object.assign(new Error('check-set: each --verdicts-file follows the --document-file it judges, at most one per document'), { usage: true });
      if (opts.cwd !== undefined && !(fs.existsSync(opts.cwd) && fs.statSync(opts.cwd).isDirectory())) throw Object.assign(new Error(`--cwd is not a directory: ${opts.cwd}`), { usage: true });
      const states = opts['dependency-states-file'] ? new Map(Object.entries(JSON.parse(fs.readFileSync(opts['dependency-states-file'], 'utf8')))) : dependencyStates;
      const texts = opts.documents.map(readDocument);
      const verdicts = [];
      const verdictErrors = [];
      opts.pairedVerdicts.forEach((file, index) => {
        if (file === undefined) return;
        try {
          const list = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (!Array.isArray(list)) throw new Error('verdicts must be a JSON array');
          verdicts[index] = list;
        } catch (error) {
          if (error.code === 'ENOENT') throw error;
          verdictErrors[index] = error.message;
        }
      });
      const result = checkSet(texts, states, { verdicts, verdictErrors, slice: opts.slice, cwd: opts.cwd ? path.resolve(opts.cwd) : null, coverage: true });
      // A document whose closed dependency was removed is rewritten in place, so the file registered next carries the new Depends on.
      for (const index of new Set(result.removed.map((entry) => entry.document - 1))) fs.writeFileSync(opts.documents[index], result.texts[index]);
      emit(result);
      return result.dispatchable ? 0 : 1;
    }
    if (opts.command === 'compare') {
      if (!opts['stored-file'] || opts.documents.length !== 1) throw Object.assign(new Error('compare requires --stored-file and --document-file'), { usage: true });
      const verdicts = opts['change-verdicts-file'] ? readChangeVerdictsFile(opts['change-verdicts-file']) : undefined;
      const result = compareDocuments(readDocument(opts['stored-file']), readDocument(opts.documents[0]), verdicts);
      emit(Object.assign({ ok: true }, result, result.amend_kind === null ? { verdicts_required: true } : {}));
      return 0;
    }
    if (opts.command === 'compare-set') {
      if (!opts['published-file'] || opts.documents.length === 0) throw Object.assign(new Error('compare-set requires --published-file and at least one --document-file'), { usage: true });
      const published = readPublishedFile(opts['published-file']);
      const texts = opts.documents.map(readDocument);
      const verdicts = opts['change-verdicts-file'] ? readChangeVerdictsFile(opts['change-verdicts-file']) : undefined;
      emit(Object.assign({ ok: true }, compareSet(published, texts, verdicts)));
      return 0;
    }
    if (opts.command === 'plan-handoff') {
      const text = readDocument(single());
      let correspondence = null;
      if (opts['correspondence-file']) {
        try {
          correspondence = JSON.parse(fs.readFileSync(opts['correspondence-file'], 'utf8'));
        } catch (error) {
          if (error.code === 'ENOENT') throw error;
          throw new Error(`the correspondence file is not JSON: ${error.message}`);
        }
      }
      emit(Object.assign({ ok: true }, planHandoff(text, { correspondence, slice: opts.slice, target: opts.target, placeholder: opts.placeholder })));
      return 0;
    }
    if (opts.command === 'sections') {
      const input = opts['input-file'] ? inputReader.readInputFile(opts['input-file']) : readStdin();
      emit(Object.assign({ ok: true }, readIssue(input, { origin: opts.origin || null })));
      return 0;
    }
    if (opts.command === 'compose') {
      const input = inputReader.readInputFile(opts['input-file']);
      const output = composeChangeDocument(input, {
        backlogOrigin: opts['backlog-origin'] || null,
        exploreOrigins: opts.exploreOrigins,
        specs: opts.specs === undefined ? null : opts.specs,
        changeName: opts['change-name'] || null,
      });
      fs.writeFileSync(opts['output-file'], output, 'utf8');
      emit({ document_file: opts['output-file'], hash: hashDocument(output) });
      return 0;
    }
    if (opts.command === 'split') {
      const file = single();
      const text = opts['document-hash'] ? verifyDocumentFile(file, opts['document-hash']) : readDocument(file);
      emit(Object.assign({ ok: true }, splitDocument(text)));
      return 0;
    }
    if (opts.command === 'set-origin') {
      if (!opts.origin) throw Object.assign(new Error('set-origin requires --origin'), { usage: true });
      const result = applyImportedOrigin(readDocument(single()), opts.origin, { replace: opts.replaceOrigin === true });
      const transfer = require('./subagent-reports');
      const { dir } = transfer.open(opts.harness);
      const reference = transfer.put(dir, 'document.md', Buffer.from(result.text, 'utf8'));
      emit({ ok: true, action: result.action, origin: result.origin, hash: hashDocument(result.text), document_file: reference.path, transfer_dir: dir });
      return 0;
    }
    if (opts.command === 'attach-origin') {
      if (!opts['input-file']) throw Object.assign(new Error('attach-origin requires --input-file'), { usage: true });
      const result = prepareAttachOrigin(inputReader.readInputFile(opts['input-file']));
      const transfer = require('./subagent-reports');
      const { dir } = transfer.open(opts.harness);
      const documents = result.documents.map((document) => {
        const reference = transfer.put(dir, `${document.name}.md`, Buffer.from(document.text, 'utf8'));
        return { name: document.name, hash: document.hash, backlog_origin: document.backlog_origin, document_file: reference.path };
      });
      emit({ ok: true, order: result.order, documents, transfer_dir: dir });
      return 0;
    }
    if (opts.command === 'plan-metadata') {
      emit(planMetadata({ cwd: opts.cwd, change: opts.change, documentFile: opts.documents[0] || null, proposalFile: opts.proposal || null }));
      return 0;
    }
  } catch (error) {
    if (error.usage || error instanceof inputReader.InputFileError || error.code === 'ENOENT') {
      process.stderr.write(`${error.message}\n`);
      return 2;
    }
    if (['verify-file', 'compare', 'compare-set', 'plan-handoff', 'attach-origin', 'set-origin', 'plan-metadata'].includes(opts.command)) {
      emit({ ok: false, error: error.message });
      return 1;
    }
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  process.stderr.write(`sub-command "check", "check-set", "blockers", "hash", "verify-file", "compare", "compare-set", "plan-handoff", "sections", "compose", "split", "set-origin", "attach-origin" or "plan-metadata" required.\n${usage()}\n`);
  return 2;
}

/**
 * The command runner of the GitHub adapter: `gh` with its input on stdin, bounded by the backlog tools' process
 * limit, so a hung `gh` ends with its process tree and its dependency reads `unknown` instead of stalling the check.
 */
function githubIo() {
  const { runProcess } = require('./backlog-process');
  return {
    run: async (command, args, input) => {
      const result = await runProcess(command, args, { step: 'read a dependency issue', input: input ?? '', encoding: 'utf8', shell: false, maxBuffer: 64 * 1024 * 1024 });
      if (result.error || result.status !== 0) throw new Error(`${command}: ${result.error?.message || result.stderr || `exit ${result.status}`}`);
      return result.stdout;
    },
  };
}

/**
 * The state of each prerequisite on the `Blocked by:` and `Depends on:` lines of one document, as `{reference, state, reason}`.
 * A prerequisite is reported once, as first written: two forms of one issue URL, or a name and the URL of its issue, are one.
 */
async function readBlockers(text, io, cwd = null) {
  const { change } = checkDocument(text);
  const issues = new Map();
  const states = await readDependencyStates([text], io, false, cwd, issues);
  const references = new Map();
  for (const reference of [...change.blocked_by, ...change.depends_on]) {
    const identity = referenceIdentity(issues.get(reference) ?? reference);
    if (!references.has(identity)) references.set(identity, reference);
  }
  return [...references.values()].map((reference) => ({ reference, ...(states.get(reference) ?? { state: 'unknown', reason: 'the value was not read' }) }));
}

/** `blockers`: the prerequisites of one document with their states, as JSON. */
async function blockersCommand(text, cwd = null) {
  const check = checkDocument(text);
  const shape = documentShape(text) || check.violations[0];
  if (shape) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: shape }, null, 2)}\n`);
    return 1;
  }
  const blockers = await readBlockers(text, githubIo(), cwd ? path.resolve(cwd) : null);
  process.stdout.write(`${JSON.stringify({ ok: true, blockers }, null, 2)}\n`);
  return 0;
}

async function cli(argv) {
  const { opts } = parseArgs(argv);
  if (opts && opts.command === 'check-set' && !opts.help && !opts['dependency-states-file'] && opts.documents.length > 0) {
    let states = new Map();
    try { states = await readDependencyStates(opts.documents.map(readDocument), githubIo(), opts.slice, opts.cwd ? path.resolve(opts.cwd) : null); } catch { /* main reports the unreadable file */ }
    return main(argv, undefined, states);
  }
  return main(argv);
}

module.exports = {
  withRelations,
  publishedBodyViolations,
  setReferenceNames,
  SECTIONS,
  MANDATORY_SECTIONS,
  OPTIONAL_SECTIONS,
  MATURITY_VALUES,
  CHANGE_KEYS,
  HYGIENE_CLAUSES,
  AMEND_METADATA_KEYS,
  parseIssueSections,
  sectionMap,
  visibleLines,
  listItems,
  checkDocument,
  checkSet,
  readDependencyStates,
  readBlockers,
  removeClosedDependencies,
  resolveJudgment,
  flagDocument,
  hashDocument,
  isRetiredBlockFormat,
  RETIRED_FORMAT_DETAIL,
  documentShape,
  verifyDocumentFile,
  compareDocuments,
  diffDocuments,
  validateChangeVerdicts,
  compareSet,
  changeNameOf,
  readChangeName,
  isChangeName,
  readPublishedFile,
  planHandoff,
  comparisonHash,
  CHANGE_VERDICT_VALUES,
  COMPARE_AMENDED_EXAMPLE,
  CHANGE_VERDICTS_EXAMPLE,
  PUBLISHED_EXAMPLE,
  PUBLISHED_EXAMPLE_FILE,
  CORRESPONDENCE_EXAMPLE,
  HANDOFF_ORIGIN_EXAMPLE,
  splitDocument,
  readSet,
  setChangeLine,
  applyImportedOrigin,
  resolveImportedOrigin,
  attachBacklogOrigins,
  analyzeIssueSections,
  readIssue,
  issueToMarkdown,
  isHtmlDescription,
  composeChangeDocument,
  mergeExploreOrigin,
  prepareAttachOrigin,
  planMetadata,
  withRequestNotes,
  PLAN_METADATA_EXAMPLE_YAML,
  PLAN_METADATA_EXAMPLE_CHANGE,
  DISPATCHABLE_EXAMPLE,
  FLAGGED_EXAMPLE_LINE,
  VERDICTS_EXAMPLE,
  CHECK_SET_OUTPUT_EXAMPLE,
  parseExploreOrigin,
  main,
  USAGE,
};

if (require.main === module) {
  cli(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
