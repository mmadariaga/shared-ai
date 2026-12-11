'use strict';

// Guards docs/internal/flow-diagrams/: the maintainer flow diagrams stay consistent with the
// instruction files they map (AGENTS.md § How to change this repo › Prompt flow change).
// Conventions checked here are defined in docs/internal/flow-diagrams/README.md.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIAGRAMS = path.join(ROOT, 'docs', 'internal', 'flow-diagrams');
const INSTRUCTION_ROOTS = ['sai', 'skills', 'commands', 'agents'];

function walk(dir, filter) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full, filter);
    return filter(full) ? [full] : [];
  });
}

const pages = walk(DIAGRAMS, (file) => file.endsWith('.md'));
const rel = (file) => path.relative(DIAGRAMS, file).split(path.sep).join('/');

// Fenced blocks alternate with prose when the text is split on ```.
function mermaidBlocks(text) {
  return text
    .split('```')
    .filter((_, index) => index % 2 === 1)
    .filter((block) => block.startsWith('mermaid'))
    .map((block) => block.slice('mermaid'.length));
}

// GitHub heading anchors: lowercase, drop punctuation except hyphens and spaces, spaces to hyphens.
function slug(heading) {
  return heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-');
}

function normalize(title) {
  return title.replace(/[`*]/g, '').trim().toLowerCase().replace(/[\s.:]+$/, '');
}

// Titles of the instruction files: Markdown headings (§) and bold leads (¶).
function instructionTitles() {
  const headings = new Set();
  const boldLeads = new Set();
  const files = INSTRUCTION_ROOTS.flatMap((dir) => walk(path.join(ROOT, dir), (file) => file.endsWith('.md')));
  for (const file of files) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const heading = line.match(/^\s*#+\s+(.*)$/);
      if (heading) headings.add(normalize(heading[1]));
      const bold = line.match(/^\s*(?:\d+[a-z]?\.\s*|-\s*)?\*\*(.+?)\*\*/);
      if (bold) boldLeads.add(normalize(bold[1]));
    }
  }
  return { headings: [...headings], boldLeads: [...boldLeads] };
}

// A marker title ends at a label boundary; separators chain several titles in one label.
// A trailing parenthetical (" (shared)", " (stop 1)") is not part of the matched prefix.
const MARKER = /([§¶]) ((?:(?!<\/b>|<br|["\]\)]| \(| · | › | → | \/ | \+ ).)+)/g;

function titleMatches(candidate, titles) {
  const option = normalize(candidate);
  return option.length > 0
    && titles.some((title) => title.startsWith(option) || (title.length >= 4 && option.startsWith(title)));
}

test('every relative link and anchor in the flow diagrams resolves', () => {
  const broken = [];
  for (const page of pages) {
    const text = fs.readFileSync(page, 'utf8');
    for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(target)) continue;
      const [file, anchor] = target.split('#');
      const resolved = file ? path.resolve(path.dirname(page), file) : page;
      if (!fs.existsSync(resolved)) {
        broken.push(`${rel(page)}: ${target} (missing file)`);
        continue;
      }
      if (anchor) {
        const anchors = [...fs.readFileSync(resolved, 'utf8').matchAll(/^#+ (.*)$/gm)].map((m) => slug(m[1]));
        if (!anchors.includes(anchor)) broken.push(`${rel(page)}: ${target} (missing anchor)`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test('the flow-diagram README indexes every page', () => {
  const readme = fs.readFileSync(path.join(DIAGRAMS, 'README.md'), 'utf8');
  const missing = pages
    .map(rel)
    .filter((page) => page !== 'README.md')
    .filter((page) => !readme.includes(`](${page})`));
  assert.deepEqual(missing, []);
});

test('every § marker names a heading and every ¶ marker a bold lead of an instruction file', () => {
  const { headings, boldLeads } = instructionTitles();
  const wrong = [];
  for (const page of pages) {
    for (const block of mermaidBlocks(fs.readFileSync(page, 'utf8'))) {
      for (const [, marker, title] of block.matchAll(MARKER)) {
        const titles = marker === '§' ? headings : boldLeads;
        if (!titleMatches(title, titles)) wrong.push(`${rel(page)}: ${marker} ${title.trim()}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('every Mermaid diagram of the flow diagrams parses', async () => {
  const { JSDOM } = require('jsdom');
  const { window } = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.DOMParser = window.DOMParser;
  globalThis.Element = window.Element;
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({ startOnLoad: false });

  const failures = [];
  let count = 0;
  for (const page of pages) {
    for (const [index, code] of mermaidBlocks(fs.readFileSync(page, 'utf8')).entries()) {
      count += 1;
      try {
        await mermaid.parse(code);
      } catch (error) {
        failures.push(`${rel(page)} diagram ${index + 1}: ${String(error.message || error).split('\n')[0]}`);
      }
    }
  }
  assert.ok(count > 0, 'no Mermaid diagram found');
  assert.deepEqual(failures, []);
});
