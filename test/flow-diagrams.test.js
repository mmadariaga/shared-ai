'use strict';

// Guards docs/internal/flow-diagrams/: the maintainer flow diagrams stay consistent with the
// instruction files they map (AGENTS.md § How to change this repo › Prompt flow change).
// Conventions checked here are defined in docs/internal/flow-diagrams/README.md.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const helper = require('./helpers/flow-diagrams');

const { DIAGRAMS, PAGE_NAMES, PAGE_ROOTS, OWN_SECTION, flowchartBoxLabels } = helper;
const ROOT = path.join(__dirname, '..');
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

test('every page a 🔗 name points to exists', () => {
  const missing = PAGE_NAMES.map(([, page]) => page).filter((page) => !fs.existsSync(path.join(DIAGRAMS, page)));
  assert.deepEqual(missing, []);
});

test('a flowchart box opens with 🔗 exactly when it names another page', () => {
  const wrong = [];
  for (const page of pages.filter((file) => rel(file) !== 'README.md')) {
    for (const block of mermaidBlocks(fs.readFileSync(page, 'utf8'))) {
      for (const label of flowchartBoxLabels(block)) {
        const marked = label.startsWith('🔗 ');
        const text = marked ? label.slice(3) : label;
        const linksOut = helper.linkTargets(text, rel(page)).length > 0 || OWN_SECTION.test(text);
        if (marked !== linksOut) wrong.push(`${rel(page)}: ${marked ? 'unneeded' : 'missing'} 🔗 on "${text}"`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

// Sections of a page: the text between one Markdown heading (outside fences) and the next.
function sections(text) {
  const parts = text.split('```');
  const result = [];
  let current = { heading: '(top)', body: '' };
  parts.forEach((part, index) => {
    if (index % 2 === 1) {
      current.body += '```' + part + '```';
      return;
    }
    for (const line of part.split('\n')) {
      const heading = line.match(/^#+ (.*)$/);
      if (heading) {
        result.push(current);
        current = { heading: heading[1], body: '' };
      } else {
        current.body += line + '\n';
      }
    }
  });
  result.push(current);
  return result;
}

test('the section of every 🔗 box links the page or the section that box names', () => {
  const unlinked = [];
  for (const page of pages.filter((file) => rel(file) !== 'README.md')) {
    const text = fs.readFileSync(page, 'utf8');
    const headingAnchors = sections(text).map(({ heading }) => slug(heading));
    for (const { heading, body } of sections(text)) {
      const links = new Set([...body.matchAll(/\]\(([^)#\s]+)/g)]
        .map((m) => path.relative(DIAGRAMS, path.resolve(path.dirname(page), m[1])).split(path.sep).join('/')));
      const anchors = new Set([...body.matchAll(/\]\(#([^)\s]+)\)/g)].map((m) => m[1]));
      for (const block of mermaidBlocks(body)) {
        for (const label of flowchartBoxLabels(block).filter((l) => l.startsWith('🔗 '))) {
          for (const [name, target] of PAGE_NAMES) {
            if (target !== rel(page) && name.test(label) && !links.has(target)) {
              unlinked.push(`${rel(page)} § ${heading}: ${target}`);
            }
          }
          const own = label.match(OWN_SECTION);
          if (own) {
            const wanted = headingAnchors.find((anchor) => anchor.startsWith(`${own[1].replace('.', '')}-`));
            if (!wanted || !anchors.has(wanted)) unlinked.push(`${rel(page)} § ${heading}: #section ${own[1]}`);
          }
        }
      }
    }
  }
  assert.deepEqual([...new Set(unlinked)], []);
});

test('every page except the README and architecture/ has a Load tree root, and every root has a page', () => {
  const withPages = pages.map(rel)
    .filter((page) => page !== 'README.md' && !page.startsWith(`${helper.ARCHITECTURE_DIR}/`)).sort();
  assert.deepEqual(Object.keys(PAGE_ROOTS).sort(), withPages);
});

test('every page is current: Load tree, file sizes, and link marks match the instruction files', (t) => {
  t.after(() => helper.disposeMirror());
  const stale = [];
  const problems = [];
  for (const page of helper.renderedPages()) {
    const result = helper.render(page);
    problems.push(...result.problems);
    if (result.text !== fs.readFileSync(path.join(DIAGRAMS, page), 'utf8')) stale.push(page);
  }
  const hint = 'regenerate with: node test/helpers/flow-diagrams.js --write';
  assert.deepEqual(problems, [], hint);
  assert.deepEqual(stale, [], hint);
});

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

test('every section with a diagram opens with a Prompts line naming its prompts and sizes', () => {
  const missing = [];
  for (const page of pages.filter((file) => rel(file) !== 'README.md')) {
    for (const { heading, body } of sections(fs.readFileSync(page, 'utf8'))) {
      if (helper.NO_PROMPTS.has(`## ${heading}`) || !mermaidBlocks(body).length) continue;
      const first = body.split('\n').find((line) => line.trim() !== '') || '';
      if (!helper.PROMPTS_LINE.test(first)) missing.push(`${rel(page)} § ${heading}`);
    }
  }
  assert.deepEqual(missing, [], 'name the prompt files in the diagrams, then run node test/helpers/flow-diagrams.js --write');
});

test('the lazy, subagent, and lazysub class definitions match the README legend', () => {
  const legend = new Map([...fs.readFileSync(path.join(DIAGRAMS, 'README.md'), 'utf8')
    .matchAll(/^\s*classDef (lazy|subagent|lazysub) (.+)$/gm)].map((m) => [m[1], m[2].trim()]));
  assert.deepEqual([...legend.keys()].sort(), ['lazy', 'lazysub', 'subagent']);
  const drift = [];
  for (const page of pages) {
    for (const block of mermaidBlocks(fs.readFileSync(page, 'utf8'))) {
      for (const [, name, style] of block.matchAll(/^\s*classDef (lazy|subagent|lazysub) (.+)$/gm)) {
        if (style.trim() !== legend.get(name)) drift.push(`${rel(page)}: classDef ${name}`);
      }
    }
  }
  assert.deepEqual(drift, []);
});

test('every Mermaid diagram of the flow diagrams parses', async () => {
  const { JSDOM } = require('jsdom');
  const { window } = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.DOMParser = window.DOMParser;
  globalThis.Element = window.Element;
  globalThis.Option = window.Option; // sequenceDiagram box colors are validated through new Option()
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
