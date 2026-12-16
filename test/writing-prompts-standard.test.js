'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const PAGE = 'skills/internal/writing-prompts/SKILL.md';

function read(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

function sectionOf(content, heading) {
  const start = content.indexOf(`\n## ${heading}\n`);
  assert.ok(start >= 0, `missing section: ${heading}`);
  const next = content.indexOf('\n## ', start + 1);
  return content.slice(start, next < 0 ? undefined : next);
}

test('the page carries only the name and description frontmatter', () => {
  const frontmatter = read(PAGE).match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(frontmatter, 'the page opens with frontmatter');
  const keys = frontmatter[1].split('\n').map(line => line.split(':')[0]);
  assert.deepEqual(keys, ['name', 'description']);
  assert.match(frontmatter[1], /^name: writing-prompts$/m);
});

test('the page keeps the agreed section order', () => {
  const headings = read(PAGE).split('\n').filter(line => line.startsWith('## ')).map(line => line.slice(3));
  assert.deepEqual(headings, [
    'Prerequisite',
    'Objective and completion criterion',
    'Coverage',
    'Closed formats',
    'Minimal instructions',
    'Inline, deferred, or subagent',
    'Diagram or prose',
    'Vocabulary',
    'Output contract',
  ]);
});

test('the page is repository-only: no manifest entry names it', () => {
  assert.doesNotMatch(read('sai/install-manifest.json'), /writing-prompts/);
});

test('the page keeps each rule of the agreed body', () => {
  const content = read(PAGE);
  const rules = {
    'Objective and completion criterion': [
      /behavior it must produce, and why/,
      /only when their order matters or every one of them must run/,
      /validate-backfill-drafts\.js validate/,
    ],
    'Closed formats': [
      /validator is the single source of truth/,
      /with placeholders where real values would go/,
      /test that passes that example through the validator/,
      /runs that validator on it before handing it on/,
    ],
    'Minimal instructions': [
      /Keep a guardrail even when it looks obvious/,
      /reason and its applicability condition/,
      /criterion the agent can apply over a fixed prohibition/,
    ],
    'Inline, deferred, or subagent': [
      /`Fetch\?` pointer/,
      /Next Pointer in `next\.follow`/,
      /only the result matters/,
      /saves its answer into the file its coordinator names and ends its turn with a closing line/,
      /receives that file with `sai\/tools\/subagent-reports\.js receive` before it reads any field/,
      /Turn new mechanical checks into validators/,
      /independently runs the checks whose execution or result that proof cannot establish/,
      /keeps the coordinator's domain-validator rerun/,
      /Batch deterministic work into a single tool call/,
      /narrow tool when it enforces a limit/,
    ],
    'Diagram or prose': [
      /The shape of the content decides, not its complexity/,
      /Draw arrows only in Mermaid/,
      /a stateful flow is a Stage Machine, not a diagram/,
      /naming the node or edge/,
    ],
    'Output contract': [/`npm test` passes in full/],
  };
  for (const [heading, patterns] of Object.entries(rules)) {
    const section = sectionOf(content, heading);
    for (const pattern of patterns) assert.match(section, pattern, `${heading}: ${pattern}`);
  }
});

test('the page leaves the report transport unchanged and drops the effort rule', () => {
  const content = read(PAGE);
  assert.match(content, /leave the report schema and final message unchanged/);
  // The transport retired by the subagent protocol (report hashes, the warming line, accept) stays out of the standard.
  assert.doesNotMatch(sectionOf(content, 'Inline, deferred, or subagent'), /sha256|receipt hash|`warming:`|subagent-reports\.js accept/);
  assert.doesNotMatch(content, /\beffort\b/);
});

test('the page uses no uppercase emphasis words', () => {
  const prose = read(PAGE).replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
  assert.doesNotMatch(prose, /\b(IMPORTANT|MUST|CRITICAL|NEVER|ALWAYS)\b/);
});
