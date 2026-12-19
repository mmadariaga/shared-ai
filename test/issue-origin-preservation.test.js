'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const detector = require('../sai/tools/change-document');
const { document } = require('./helpers/change-document-fixture');
const { readOpenspecYaml } = require('../sai/tools/openspec-yaml');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('backfill and both Direct Build validators allow origin independently of intent', () => {
  const instruction = read('sai/commands/backfill/instructions.md');
  assert.match(instruction, /`backlog_origin` as an optional key/);
  assert.match(instruction, /independent of\nusable intent/);
  // The worker's 6a comparison is the single backfill check; a lost origin travels as a warning in its summary.
  assert.match(instruction, /Fetch\? `@sai\/policies\/issue-origin-preservation\.md` when the received document or/);
  assert.match(instruction, /report the warning in your\n`summary`/);
  assert.doesNotMatch(read('sai/commands/backfill/coordinator.md'), /issue-origin-preservation\.md/);
  for (const file of ['sai/commands/backfill/coordinator.md', 'sai/commands/explore/direct-build-coordinator.md']) {
    // The `.openspec.yaml` canonical form (backlog_origin with or without prior_intent) is checked by
    // `validate-backfill-drafts.js validate`, which test/validate-backfill-drafts.test.js covers.
    assert.match(read(file), /backfill-draft-validation\.md/);
  }
  assert.match(read('sai/commands/explore/direct-build-coordinator.md'), /issue-origin-preservation\.md/);
});

test('known loss warns, no issue stays silent, and all handoff owners apply the policy', () => {
  const policy = read('sai/policies/issue-origin-preservation.md');
  assert.match(policy, /missing or\nunverifiable origin is non-blocking/);
  assert.match(policy, /no issue association was ever known, omit the key silently/);
  assert.match(policy, /Retain a valid existing origin/);
  assert.match(policy, /--amend <name> --document-file <path>/);
  assert.match(policy, /Claude Code and opencode/);
  // Explore crystallization carries the intake reading's origin itself and no longer loads the policy.
  assert.match(read('sai/commands/backfill/instructions.md'), /issue-origin-preservation\.md/);
  // The spec worker preserves the origin through `change-document.js plan-metadata`, whose help states the rule.
  assert.doesNotMatch(read('sai/commands/spec/worker.md'), /issue-origin-preservation\.md/);
  assert.match(read('sai/commands/spec/steps/proposal.md'), /plan-metadata/);
  const help = spawnSync(process.execPath, [path.join(root, 'sai/tools/change-document.js'), 'plan-metadata', '--help'], { encoding: 'utf8' });
  assert.match(help.stdout, /A different valid backlog_origin already in the file is kept, with a warning/);
  assert.match(help.stdout, /A parent URL never replaces the selected issue/);
  // Archive needs one comparison of the known pre-move origin with the archived copy: `archive-plan.js origin` makes it,
  // on the ordinary route (the commit gate) and on the Direct Build execute order alike.
  for (const file of ['sai/commands/archive/archive-commit-gate.instructions.md', 'sai/commands/archive/steps/direct-build-execute.md']) {
    assert.match(read(file), /origin --plan-file <(?:plan file|report\s+dir>\/archive-plan\.json)>?/, file);
    assert.doesNotMatch(read(file), /issue-origin-preservation\.md/, file);
  }
});

for (const priorIntent of [false, true]) test(`sai-workflow ${priorIntent ? 'usable-intent' : 'no-intent'} child origins survive normal archive sync and closing-reference query`, async t => {
  const available = spawnSync('openspec', ['--version'], { encoding: 'utf8' });
  if (available.error?.code === 'ENOENT') return t.skip('OpenSpec CLI is not installed');
  assert.equal(available.status, 0, available.stderr);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'origin-archive-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.mkdirSync(path.join(cwd, 'openspec', 'changes'), { recursive: true });
  fs.cpSync(path.join(root, 'openspec', 'schemas', 'sai-workflow'), path.join(cwd, 'openspec', 'schemas', 'sai-workflow'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
  const correspondence = { version: 1, platform: 'github', role: 'parent', parent: 'https://github.com/team/repo/issues/10', slices: [11, 12, 13].map(number => ({ change_name: `child-${number}`, issue: `https://github.com/team/repo/issues/${number}`, depends_on: [] })) };
  const attached = detector.attachBacklogOrigins(correspondence.slices.map(slice => document(slice.change_name)), correspondence);
  const closingLines = [];
  for (const updated of attached.documents) {
    assert.notEqual(updated.hash, detector.hashDocument(document(updated.name)));
    assert.equal(updated.hash, detector.hashDocument(updated.text));
    const intake = detector.checkDocument(updated.text);
    assert.equal(intake.ok, true);
    const origin = intake.change.backlog_origin;
    assert.equal(origin, correspondence.slices.find(slice => slice.change_name === updated.name).issue);
    assert.notEqual(origin, correspondence.parent);
    // The prompt-owned planning/backfill writer's canonical metadata, followed by
    // the real archive boundary, rather than an assumed rename implementation.
    const dir = path.join(cwd, 'openspec', 'changes', updated.name);
    fs.mkdirSync(dir);
    const metadata = `schema: sai-workflow\ncreated: 2026-10-17\nbackfilled: true\n${priorIntent ? 'prior_intent: true\n' : ''}backlog_origin: ${origin}\n`;
    assert.deepEqual(metadata.trim().split('\n').map(line => line.split(':')[0]), ['schema', 'created', 'backfilled', ...(priorIntent ? ['prior_intent'] : []), 'backlog_origin']);
    fs.writeFileSync(path.join(dir, '.openspec.yaml'), metadata);
    const capability = `origin-${updated.name}`;
    const postHoc = priorIntent
      ? '> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.'
      : '> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation. It describes a decision already made, not one being proposed.';
    fs.writeFileSync(path.join(dir, 'proposal.md'), `${postHoc}\n\n## Why\nPreserve issue identity through archival.\n\n## What Changes\n- Preserve the issue URL.\n\n## Capabilities\n### New Capabilities\n- ${capability}: Preserve the issue URL.\n\n### Modified Capabilities\n- None\n\n## Impact\nChange metadata and ${capability} specification.\nOut of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill\n`);
    const delta = `## Purpose\nPreserve each selected child's issue identity through the complete archival workflow.\n\n## ADDED Requirements\n\n### Requirement: Preserve selected issue origin\nThe system SHALL retain the selected issue URL for ${updated.name} through archival.\n\n#### Scenario: Archive the selected child\n- **WHEN** the completed change is archived\n- **THEN** its metadata retains ${origin}\n`;
    fs.mkdirSync(path.join(dir, 'specs', capability), { recursive: true });
    fs.writeFileSync(path.join(dir, 'specs', capability, 'spec.md'), delta);
    const result = spawnSync('openspec', ['archive', updated.name, '--yes', '--json'], { cwd, encoding: 'utf8', env: { ...process.env, OPENSPEC_TELEMETRY: '0' } });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const archive = path.join(cwd, 'openspec', 'changes', 'archive');
    const moved = fs.readdirSync(archive).find(name => name.endsWith(`-${updated.name}`));
    assert.ok(moved, result.stdout);
    const archived = path.join(archive, moved, '.openspec.yaml');
    assert.equal(fs.readFileSync(archived, 'utf8'), metadata);
    assert.equal(readOpenspecYaml(archived).backlog_origin, origin);
    assert.equal(fs.readFileSync(path.join(archive, moved, 'specs', capability, 'spec.md'), 'utf8'), delta);
    const synced = fs.readFileSync(path.join(cwd, 'openspec', 'specs', capability, 'spec.md'), 'utf8');
    assert.match(synced, /### Requirement: Preserve selected issue origin/);
    assert.ok(synced.includes(origin), 'normal archive synchronizes the child delta into its main spec');
    const selected = readOpenspecYaml(archived).backlog_origin;
    // Execute the archive commit-message conversion specified by Closing Lines.
    closingLines.push(`Closes ${new URL(selected).pathname.replace(/^\//, '').replace('/issues/', '#')}`);
    assert.equal(fs.existsSync(dir), false);
  }
  const pr = require('../sai/tools/to-pr');
  const target = { host: 'github.com', repository: 'team/repo' };
  assert.deepEqual(pr.closingReferences(closingLines.join('\n'), target).map(ref => ref.number), [11, 12, 13]);
  const io = { cwd, registry: require('../skills/universal/to-pr/providers/registry.json'), run(command, args, input) {
    if (command === 'git') {
      if (args[0] === 'symbolic-ref') return 'feat/10_origins';
      if (args[0] === 'rev-parse') return 'a'.repeat(40);
      if (args[0] === 'status') return '';
      if (args[0] === 'remote') return args.length === 1 ? 'origin' : 'https://github.com/team/repo.git';
      if (args[0] === 'log') return closingLines.join('\n');
    }
    if (command === 'gh') {
      if (args[1] === 'repos/team/repo') return JSON.stringify({ id: 9, html_url: 'https://github.com/team/repo', default_branch: 'main', private: false, archived: false });
      if (args[1].includes('/pulls?')) return '[]';
      if (args[1] === 'user') return JSON.stringify({ login: 'tester' });
      if (args[1].includes('/labels?')) return '[]';
      if (args[1] === 'graphql') {
        const { query, variables } = JSON.parse(input);
        if (query.includes('__type(')) return JSON.stringify({ data: { __type: { fields: [{ name: 'subIssues' }] } } });
        if (query.includes('subIssues(')) return JSON.stringify({ data: { repository: { issue: { subIssues: { nodes: correspondence.slices.map(slice => ({ url: slice.issue })), pageInfo: { hasNextPage: false } } } } } });
        return JSON.stringify({ data: { repository: { nameWithOwner: 'team/repo', isArchived: false, issueOrPullRequest: { __typename: 'Issue', number: variables.number, url: `https://github.com/team/repo/issues/${variables.number}`, title: 'Issue', body: '', state: 'OPEN' } } } });
      }
    }
    throw new Error(`Unexpected read: ${command} ${args.join(' ')}`);
  } };
  const request = { provider: 'github', repository: 'team/repo', remote: 'origin', base: 'main', title: 'fix: preserve origins', description: 'Summary' };
  const result = await pr.query(request, io);
  assert.deepEqual(pr.closingReferences(result.proposal.description, target).map(ref => ref.number), [11, 12, 13, 10]);
  assert.equal((await pr.query({ ...request, description: result.proposal.description }, io)).proposal.description, result.proposal.description);
});
