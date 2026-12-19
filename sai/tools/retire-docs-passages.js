#!/usr/bin/env node

'use strict';

/**
 * retire-docs-passages — deterministic applied-passage discovery for /sai-retire-docs.
 *
 * A retired decision record leaves its rule behind when an instruction passage applies the
 * decision without citing the record. This tool makes that bounded search reproducible: it
 * derives distinctive terms from one record, searches the instruction roots, and returns each
 * literal block that matches.
 *
 * Sub-commands:
 *   scan      Derive the record's terms, report the generic ones it excluded, and return each
 *             matching sentence, list item, or paragraph as path, starting line,
 *             contiguous quote, and byte range. Read-only.
 *   validate  Accept one reviewer verdict per finding, verify every literal quote against the
 *             current source bytes, and return the accepted blocks with their byte ranges and
 *             the file hash each one expects. Read-only.
 *   remove    Delete one accepted block after verifying the file hash, the exact range, and the
 *             exact quoted bytes. Refuses without writing on any mismatch. The only mutation.
 *   shift     After a successful removal, update the expected file hash and shift every later
 *             range in that file by the bytes removed, refusing a pending range that intersects
 *             them. Writes only the findings file.
 *
 * A finding's `quote` is the literal block text without its trailing newline; its byte range
 * includes the one trailing newline, so removal leaves the surrounding bytes as they were.
 * Headings are never a removable block.
 *
 * Usage:
 *   node sai/tools/retire-docs-passages.js scan --record-file <path> --root <dir> [--root <dir> ...]
 *     [--cwd <project-root>] [--generic-limit <count>] [--out-file <path>]
 *   node sai/tools/retire-docs-passages.js validate --findings-file <path> --verdicts-file <path>
 *     [--cwd <project-root>] [--out-file <path>]
 *   node sai/tools/retire-docs-passages.js remove --findings-file <path> --identifier <F#>
 *     [--cwd <project-root>]
 *   node sai/tools/retire-docs-passages.js shift --findings-file <path> --file <path>
 *     --removed-start <byte> --removed-end <byte> --expected-sha256 <hex> [--decided <F#> ...]
 *     [--cwd <project-root>] [--out-file <path>]
 *
 * Exit codes: 0 = reported or applied; 1 = refused (a stale scan, a mismatched quote, an
 * intersecting range, an invalid verdict set) with a JSON object on stdout; 2 = usage or IO error.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const usageKit = require('./usage');

const FAMILIES = ['adr', 'ddr'];
const DEFAULT_GENERIC_LIMIT = 10;
const MARKDOWN = /\.md$/i;
const HEADING = /^ {0,3}#{1,6}(?:\s|$)/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
const LIST_MARKER = /^(\s*)([-*+]|\d+[.)])\s+/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

const KIND_PRIORITY = {
  identifier: 0,
  path: 1,
  command: 2,
  capability: 3,
  relationship: 4,
  slug: 5,
  title: 6,
  vocabulary: 7,
};

const STOPWORDS = new Set(`
  a an the and or but if then else when whenever while before after until unless
  this that these those it its is are was were be been being have has had do does did
  not no yes shall must should may can could would will with without within into from
  for to of on in at by as per each every any all some one two both same other such
  only also than more most less least via over under between across through about
  above below again because so they them their we you your our us i he she his her
  him which who whom whose what where why how there here now new use used uses using
  make makes made set sets get gets got add adds added remove removes removed keep
  keeps kept change changes changed work works worked need needs needed file files
  line lines text section sections case cases part parts value values name names path
  paths rule rules step steps present return returns returned read reads reading write
  writes written call calls called calls into onto out up down back still just even
  first second last next previous given both either neither another other others
  happens happen happen held hold holds gives give given taking take takes taken
  comes come came goes go went requires require required follows follow followed
  means mean becomes become remains remain stays stay leave leaves left moves move
  moved exists exist existing contained contains contain includes include included
  generate generates generated generate create creates created produces produce produced
`.trim().split(/\s+/));

// The verdicts file a reviewer writes for `validate`, with placeholders where real values go.
const VERDICTS_EXAMPLE = [
  '{',
  '  "verdicts": [',
  '    {',
  '      "identifier": "<F#>",',
  '      "literal": <true|false>,',
  '      "applies": <true|false>,',
  '      "reason": "<one line>",',
  '      "revised_block": { "path": "<path>", "start_byte": <start>, "end_byte": <end>, "quote": "<block>" }',
  '    }',
  '  ]',
  '}',
];

const USAGE = {
  subcommands: {
    scan: {
      usage: [
        'node sai/tools/retire-docs-passages.js scan --record-file <path> --root <dir> [--root <dir> ...] [--cwd <project-root>] [--generic-limit <count>] [--out-file <path>]',
      ],
      examples: [
        'node sai/tools/retire-docs-passages.js scan --record-file docs/ddr/0008-backfill-prohibited-design-artifacts.md --root sai/commands --root sai/policies --root skills',
        'node sai/tools/retire-docs-passages.js scan --record-file docs/adr/0007-backfill-diff-source-interactive-selection.md --root sai/commands --root sai/policies --root skills --generic-limit 4 --out-file /tmp/opencode/sai/scan.json',
      ],
      notes: [
        '--root is repeatable: give each instruction root once.',
        'A term found in more than --generic-limit instruction files (10 by default) is excluded',
        'as generic and reported; a term found in none is reported as unmatched and not searched.',
        'Result: ok, record {path, family, number, title, slug}, roots, terms {text, kind, files},',
        'excluded_terms {text, kind, files, reason: generic|unmatched}, notices, skipped (true when no searchable',
        'term remains), and findings. Each finding: identifier (F1, F2, ...), path, start_line, start_byte and',
        'end_byte (zero-based UTF-8 range, end exclusive, holding the trailing separator), quote (the literal block',
        'without that separator), terms, citation, source_sha256. citation is true when the block names or links to',
        'the record: an active reference, not a removable passage.',
        'With --out-file the complete result is written there and stdout carries a summary: ok, out_file, record,',
        'skipped, the counts terms, excluded_terms, findings, and citations, and notices.',
        'Without --out-file stdout carries the complete result.',
        'Exit codes: 0 = scan reported; 2 = usage or IO error.',
      ],
      flags: {
        '--record-file': true,
        '--root': true,
        '--cwd': true,
        '--generic-limit': { pattern: /^\d+$/, expect: 'a non-negative count' },
        '--out-file': true,
      },
      required: ['--record-file', '--root'],
    },
    validate: {
      usage: [
        'node sai/tools/retire-docs-passages.js validate --findings-file <path> --verdicts-file <path> [--cwd <project-root>] [--out-file <path>]',
      ],
      examples: [
        'node sai/tools/retire-docs-passages.js validate --findings-file /tmp/opencode/sai/scan.json --verdicts-file /tmp/opencode/sai/report.json --cwd /path/to/project',
        'node sai/tools/retire-docs-passages.js validate --findings-file /tmp/opencode/sai/scan.json --verdicts-file /tmp/opencode/sai/report.json --out-file /tmp/opencode/sai/accepted.json',
      ],
      notes: [
        'The verdicts file holds exactly one verdict per finding of the scan file:',
        ...VERDICTS_EXAMPLE.map((line) => `  ${line}`),
        'literal and applies are booleans (the quote is literal at its scanned occurrence; the passage applies the',
        'decision); reason is one line. revised_block is optional, only when both are true, and expands the quote:',
        'it stays in the finding\'s file, its quote is the literal bytes at start_byte..end_byte (zero-based UTF-8,',
        'end exclusive, trailing separator excluded), the range contains the scanned occurrence, starts and ends at',
        'instruction block boundaries, and holds no heading. Each source must still match its scanned',
        'source_sha256, and a citation finding is refused.',
        'Result: ok, findings (the accepted blocks, one per occurrence: identifier, path, start_line, start_byte,',
        'end_byte, quote, reason, terms, citation, expected_sha256), rejected ({identifier, literal, applies,',
        'reason} of a verdict that fails either check), and errors.',
        'With --out-file and no errors (ok: true), the result is written there and stdout carries a summary:',
        'ok, out_file, accepted, rejected, errors. Otherwise stdout carries the complete result.',
        'Exit codes: 0 = every verdict accepted; 1 = the verdict set or a quote is refused; 2 = usage or IO error.',
      ],
      flags: {
        '--findings-file': true,
        '--verdicts-file': true,
        '--cwd': true,
        '--out-file': true,
      },
      required: ['--findings-file', '--verdicts-file'],
    },
    remove: {
      usage: [
        'node sai/tools/retire-docs-passages.js remove --findings-file <path> --identifier <F#> [--cwd <project-root>]',
      ],
      examples: [
        'node sai/tools/retire-docs-passages.js remove --findings-file /tmp/opencode/sai/accepted.json --identifier F2',
        'node sai/tools/retire-docs-passages.js remove --findings-file /tmp/opencode/sai/accepted.json --identifier F1 --cwd /path/to/project',
      ],
      notes: [
        'The findings file must be the validate output; it carries the exact quote and the expected file hash.',
        'Success: ok, identifier, path, start_byte, end_byte, removed_bytes, sha256 (the file hash after removal).',
        'A refusal prints ok: false and reason hash-mismatch (the file changed since validate), invalid-range,',
        'quote-mismatch, or range-mismatch, and writes nothing.',
        'Exit codes: 0 = one block removed; 1 = refused without writing; 2 = usage or IO error.',
      ],
      flags: {
        '--findings-file': true,
        '--identifier': { pattern: /^F\d+$/, expect: 'a finding identifier such as F1' },
        '--cwd': true,
      },
      required: ['--findings-file', '--identifier'],
    },
    shift: {
      usage: [
        'node sai/tools/retire-docs-passages.js shift --findings-file <path> --file <path> --removed-start <byte> --removed-end <byte> --expected-sha256 <hex> [--decided <F#> ...] [--cwd <project-root>] [--out-file <path>]',
      ],
      examples: [
        'node sai/tools/retire-docs-passages.js shift --findings-file /tmp/opencode/sai/accepted.json --file sai/policies/example.md --removed-start 120 --removed-end 180 --expected-sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef --out-file /tmp/opencode/sai/accepted-next.json',
      ],
      notes: [
        'Pass the actual path, byte offsets and SHA-256 printed by a successful remove.',
        'Repeat --decided for each passage that already has a disposition and needs no further removal.',
        'Success: ok, path, sha256, and the count of pending findings; --out-file receives the updated findings file.',
        'A refusal prints ok: false and reason hash-mismatch (the file is not the one remove left) or',
        'range-intersects (identifiers names the pending findings that overlap the removed bytes), and writes nothing.',
        'Exit codes: 0 = ranges shifted; 1 = unexpected file contents or an intersecting range; 2 = usage or IO error.',
      ],
      flags: {
        '--findings-file': true,
        '--file': true,
        '--removed-start': { pattern: /^\d+$/, expect: 'a byte offset' },
        '--removed-end': { pattern: /^\d+$/, expect: 'a byte offset' },
        '--expected-sha256': { pattern: /^[a-f0-9]{64}$/, expect: 'a SHA-256 digest' },
        '--decided': { pattern: /^F\d+$/, expect: 'a finding identifier such as F1' },
        '--cwd': true,
        '--out-file': true,
      },
      required: ['--findings-file', '--file', '--removed-start', '--removed-end', '--expected-sha256'],
    },
  },
};

class ToolError extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

function emit(value, error = false) {
  (error ? process.stderr : process.stdout).write(`${JSON.stringify(value)}\n`);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termRegExp(term) {
  if (/^[A-Za-z0-9]+$/.test(term)) return new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i');
  const left = /^[A-Za-z0-9_]/.test(term) ? '(?<![\\w-])' : '';
  const right = /[A-Za-z0-9_]$/.test(term) ? '(?![\\w-])' : '';
  const source = `${left}${escapeRegExp(term)}${right}`;
  return new RegExp(source, 'i');
}

function matches(text, term) {
  return termRegExp(term).test(text);
}

/** Absolute path of `relativePath` under `cwd`; refuses an escape from the project root. */
function inside(cwd, relativePath) {
  const root = path.resolve(cwd);
  const absolute = path.resolve(root, relativePath);
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
    throw new ToolError(`path escapes the project root: ${relativePath}`);
  }
  return absolute;
}

function relativeTo(cwd, absolute) {
  return path.relative(path.resolve(cwd), absolute).split(path.sep).join('/');
}

function requireUnaliasedPath(cwd, absolute) {
  const expected = path.resolve(fs.realpathSync(cwd), path.relative(path.resolve(cwd), absolute));
  if (fs.realpathSync(absolute) !== expected) {
    throw new ToolError(`instruction path resolves through a symbolic link: ${relativeTo(cwd, absolute)}`);
  }
}

function readFile(file, label) {
  try {
    return fs.readFileSync(file);
  } catch (err) {
    throw new ToolError(`cannot read ${label}: ${file} (${err.code || err.message})`);
  }
}

function readJson(file, label) {
  const text = readFile(file, label).toString('utf8');
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new ToolError(`${label} is not valid JSON: ${file} (${err.message})`);
  }
}

function writeJson(file, value) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  try {
    fs.writeFileSync(file, text);
  } catch (err) {
    throw new ToolError(`cannot write ${file} (${err.code || err.message})`);
  }
  return text;
}

function positiveInteger(raw, flag) {
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value < 0) throw new ToolError(`${flag} must be a non-negative integer`);
  return value;
}

/* --------------------------------------------------------------------------------------------
 * Record terms
 * ------------------------------------------------------------------------------------------ */

function recordFacts(file, text) {
  const base = path.basename(file, '.md');
  const nameMatch = base.match(/^(\d{4})([a-z]*)-(.+)$/);
  const firstHeading = text.split(/\r?\n/).find((line) => /^#\s+\S/.test(line)) || '';
  const title = firstHeading.replace(/^#\s+/, '').trim() || base;
  const headingMatch = title.match(/^(ADR|DDR)\s+(\d{4})([a-z]*)\s*:\s*(.*)$/i);
  const directory = path.basename(path.dirname(file)).toLowerCase();
  let family = FAMILIES.includes(directory) ? directory : null;
  if (!family && headingMatch) family = headingMatch[1].toLowerCase();
  let number = null;
  if (nameMatch) number = `${nameMatch[1]}${nameMatch[2]}`;
  else if (headingMatch) number = `${headingMatch[2]}${headingMatch[3]}`;
  const slug = nameMatch ? nameMatch[3] : base;
  const recordTitle = headingMatch ? headingMatch[4].trim() : title;
  return { path: file, base, family, number, slug, title: recordTitle, rawTitle: title };
}

function termCollector() {
  const terms = new Map();
  const add = (raw, kind) => {
    const text = String(raw || '').trim();
    if (!text || /[{}]/.test(text)) return;
    const key = text.toLowerCase();
    if (key.length < 3) return;
    const priority = KIND_PRIORITY[kind];
    const existing = terms.get(key);
    if (!existing || priority < existing.priority) terms.set(key, { text, kind, priority });
  };
  return { add, values: () => [...terms.values()].sort((a, b) => a.priority - b.priority || a.text.localeCompare(b.text)) };
}

function addWords(add, text, kind) {
  for (const word of String(text).match(/[A-Za-z][A-Za-z0-9._/-]{2,}/g) || []) {
    const cleaned = word.replace(/[.,:;]+$/, '');
    if (cleaned.length < 3 || STOPWORDS.has(cleaned.toLowerCase())) continue;
    add(cleaned, kind);
  }
}

function addBacktickedTerms(add, text) {
  for (const match of text.matchAll(/`([^`\n]+)`/g)) {
    const span = match[1];
    for (const command of span.matchAll(/\/sai-[a-z0-9-]+/g)) add(command[0], 'command');
    for (const rawToken of span.split(/[\s,]+/)) {
      const token = rawToken
        .replace(/^[@'"([]+/, '')
        .replace(/['")\].,;:]+$/, '')
        .replace(/:\d+(?:-\d+)?$/, '');
      if (!token) continue;
      if (/\/sai-[a-z0-9-]+$/.test(token)) {
        add(token, 'command');
        continue;
      }
      if (token.includes('/') && !token.startsWith('--') && !token.includes('://')) {
        add(token, 'path');
        const capability = token.match(/openspec\/specs\/([^/]+)\//);
        if (capability) add(capability[1], 'capability');
        continue;
      }
      if (/\.[a-z0-9]{2,5}$/i.test(token) && !token.startsWith('--')) add(token, 'path');
      else if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(token)) add(token, 'capability');
    }
    const bareCommand = span.match(/^\/sai-[a-z0-9-]+$/);
    if (bareCommand) add(span, 'command');
    const barePath = span.match(/^[A-Za-z0-9_.@-]+(?:\/[A-Za-z0-9_.@-]+)+(?:\.[A-Za-z0-9]+)?$/);
    if (barePath) add(span.replace(/^@/, ''), 'path');
  }
  for (const command of text.matchAll(/(?:^|[\s(])(\/sai-[a-z0-9-]+)/g)) add(command[1], 'command');
  for (const link of text.matchAll(/\]\(<?([.\w@-]+(?:\/[.\w@-]+)+)/g)) {
    const target = link[1];
    add(target, 'path');
    add(target.replace(/^(?:(?:\.\.?\/)+|@)/, ''), 'path');
    const capability = target.match(/(?:^|\/)openspec\/specs\/([^/]+)\//);
    if (capability) add(capability[1], 'capability');
  }
}

function addRelationshipTerms(add, text, family) {
  for (const comment of text.matchAll(/<!--\s*(?:adr|ddr)-index:\s*([^>]*?)-->/gi)) {
    for (const part of comment[1].split(';')) {
      const phrase = part.trim();
      if (!phrase) continue;
      add(phrase, 'relationship');
      const relation = phrase.match(/^(pair[\s-]with|refs|amends|reframes|reverses|supersedes)\s+(.+)$/i);
      if (!relation) continue;
      add(relation[1].replace(/\s+/g, '-').toLowerCase(), 'relationship');
      const target = relation[2].trim();
      const cross = target.match(/^(adr|ddr):(\d{4}[a-z]*)$/i);
      if (cross) {
        add(`${cross[1].toLowerCase()}:${cross[2]}`, 'identifier');
      } else if (/^\d{4}[a-z]*$/.test(target) && family) {
        add(`${family}:${target}`, 'identifier');
      }
    }
  }
}

function decisionVocabulary(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+Decision\s*$/.test(line));
  if (start === -1) return '';
  const end = lines.findIndex((line, index) => index > start && /^##\s/.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end).join('\n');
}

function collectTerms(facts, text) {
  const { add, values } = termCollector();
  addWords(add, facts.title, 'title');
  for (const word of facts.slug.split(/[-_]/)) {
    if (word.length >= 3 && !STOPWORDS.has(word.toLowerCase())) add(word, 'slug');
  }
  if (facts.family && facts.number) {
    const upper = facts.family.toUpperCase();
    add(`${upper} ${facts.number}`, 'identifier');
    add(`${facts.family}:${facts.number}`, 'identifier');
    add(`${facts.family}/${facts.number}`, 'identifier');
    add(`${facts.family}-${facts.number}`, 'identifier');
  }
  add(facts.base, 'identifier');
  addRelationshipTerms(add, text, facts.family);
  addBacktickedTerms(add, text);
  addWords(add, decisionVocabulary(text), 'vocabulary');
  return values();
}

/* --------------------------------------------------------------------------------------------
 * Instruction files and blocks
 * ------------------------------------------------------------------------------------------ */

function markdownFiles(root) {
  const files = [];
  const walk = (directory) => {
    let entries;
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch (err) {
      throw new ToolError(`cannot read instruction root: ${directory} (${err.code || err.message})`);
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        walk(absolute);
      } else if (entry.isFile() && MARKDOWN.test(entry.name) && entry.name.toLowerCase() !== 'agents.md') {
        files.push(absolute);
      }
    }
  };
  walk(root);
  return files;
}

function lineIndex(text) {
  const lines = [];
  let start = 0;
  while (start < text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    const contentEnd = end > start && text[end - 1] === '\r' ? end - 1 : end;
    lines.push({ text: text.slice(start, contentEnd), start, contentEnd, end: newline === -1 ? text.length : newline + 1 });
    if (newline === -1) break;
    start = newline + 1;
  }
  return lines;
}

function frontmatterEnd(lines) {
  if (lines.length === 0 || lines[0].text.trim() !== '---') return 0;
  const close = lines.findIndex((line, index) => index > 0 && line.text.trim() === '---');
  return close === -1 ? 0 : close + 1;
}

function blockOf(text, lines, indexes, kind) {
  const first = lines[indexes[0]];
  const last = lines[indexes[indexes.length - 1]];
  return {
    kind,
    start: first.start,
    end: last.end,
    contentEnd: last.contentEnd,
    line: indexes[0] + 1,
    quote: text.slice(first.start, last.contentEnd),
  };
}

/** One sentence-sized block per sentence of a prose paragraph, so a rule is shown without its neighbours. */
function sentenceBlocks(text, block) {
  const quote = block.quote;
  const segments = [];
  const push = (from, to) => {
    let start = from;
    let end = to;
    while (start < end && /\s/.test(quote[start])) start += 1;
    while (end > start && /\s/.test(quote[end - 1])) end -= 1;
    if (end <= start) return;
    const absoluteStart = block.start + start;
    const contentEnd = block.start + end;
    let separator = contentEnd;
    while (separator < block.end && (text[separator] === ' ' || text[separator] === '\t')) separator += 1;
    const lineStart = text.lastIndexOf('\n', absoluteStart - 1) + 1;
    if (/^[ \t]*$/.test(text.slice(lineStart, absoluteStart))) {
      if (text[separator] === '\r' && text[separator + 1] === '\n') separator += 2;
      else if (text[separator] === '\n') separator += 1;
    }
    const line = block.line + (text.slice(block.start, absoluteStart).match(/\n/g) || []).length;
    segments.push({ kind: 'paragraph', start: absoluteStart, end: separator, contentEnd, line, quote: text.slice(absoluteStart, contentEnd) });
  };
  let cursor = 0;
  let inCode = false;
  for (let index = 0; index < quote.length; index += 1) {
    if (quote[index] === '`') {
      inCode = !inCode;
      continue;
    }
    if (!inCode && /[.!?]/.test(quote[index]) && (index + 1 === quote.length || /\s/.test(quote[index + 1]))) {
      push(cursor, index + 1);
      cursor = index + 1;
    }
  }
  if (cursor < quote.length) push(cursor, quote.length);
  return segments;
}

function blocksOf(text) {
  const lines = lineIndex(text);
  const blocks = [];
  let index = frontmatterEnd(lines);
  while (index < lines.length) {
    const line = lines[index];
    if (line.text.trim() === '') {
      index += 1;
      continue;
    }
    const fence = line.text.match(FENCE);
    if (fence) {
      const marker = fence[1];
      const collected = [index];
      let cursor = index + 1;
      while (cursor < lines.length) {
        collected.push(cursor);
        const closing = lines[cursor].text.match(FENCE);
        const closes = closing && closing[1][0] === marker[0] && closing[1].length >= marker.length && !closing[2].trim();
        cursor += 1;
        if (closes) break;
      }
      blocks.push(blockOf(text, lines, collected, 'fence'));
      index = cursor;
      continue;
    }
    if (HEADING.test(line.text)) {
      blocks.push(blockOf(text, lines, [index], 'heading'));
      index += 1;
      continue;
    }
    const marker = line.text.match(LIST_MARKER);
    if (marker) {
      const baseIndent = marker[1].length;
      const collected = [index];
      let cursor = index + 1;
      while (cursor < lines.length) {
        const candidate = lines[cursor].text;
        if (candidate.trim() === '' || HEADING.test(candidate) || FENCE.test(candidate)) break;
        const nested = candidate.match(LIST_MARKER);
        if (nested && nested[1].length <= baseIndent) break;
        collected.push(cursor);
        cursor += 1;
      }
      blocks.push(blockOf(text, lines, collected, 'list-item'));
      index = cursor;
      continue;
    }
    const collected = [index];
    let cursor = index + 1;
    while (cursor < lines.length) {
      const candidate = lines[cursor].text;
      if (candidate.trim() === '' || HEADING.test(candidate) || FENCE.test(candidate) || LIST_MARKER.test(candidate)) break;
      collected.push(cursor);
      cursor += 1;
    }
    const underline = collected.findIndex((line, position) => position > 0 && SETEXT.test(lines[line].text));
    if (underline !== -1) {
      const heading = collected.slice(0, underline + 1);
      blocks.push(blockOf(text, lines, heading, 'heading'));
      index = heading.at(-1) + 1;
      continue;
    }
    const paragraph = blockOf(text, lines, collected, 'paragraph');
    const sentences = sentenceBlocks(text, paragraph);
    if (sentences.length === 0) blocks.push(paragraph);
    else blocks.push(...sentences);
    index = cursor;
  }
  return blocks;
}

function citationRegExp(facts) {
  const patterns = [escapeRegExp(facts.base)];
  if (facts.title && facts.title !== facts.base) patterns.push(`(?<![\\w-])${escapeRegExp(facts.title)}(?![\\w-])`);
  if (facts.family && facts.number) {
    const family = escapeRegExp(facts.family);
    const number = escapeRegExp(facts.number);
    patterns.push(`\\b${family}\\s*[-_/]?\\s*${number}\\b`);
    patterns.push(`\\b${family}\\s*:\\s*${number}\\b`);
  }
  return new RegExp(patterns.join('|'), 'i');
}

function scan({ cwd, recordFile, roots, genericLimit }) {
  const recordAbsolute = inside(cwd, recordFile);
  const recordText = readFile(recordAbsolute, 'record file').toString('utf8');
  const facts = recordFacts(recordAbsolute, recordText);
  const terms = collectTerms(facts, recordText);

  const fileSet = new Set();
  const notices = [];
  for (const root of roots) {
    const absolute = inside(cwd, root);
    let stat;
    try {
      stat = fs.lstatSync(absolute);
    } catch (err) {
      if (err.code !== 'ENOENT') throw new ToolError(`cannot inspect instruction root: ${root} (${err.code || err.message})`);
      notices.push(`Instruction root is absent: ${root}.`);
      continue;
    }
    if (!stat.isDirectory()) throw new ToolError(`instruction root is not a directory: ${root}`);
    requireUnaliasedPath(cwd, absolute);
    for (const file of markdownFiles(absolute)) fileSet.add(file);
  }
  const files = [...fileSet];

  const contents = new Map();
  for (const file of files) {
    requireUnaliasedPath(cwd, file);
    const bytes = readFile(file, 'instruction file');
    contents.set(file, { text: bytes.toString('utf8'), digest: sha256(bytes) });
  }

  const counted = [];
  const excluded = [];
  for (const term of terms) {
    const pattern = termRegExp(term.text);
    let fileCount = 0;
    for (const { text } of contents.values()) if (pattern.test(text)) fileCount += 1;
    const entry = { text: term.text, kind: term.kind, files: fileCount };
    if (fileCount === 0) excluded.push({ ...entry, reason: 'unmatched' });
    else if (fileCount > genericLimit) excluded.push({ ...entry, reason: 'generic' });
    else counted.push(entry);
  }

  const generic = excluded.filter((term) => term.reason === 'generic');
  const unmatched = excluded.filter((term) => term.reason === 'unmatched');
  for (const term of generic) {
    notices.push(`Excluded generic term "${term.text}" (${term.kind}), present in ${term.files} instruction files.`);
  }
  if (unmatched.length > 0) {
    notices.push(`No instruction file contains these terms: ${unmatched.map((term) => `"${term.text}"`).join(', ')}.`);
  }
  const findings = [];
  if (counted.length === 0) {
    notices.push(`No searchable term remains for ${facts.path}; the passage search is skipped.`);
  }
  const patterns = counted.map((term) => ({ text: term.text, pattern: termRegExp(term.text) }));
  const citation = citationRegExp(facts);
  for (const [file, { text: content, digest }] of contents) {
    for (const block of blocksOf(content)) {
      const citesRecord = citation.test(block.quote);
      const removable = block.kind !== 'heading' && block.kind !== 'fence';
      const hit = removable ? patterns.filter((term) => term.pattern.test(block.quote)).map((term) => term.text) : [];
      if (!citesRecord && hit.length === 0) continue;
      findings.push({
        path: relativeTo(cwd, file),
        start_line: block.line,
        start_byte: Buffer.byteLength(content.slice(0, block.start), 'utf8'),
        end_byte: Buffer.byteLength(content.slice(0, block.end), 'utf8'),
        quote: block.quote,
        terms: hit,
        citation: citesRecord,
        source_sha256: digest,
      });
    }
  }
  findings.sort((a, b) => a.path.localeCompare(b.path) || a.start_byte - b.start_byte);

  return {
    ok: true,
    record: {
      path: relativeTo(cwd, recordAbsolute),
      family: facts.family,
      number: facts.number,
      title: facts.title,
      slug: facts.slug,
    },
    roots,
    terms: counted,
    excluded_terms: excluded,
    notices,
    skipped: counted.length === 0,
    findings: findings.map((finding, index) => ({ identifier: `F${index + 1}`, ...finding })),
  };
}

/* --------------------------------------------------------------------------------------------
 * Reviewer verdicts, removal, and range shifting
 * ------------------------------------------------------------------------------------------ */

function findingFile(cwd, finding) {
  if (!finding || typeof finding.path !== 'string' || !finding.path) throw new ToolError('a finding has no path');
  const absolute = inside(cwd, finding.path);
  requireUnaliasedPath(cwd, absolute);
  return { absolute, bytes: readFile(absolute, 'source file') };
}

function revisedEnd(bytes, start, contentEnd) {
  const text = bytes.toString('utf8');
  const first = bytes.subarray(0, start).toString('utf8').length;
  const last = first + bytes.subarray(start, contentEnd).toString('utf8').length;
  const blocks = blocksOf(text).filter((block) => block.start < last && first < block.end);
  if (blocks.some((block) => block.kind === 'heading')) throw new ToolError('the revised block includes a heading');
  if (blocks[0]?.start !== first || blocks.at(-1)?.contentEnd !== last) {
    throw new ToolError('the revised block must start and end at complete instruction block boundaries');
  }
  return Buffer.byteLength(text.slice(0, blocks.at(-1).end), 'utf8');
}

function lineAt(buffer, index) {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) if (buffer[cursor] === 0x0a) line += 1;
  return line;
}

function validate({ cwd, findingsFile, verdictsFile }) {
  const findingsDoc = readJson(findingsFile, 'findings file');
  const verdictsDoc = readJson(verdictsFile, 'verdicts file');
  const errors = [];
  const findings = Array.isArray(findingsDoc.findings) ? findingsDoc.findings : null;
  const verdicts = Array.isArray(verdictsDoc.verdicts) ? verdictsDoc.verdicts : null;
  if (!findings) errors.push('the findings file has no findings array');
  if (!verdicts) errors.push('the verdicts file has no verdicts array');
  if (errors.length > 0) return { ok: false, findings: [], rejected: [], errors };

  const byIdentifier = new Map();
  for (const finding of findings) {
    if (!finding || typeof finding.identifier !== 'string') {
      errors.push('a finding has no identifier');
      continue;
    }
    if (byIdentifier.has(finding.identifier)) errors.push(`duplicate finding identifier: ${finding.identifier}`);
    byIdentifier.set(finding.identifier, finding);
  }

  const seen = new Set();
  for (const verdict of verdicts) {
    if (!verdict || typeof verdict.identifier !== 'string') {
      errors.push('a verdict has no identifier');
      continue;
    }
    const identifier = verdict.identifier;
    if (!byIdentifier.has(identifier)) errors.push(`unknown finding: ${identifier}`);
    if (seen.has(identifier)) {
      errors.push(`duplicate verdict: ${identifier}`);
      continue;
    }
    seen.add(identifier);
    if (typeof verdict.literal !== 'boolean') errors.push(`verdict ${identifier} has no boolean literal field`);
    if (typeof verdict.applies !== 'boolean') errors.push(`verdict ${identifier} has no boolean applies field`);
    if (typeof verdict.reason !== 'string' || !verdict.reason.trim() || /[\r\n]/.test(verdict.reason)) {
      errors.push(`verdict ${identifier} needs a one-line reason`);
    }
    if (verdict.revised_block !== undefined) {
      const block = verdict.revised_block;
      if (!(verdict.literal && verdict.applies) || !block || typeof block.path !== 'string'
        || !Number.isSafeInteger(block.start_byte) || !Number.isSafeInteger(block.end_byte)
        || typeof block.quote !== 'string' || block.quote.trim() === '') {
        errors.push(`verdict ${identifier} has a malformed revised_block`);
      }
    }
  }
  for (const identifier of byIdentifier.keys()) if (!seen.has(identifier)) errors.push(`missing verdict: ${identifier}`);
  if (errors.length > 0) return { ok: false, findings: [], rejected: [], errors };

  const accepted = [];
  const rejected = [];
  const occurrences = new Map();
  const sources = new Map();
  for (const verdict of verdicts) {
    const finding = byIdentifier.get(verdict.identifier);
    try {
      if (finding.citation) throw new ToolError('the finding is an active reference, not a removable passage');
      if (!sources.has(finding.path)) {
        const source = findingFile(cwd, finding);
        sources.set(finding.path, { ...source, digest: sha256(source.bytes) });
      }
      const { absolute, bytes, digest } = sources.get(finding.path);
      if (digest !== finding.source_sha256) throw new ToolError('the source bytes no longer match the scan; rerun the search');
      let { start_byte: start, end_byte: end, quote } = finding;
      const scanQuote = Buffer.from(quote, 'utf8');
      const scanContentEnd = start + scanQuote.length;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0
        || end > bytes.length || scanContentEnd > end || start >= end
        || !bytes.subarray(start, scanContentEnd).equals(scanQuote)
        || !/^[ \t]*(\r?\n)?$/.test(bytes.subarray(scanContentEnd, end).toString('utf8'))) {
        throw new ToolError('the finding has no valid literal byte range; rerun the search');
      }
      if (!(verdict.literal && verdict.applies)) {
        rejected.push({ identifier: verdict.identifier, literal: verdict.literal, applies: verdict.applies, reason: verdict.reason });
        continue;
      }
      if (verdict.revised_block) {
        const block = verdict.revised_block;
        if (block.path !== finding.path) throw new ToolError('the revised block must stay in the finding’s file');
        quote = block.quote;
        const quoteBytes = Buffer.from(quote, 'utf8');
        if (block.start_byte < 0 || block.end_byte !== block.start_byte + quoteBytes.length
          || !bytes.subarray(block.start_byte, block.end_byte).equals(quoteBytes)) {
          throw new ToolError('the revised block is not literal bytes at the supplied range');
        }
        if (block.start_byte > start || block.end_byte < scanContentEnd) {
          throw new ToolError('the revised block does not contain the matched passage at its scanned range');
        }
        start = block.start_byte;
        end = revisedEnd(bytes, start, block.end_byte);
      }
      const key = JSON.stringify([absolute, start, end]);
      if (occurrences.has(key)) {
        const previous = occurrences.get(key);
        previous.terms = [...new Set([...previous.terms, ...finding.terms])];
        continue;
      }
      const entry = {
        identifier: finding.identifier,
        path: relativeTo(cwd, absolute),
        start_line: lineAt(bytes, start),
        start_byte: start,
        end_byte: end,
        quote,
        reason: verdict.reason,
        terms: Array.isArray(finding.terms) ? finding.terms : [],
        citation: false,
        expected_sha256: digest,
      };
      occurrences.set(key, entry);
      accepted.push(entry);
    } catch (err) {
      errors.push(`${verdict.identifier}: ${err.message}`);
    }
  }
  if (errors.length > 0) return { ok: false, findings: [], rejected, errors };
  accepted.sort((a, b) => a.path.localeCompare(b.path) || a.start_byte - b.start_byte);
  return { ok: true, findings: accepted, rejected, errors: [] };
}

function remove({ cwd, findingsFile, identifier }) {
  const findingsDoc = readJson(findingsFile, 'findings file');
  const findings = Array.isArray(findingsDoc.findings) ? findingsDoc.findings : [];
  const finding = findings.find((entry) => entry && entry.identifier === identifier);
  if (!finding) throw new ToolError(`no finding ${identifier} in the findings file`);
  if (typeof finding.expected_sha256 !== 'string' || !finding.expected_sha256) {
    throw new ToolError(`finding ${identifier} carries no expected_sha256; validate the verdicts first`);
  }
  const { absolute, bytes } = findingFile(cwd, finding);
  const actual = sha256(bytes);
  if (actual !== finding.expected_sha256) {
    return {
      ok: false,
      reason: 'hash-mismatch',
      identifier,
      path: finding.path,
      expected_sha256: finding.expected_sha256,
      actual_sha256: actual,
    };
  }
  const start = Number(finding.start_byte);
  const end = Number(finding.end_byte);
  const quoteBytes = Buffer.from(finding.quote, 'utf8');
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > bytes.length
    || start >= end || quoteBytes.length === 0 || quoteBytes.length > end - start) {
    return { ok: false, reason: 'invalid-range', identifier, path: finding.path };
  }
  if (!bytes.slice(start, start + quoteBytes.length).equals(quoteBytes)) {
    return { ok: false, reason: 'quote-mismatch', identifier, path: finding.path, start_byte: start, end_byte: end };
  }
  const tail = bytes.slice(start + quoteBytes.length, end);
  if (!/^[ \t]*(\r?\n)?$/.test(tail.toString('utf8'))) {
    return { ok: false, reason: 'range-mismatch', identifier, path: finding.path, start_byte: start, end_byte: end };
  }
  const next = Buffer.concat([bytes.slice(0, start), bytes.slice(end)]);
  fs.writeFileSync(absolute, next);
  return {
    ok: true,
    identifier,
    path: finding.path,
    start_byte: start,
    end_byte: end,
    removed_bytes: end - start,
    sha256: sha256(next),
  };
}

function shift({ cwd, findingsFile, file, removedStart, removedEnd, expectedSha256, decided = [] }) {
  const findingsDoc = readJson(findingsFile, 'findings file');
  const findings = Array.isArray(findingsDoc.findings) ? findingsDoc.findings : [];
  const { absolute, bytes } = findingFile(cwd, { path: file });
  const digest = sha256(bytes);
  if (digest !== expectedSha256) return { ok: false, reason: 'hash-mismatch', path: file };
  const removedLength = removedEnd - removedStart;
  const resolved = new Set(decided);
  const intersecting = [];
  const updated = findings.flatMap((finding) => {
    if (resolved.has(finding?.identifier)) return [];
    if (!finding || finding.path !== file) return [finding];
    const start = Number(finding.start_byte);
    const end = Number(finding.end_byte);
    if (start === removedStart && end === removedEnd) return [];
    const next = { ...finding, expected_sha256: digest };
    if (end <= removedStart) return [next];
    if (start >= removedEnd) {
      next.start_byte = start - removedLength;
      next.end_byte = end - removedLength;
      next.start_line = lineAt(bytes, next.start_byte);
      return [next];
    }
    intersecting.push(finding.identifier);
    return [finding];
  });
  if (intersecting.length > 0) {
    return { ok: false, reason: 'range-intersects', path: file, identifiers: intersecting };
  }
  return {
    ok: true,
    path: relativeTo(cwd, absolute),
    sha256: digest,
    findings: updated,
  };
}

/* --------------------------------------------------------------------------------------------
 * CLI
 * ------------------------------------------------------------------------------------------ */

function collect(argv) {
  const options = { root: [], decided: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--') throw new ToolError('unexpected positional argument after --');
    if (!token.startsWith('--')) throw new ToolError(`unexpected positional argument: ${token}`);
    const equals = token.indexOf('=');
    const key = (equals > 0 ? token.slice(0, equals) : token).replace(/^--/, '');
    let value;
    if (equals > 0) value = token.slice(equals + 1);
    else {
      value = argv[index + 1];
      index += 1;
      if (value === undefined) throw new ToolError(`value required for --${key}`);
    }
    if (key === 'root' || key === 'decided') options[key].push(value);
    else options[key] = value;
  }
  return options;
}

function subcommandIndex(decl, argv) {
  const valueFlags = new Set();
  for (const entry of Object.values(decl.subcommands)) {
    for (const [flag, raw] of Object.entries(entry.flags || {})) {
      if (raw !== false) valueFlags.add(flag);
    }
  }
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.startsWith('-') && token !== '--') {
      const key = token.includes('=') ? token.slice(0, token.indexOf('=')) : token;
      if (!token.includes('=') && valueFlags.has(key)) index += 1;
      continue;
    }
    return index;
  }
  return -1;
}

function main(argv) {
  const guard = usageKit.handle(USAGE, argv);
  if (guard !== null) return guard;
  const index = subcommandIndex(USAGE, argv);
  const subcommand = argv[index];
  const options = collect([...argv.slice(0, index), ...argv.slice(index + 1)]);
  const cwd = path.resolve(options.cwd || process.cwd());

  if (subcommand === 'scan') {
    if (options.root.length === 0) throw new ToolError('missing required flag: --root');
    const genericLimit = options['generic-limit'] === undefined ? DEFAULT_GENERIC_LIMIT : positiveInteger(options['generic-limit'], '--generic-limit');
    const result = scan({
      cwd,
      recordFile: options['record-file'],
      roots: options.root,
      genericLimit,
    });
    if (options['out-file']) {
      writeJson(options['out-file'], result);
      emit({
        ok: true,
        out_file: path.resolve(options['out-file']),
        record: result.record,
        skipped: result.skipped,
        terms: result.terms.length,
        excluded_terms: result.excluded_terms.length,
        findings: result.findings.length,
        citations: result.findings.filter((finding) => finding.citation).length,
        notices: result.notices,
      });
    } else {
      emit(result);
    }
    return 0;
  }

  if (subcommand === 'validate') {
    const result = validate({
      cwd,
      findingsFile: options['findings-file'],
      verdictsFile: options['verdicts-file'],
    });
    if (options['out-file'] && result.ok) {
      writeJson(options['out-file'], result);
      emit({ ok: true, out_file: path.resolve(options['out-file']), accepted: result.findings.length, rejected: result.rejected.length, errors: [] });
    } else {
      emit(result);
    }
    return result.ok ? 0 : 1;
  }

  if (subcommand === 'remove') {
    const result = remove({
      cwd,
      findingsFile: options['findings-file'],
      identifier: options.identifier,
    });
    emit(result);
    return result.ok ? 0 : 1;
  }

  if (subcommand === 'shift') {
    const removedStart = positiveInteger(options['removed-start'], '--removed-start');
    const removedEnd = positiveInteger(options['removed-end'], '--removed-end');
    if (removedEnd <= removedStart) throw new ToolError('--removed-end must be greater than --removed-start');
    const result = shift({
      cwd,
      findingsFile: options['findings-file'],
      file: options.file,
      removedStart,
      removedEnd,
      expectedSha256: options['expected-sha256'],
      decided: options.decided,
    });
    if (options['out-file'] && result.ok) writeJson(options['out-file'], { ...readJson(options['findings-file'], 'findings file'), findings: result.findings });
    emit(result.ok ? { ok: true, path: result.path, sha256: result.sha256, findings: result.findings.length } : result);
    return result.ok ? 0 : 1;
  }

  throw new ToolError(`unknown sub-command: ${subcommand}`);
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    if (err instanceof ToolError) {
      process.stderr.write(`${err.message}\n`);
      process.exitCode = err.code;
    } else {
      process.stderr.write(`${err.stack || err.message}\n`);
      process.exitCode = 2;
    }
  }
}

module.exports = { USAGE, scan, validate, remove, shift, blocksOf, collectTerms, recordFacts };
