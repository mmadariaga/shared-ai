'use strict';

// The import of an Azure DevOps Bug with Repro Steps (import-azure-bug-repro-steps E4 and E6), through both modes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const issueImport = require('../sai/tools/issue-import');
const identity = require('../sai/tools/backlog-slice-identity');
const registry = require('../skills/universal/from-backlog/providers/registry.json');

const url = number => 'https://dev.azure.com/team/Project/_workitems/edit/' + number;
const REPRO = '<p>Open <a href="https://example.test/x">the page</a></p>';
const READY_BODY = `## Problem
The greeting is easy to miss.

## Goal
Show the greeting in a banner.

## Scope
- The banner shows the greeting text.

## Non-goals
None.

## Edge cases
- E1: An empty greeting shows no banner.

## Open questions
None.

## Maturity
Ready to propose

## Change
- Change name: greeting-banner
- Depends on: None
`;

function context(t, items) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-import-bug-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, cwd: dir, run(command, args) {
    if (command === 'git') return '';
    if (args[0] !== 'boards') return JSON.stringify({ count: 0, totalCount: 0, comments: [], continuationToken: null });
    const id = Number(args[args.indexOf('--id') + 1]), { description, repro, format = 'markdown', relations = [] } = items[id];
    return JSON.stringify({ id, relations, multilineFieldsFormat: { 'System.Description': format, 'Microsoft.VSTS.TCM.ReproSteps': 'html' },
      fields: { 'System.TeamProject': 'Project', 'System.Title': 'Greeting', 'System.State': 'Active', 'System.WorkItemType': 'Bug', 'System.Description': description, 'Microsoft.VSTS.TCM.ReproSteps': repro } });
  } };
}
const run = (t, mode, items) => issueImport[mode]({ reference: url(42) }, registry, context(t, items));

test('E4: explore reports the missing description only when neither field has content', async t => {
  const empty = await run(t, 'explore', { 42: { description: '<div><br></div>', repro: '<div><br></div>', format: 'html' } });
  assert.equal(empty.status, 'imported');
  assert.deepEqual(empty.notices, ['**Description missing**']);
  const steps = await run(t, 'explore', { 42: { description: '', repro: REPRO } });
  assert.deepEqual([steps.description_missing, steps.notices], [false, []]);
  assert.equal(fs.readFileSync(steps.intake_file, 'utf8'), '# Greeting\n\n## Repro Steps\n\nOpen [the page](https://example.test/x)');
});

test('E6: plan composes the same document with and without Repro Steps, in both formats', async t => {
  const html = '<h2>Problem</h2><p>The greeting is easy to miss.</p><h2>Goal</h2><p>Show the greeting in a banner.</p><h2>Scope</h2><ul><li>The banner shows the greeting text.</li></ul><h2>Non-goals</h2><p>None.</p><h2>Edge cases</h2><ul><li>E1: An empty greeting shows no banner.</li></ul><h2>Open questions</h2><p>None.</p><h2>Maturity</h2><p>Ready to propose</p><h2>Change</h2><ul><li>Change name: greeting-banner</li><li>Depends on: None</li></ul>';
  for (const [description, format] of [[READY_BODY, 'markdown'], [html, 'html']]) {
    const documents = [];
    for (const repro of [undefined, REPRO]) {
      const result = await run(t, 'plan', { 42: { description, format, repro } });
      assert.equal(result.status, 'composed', result.message);
      documents.push(fs.readFileSync(result.document_file, 'utf8'));
    }
    assert.equal(documents[1], documents[0]);
  }
});

test('E6: explore reads the change document alone and delivers both fields', async t => {
  const result = await run(t, 'explore', { 42: { description: READY_BODY, repro: REPRO } });
  assert.equal(result.reading.ready_to_propose_form, true);
  assert.equal(fs.readFileSync(result.intake_file, 'utf8'), '# Greeting\n\n' + READY_BODY);
  const delivered = fs.readFileSync(result.sources[0].files[0], 'utf8');
  assert.match(delivered, /## Description\n\n## Problem/);
  assert.match(delivered, /## Repro Steps\n\nOpen \[the page\]\(https:\/\/example\.test\/x\)/);
});

test('E6: a Maturity heading quoted in a code block is no change document', async t => {
  const result = await run(t, 'explore', { 42: { description: 'Sample:\n\n```\n## Maturity\n```', repro: REPRO } });
  assert.match(fs.readFileSync(result.intake_file, 'utf8'), /## Repro Steps/);
});

test('E6: the slice marker in Description is still read next to Repro Steps', async t => {
  const slices = [{ change_name: 'greeting-banner', issue: url(43), depends_on: [] }];
  const marker = role => identity.encodeMarkdown({ version: 1, platform: 'azuredevops', role, parent: url(42), slices, ...(role === 'child' ? { change_name: 'greeting-banner' } : {}) });
  const relation = (rel, id) => [{ rel: 'System.LinkTypes.Hierarchy-' + rel, url: 'https://dev.azure.com/team/_apis/wit/workItems/' + id }];
  const result = await run(t, 'plan', {
    42: { description: 'Parent\n\n' + marker('parent'), repro: REPRO, relations: relation('Forward', 43) },
    43: { description: 'Child\n\n' + marker('child'), repro: REPRO, relations: relation('Reverse', 42) },
  });
  assert.deepEqual([result.reason, result.children], ['parent', [url(43)]]);
});
