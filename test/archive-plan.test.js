'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOL = path.join(__dirname, '..', 'sai', 'tools', 'archive-plan.js');
const { parseMetadata, parseDelta, emptiesCapability, closingLineOf, closingFooterStatus } = require(TOOL);

const HAS_OPENSPEC = !spawnSync('openspec', ['--version'], { encoding: 'utf8' }).error;
const fixture = (name, body) => test(name, { skip: HAS_OPENSPEC ? false : 'the openspec binary is absent' }, body);

const PURPOSE = 'Purpose text that is long enough for the OpenSpec validator to accept the section.';
const mainSpec = (title, requirements, extra = '') => `# ${title} Specification

## Purpose
${PURPOSE}

## Requirements

${requirements}${extra}`;
const REQ_OLD = `### Requirement: Old thing
The system SHALL do the old thing.

#### Scenario: Old works
- **WHEN** the old trigger happens
- **THEN** the old result follows
`;
const MAIN_ALPHA = mainSpec('alpha', REQ_OLD);
const DELTA_ADD = `## ADDED Requirements

### Requirement: New thing
The system SHALL do the new thing.

#### Scenario: New works
- **WHEN** the new trigger happens
- **THEN** the new result follows
`;
const DELTA_REMOVE_ALL = `## REMOVED Requirements

### Requirement: Old thing
**Reason**: no longer needed
**Migration**: none
`;
const PROPOSAL = '# Proposal\n\n## Why\nBecause the change needs a reason that is long enough to validate.\n\n## What Changes\n- something\n';
const META = 'schema: spec-driven\ncreated: 2026-01-01\n';

function git(root, args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

function put(root, relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

/** A temporary git project holding the given files, committed. `change` adds the standard change files. */
function project(t, { files = {}, ignore = null, change = 'demo', delta = DELTA_ADD, capability = 'alpha', meta = META, main = MAIN_ALPHA, extra = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-archive-plan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ['init', '-q']);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'Test']);
  if (main !== null) put(root, `openspec/specs/${capability}/spec.md`, main);
  if (change) {
    if (delta !== null) put(root, `openspec/changes/${change}/specs/${capability}/spec.md`, delta);
    if (meta !== null) put(root, `openspec/changes/${change}/.openspec.yaml`, meta);
    put(root, `openspec/changes/${change}/proposal.md`, PROPOSAL);
    put(root, `openspec/changes/${change}/design.md`, '## Context\nx\n');
    put(root, `openspec/changes/${change}/tasks.md`, '- [x] 1.1 done\n');
  }
  for (const [relative, content] of Object.entries({ ...files, ...extra })) put(root, relative, content);
  if (ignore) put(root, '.gitignore', ignore);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'init']);
  return root;
}

/** A file outside the project, so it never shows up as a change of the repository. */
function outside(t, content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-archive-input-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'paths.txt');
  fs.writeFileSync(file, content);
  return file;
}

function plan(root, name = 'demo', args = []) {
  const result = spawnSync(process.execPath, [TOOL, 'plan', name, '--json', '--cwd', root, ...args], { encoding: 'utf8' });
  return { status: result.status, json: JSON.parse(result.stdout), stderr: result.stderr };
}

function archive(root, name = 'demo') {
  const result = spawnSync('openspec', ['archive', name, '--yes', '--json'], { cwd: root, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** After the CLI ran: the staging allowlist of the plan stages everything git sees, and only what the plan owns. */
function assertPlanMatchesGit(root, result) {
  const planJson = result.json;
  assert.equal(planJson.ok, true);
  const add = spawnSync('git', ['add', '-A', '--', ...planJson.owned_staging_paths], { cwd: root, encoding: 'utf8' });
  assert.equal(add.status, 0, `git add of the owned paths failed: ${add.stderr}`);
  const status = git(root, ['status', '--porcelain', '-uall']).split('\n').filter(Boolean);
  const loose = status.filter((line) => line.startsWith('??') || line[1] !== ' ');
  assert.deepEqual(loose, [], 'every change git sees is owned by the plan');
  const owned = new Set([...planJson.owned_staging_paths, ...planJson.already_staged_deletions]);
  for (const name of git(root, ['diff', '--cached', '--name-only', '--no-renames']).split('\n').filter(Boolean)) {
    assert.ok(owned.has(name), `staged path ${name} is owned by the plan`);
  }
  for (const target of planJson.omitted_ignored_paths) {
    assert.equal(spawnSync('git', ['check-ignore', '--quiet', '--', target], { cwd: root }).status, 0, `${target} is ignored`);
  }
}

test('the tool prints one JSON object and uses exit 2 for usage errors', () => {
  const usage = spawnSync(process.execPath, [TOOL, 'plan'], { encoding: 'utf8' });
  assert.equal(usage.status, 2);
  assert.equal(JSON.parse(usage.stdout).ok, false);
  assert.equal(spawnSync(process.execPath, [TOOL, 'nope'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [TOOL, 'plan', 'demo', '--bogus'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' }).status, 0);
});

test('I4: the metadata reader accepts the SAI shapes and refuses every other shape', () => {
  const parsed = parseMetadata('# note\nschema: sai-workflow\ncreated: 2026-01-01\nbackfilled: true\napproval:\n  specs:\n    approved_at: 2026-01-01T10:00:00Z\n    notes: ""\nexplore_origin: [a, "b"]\nbacklog_origin: https://github.com/o/r/issues/5 # c\nretire_capabilities: yes\n');
  assert.equal(parsed.backfilled, true);
  assert.equal(parsed.approval.specs.notes, '');
  assert.deepEqual(parsed.explore_origin, ['a', 'b']);
  assert.equal(parsed.backlog_origin, 'https://github.com/o/r/issues/5');
  assert.equal(parsed.retire_capabilities, 'yes');
  for (const bad of ['a: [x\n', '- x\n', 'a: &x 1\n', 'a: 1\na: 2\n', '\ta: 1\n', ' a: 1\n', 'a: b: c\n', 'a: |\n  x\n', '---\na: 1\n']) {
    assert.throws(() => parseMetadata(bad), undefined, JSON.stringify(bad));
  }
});

test('the delta reader names requirements per section and retirement needs an emptied requirement set', () => {
  const delta = parseDelta(`## ADDED Requirements\n### Requirement: A\n\n## REMOVED Requirements\n### Requirement: B\n- \`### Requirement: C\`\n\n## RENAMED Requirements\n- FROM: \`### Requirement: D\`\n- TO: \`### Requirement: E\`\n\n\`\`\`\n### Requirement: fenced\n\`\`\`\n`);
  assert.deepEqual(delta.added, ['A']);
  assert.deepEqual(delta.removed, ['B', 'C']);
  assert.deepEqual(delta.renamed, [{ from: 'D', to: 'E' }]);
  assert.equal(emptiesCapability(['B', 'C'], delta), false, 'an ADDED requirement keeps the capability');
  assert.equal(emptiesCapability(['B', 'C'], { added: [], modified: [], removed: ['B', 'C'], renamed: [] }), true);
  assert.equal(emptiesCapability(['B', 'C'], { added: [], modified: [], removed: ['B'], renamed: [] }), false);
  assert.equal(emptiesCapability([], { added: [], modified: [], removed: [], renamed: [] }), false);
});

test('the closing line comes from the shape of the origin URL, with no API call', () => {
  assert.equal(closingLineOf('https://github.com/owner/repo/issues/12').line, 'Closes owner/repo#12');
  assert.equal(closingLineOf('https://gitlab.com/group/sub/project/-/issues/7').line, 'Closes group/sub/project#7');
  assert.equal(closingLineOf('https://gitlab.com/group/project/-/work_items/8').line, 'Closes group/project#8');
  assert.equal(closingLineOf('https://dev.azure.com/org/proj/_workitems/edit/3').line, null);
  assert.equal(closingLineOf('https://dev.azure.com/org/proj/_workitems/edit/3').warning, null);
  assert.equal(closingLineOf('not a url').line, null);
  assert.ok(closingLineOf('not a url').warning);
});

test('the footer check finds a present, missing, moved, and additional closing line and corrects the message', () => {
  const line = 'Closes owner/repo#12';
  const present = closingFooterStatus('feat: archive the change\n\nBody line\n\nCloses owner/repo#12\n', line);
  assert.deepEqual(present, { status: 'present', last_line: line, kept: [], corrected: null });
  assert.deepEqual(closingFooterStatus(`feat: archive\n\n${line}`, line).status, 'present');
  const missing = closingFooterStatus('feat: archive the change\n\nBody line', line);
  assert.equal(missing.status, 'missing');
  assert.equal(missing.corrected, `feat: archive the change\n\nBody line\n\n${line}`);
  const moved = closingFooterStatus(`feat: archive\n\n${line}\n\nBody after`, line);
  assert.equal(moved.status, 'moved');
  assert.equal(moved.corrected, `feat: archive\n\n\nBody after\n\n${line}`);
  assert.doesNotMatch(moved.corrected.replace(line, ''), /Closes/);
  const spaced = closingFooterStatus('feat: archive\n\n\nBody after two blank lines', line);
  assert.equal(spaced.status, 'missing');
  assert.equal(spaced.corrected, `feat: archive\n\n\nBody after two blank lines\n\n${line}`);
  const additional = closingFooterStatus(`feat: archive\n\nCloses other/repo#9`, line);
  assert.equal(additional.status, 'additional');
  assert.deepEqual(additional.kept, ['Closes other/repo#9']);
  assert.equal(additional.corrected, `feat: archive\n\nCloses other/repo#9\n\n${line}`);
  // A bare or differently cased closing line is another closing line too, and it is kept as written.
  const bare = closingFooterStatus('feat: archive\n\nCloses #9', line);
  assert.equal(bare.status, 'additional');
  assert.deepEqual(bare.kept, ['Closes #9']);
  assert.equal(bare.corrected, `feat: archive\n\nCloses #9\n\n${line}`);
  const cased = closingFooterStatus('feat: archive\n\ncloses #9', line);
  assert.equal(cased.status, 'additional');
  assert.deepEqual(cased.kept, ['closes #9']);
  // The same issue in another form is the plan's issue, not another issue.
  const sameCased = closingFooterStatus('feat: archive\n\ncloses owner/repo#12', line);
  assert.equal(sameCased.status, 'moved');
  assert.deepEqual(sameCased.kept, []);
  assert.equal(sameCased.corrected, `feat: archive\n\n${line}`);
  const sameBare = closingFooterStatus('feat: archive\n\nCloses #12', line);
  assert.equal(sameBare.status, 'moved');
  assert.deepEqual(sameBare.kept, []);
  assert.equal(sameBare.corrected, `feat: archive\n\n${line}`);
  // A message whose last line already is the plan's line is left untouched, other lines included.
  const both = closingFooterStatus(`feat: archive\n\nCloses other/repo#9\n\n${line}`, line);
  assert.equal(both.status, 'present');
  assert.equal(both.corrected, null);
  assert.equal(closingFooterStatus('', line).status, 'missing');
});

test('the footer subcommand reads the commit message and writes the corrected message to amend with', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-footer-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ['init', '-q']);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'Test']);
  put(root, 'file.txt', 'one\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'feat: archive']);
  const output = path.join(root, 'message.txt');
  const corrected = spawnSync(process.execPath, [TOOL, 'footer', '--commit', 'HEAD', '--closing-line', 'Closes owner/repo#12', '--output', output, '--json', '--cwd', root], { encoding: 'utf8' });
  assert.equal(corrected.status, 0, corrected.stderr);
  const verdict = JSON.parse(corrected.stdout);
  assert.equal(verdict.ok, true);
  assert.equal(verdict.status, 'missing');
  assert.equal(fs.readFileSync(verdict.corrected_file, 'utf8'), 'feat: archive\n\nCloses owner/repo#12\n');
  git(root, ['commit', '-q', '--amend', '-F', verdict.corrected_file]);
  const present = spawnSync(process.execPath, [TOOL, 'footer', '--commit', 'HEAD', '--closing-line', 'Closes owner/repo#12', '--output', path.join(root, 'other.txt'), '--json', '--cwd', root], { encoding: 'utf8' });
  assert.equal(present.status, 0, present.stderr);
  assert.deepEqual(JSON.parse(present.stdout), { ok: true, commit: JSON.parse(present.stdout).commit, status: 'present', last_line: 'Closes owner/repo#12', kept: [], corrected_file: null });
  assert.equal(fs.existsSync(path.join(root, 'other.txt')), false);
  const missingLine = spawnSync(process.execPath, [TOOL, 'footer', '--commit', 'HEAD', '--json', '--cwd', root], { encoding: 'utf8' });
  assert.equal(missingLine.status, 2);
  assert.match(missingLine.stdout, /closing line required/);
});

fixture('E1: a normal archive gets the destination, the specs, the commit paths, and the omitted paths git and the CLI produce', (t) => {
  const root = project(t, { ignore: 'ignored.log\n' });
  put(root, 'src/app.js', 'one\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'app']);
  put(root, 'src/app.js', 'two\n');
  put(root, 'src/new.js', 'new\n');
  put(root, 'ignored.log', 'x\n');
  const paths = outside(t, 'src/app.js\nsrc/new.js\nignored.log\n');
  const result = plan(root, 'demo', ['--implementer-paths-file', paths]);
  assert.equal(result.status, 0);
  const archived = `openspec/changes/archive/${today()}-demo`;
  assert.equal(result.json.archive_destination, archived);
  assert.deepEqual(result.json.affected_main_specs, ['openspec/specs/alpha/spec.md']);
  assert.deepEqual(result.json.omitted_ignored_paths, ['ignored.log']);
  assert.ok(result.json.owned_staging_paths.includes('src/app.js'));
  assert.ok(result.json.owned_staging_paths.includes('src/new.js'));
  assert.ok(result.json.owned_staging_paths.includes(`${archived}/specs/alpha/spec.md`));
  assert.ok(result.json.owned_staging_paths.includes('openspec/changes/demo/tasks.md'), 'the tracked originals are removed by the move');
  assert.deepEqual(result.json.retired_capabilities, []);
  assert.deepEqual(result.json.delta_sync, [{ capability: 'alpha', status: 'update', main_spec: 'openspec/specs/alpha/spec.md' }]);
  assert.match(result.json.plan_fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(plan(root, 'demo', ['--implementer-paths-file', paths]).json.plan_fingerprint, result.json.plan_fingerprint);
  const cli = archive(root);
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).archive.archivedAs, `${today()}-demo`);
  assertPlanMatchesGit(root, result);
});

fixture('a capability that has no main spec is an addition and its main spec is created', (t) => {
  const root = project(t, { capability: 'beta', main: null });
  const result = plan(root);
  assert.equal(result.status, 0);
  assert.deepEqual(result.json.delta_sync, [{ capability: 'beta', status: 'add', main_spec: 'openspec/specs/beta/spec.md' }]);
  assert.ok(result.json.report_lines.includes('[ADD] beta'));
  assert.equal(archive(root).status, 0);
  assertPlanMatchesGit(root, result);
});

fixture('a nested capability id keeps its path', (t) => {
  const root = project(t, { capability: 'area/gamma', main: mainSpec('gamma', REQ_OLD) });
  const result = plan(root);
  assert.deepEqual(result.json.affected_main_specs, ['openspec/specs/area/gamma/spec.md']);
  assert.equal(archive(root).status, 0);
  assertPlanMatchesGit(root, result);
});

fixture('a date-prefixed change name keeps its prefix', (t) => {
  const root = project(t, { change: '2026-01-02-dated' });
  const result = plan(root, '2026-01-02-dated');
  assert.equal(result.json.archive_destination, 'openspec/changes/archive/2026-01-02-dated');
  assert.equal(archive(root, '2026-01-02-dated').status, 0);
  assertPlanMatchesGit(root, result);
});

fixture('E2: an existing destination refuses the plan before any order, as the CLI refuses it', (t) => {
  const root = project(t);
  put(root, `openspec/changes/archive/${today()}-demo/old.md`, 'x\n');
  git(root, ['add', '-A', '-f']);
  git(root, ['commit', '-q', '-m', 'old archive']);
  const result = plan(root);
  assert.equal(result.status, 1);
  assert.equal(result.json.ok, false);
  assert.equal(result.json.reason, 'collision');
  const cli = archive(root);
  assert.notEqual(cli.status, 0);
  assert.match(cli.stdout + cli.stderr, /archive_target_exists|already exists/);
  assert.equal(git(root, ['status', '--porcelain']), '', 'neither the plan nor the failed CLI wrote anything');
});

fixture('E3: a capability-emptying delta without the key plans the declaration, and the CLI then retires the spec', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL });
  const result = plan(root);
  assert.equal(result.status, 0);
  assert.deepEqual(result.json.retired_capabilities, ['alpha']);
  assert.equal(result.json.retirement.declaration, 'write');
  assert.equal(result.json.retirement.write, true);
  assert.deepEqual(result.json.commit_body_lines, ['Retired capability: alpha']);
  assert.ok(result.json.report_lines.includes('[sai-archive] retiring capability: alpha'));
  assert.equal(archive(root).status === 0, false, 'the CLI refuses the emptying delta until the declaration is written');
  fs.appendFileSync(path.join(root, 'openspec/changes/demo/.openspec.yaml'), 'retire_capabilities: true\n');
  const declared = plan(root);
  assert.equal(declared.json.retirement.declaration, 'present');
  assert.equal(declared.json.plan_fingerprint !== result.json.plan_fingerprint, true);
  const cli = archive(root);
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  assert.equal(fs.existsSync(path.join(root, 'openspec/specs/alpha/spec.md')), false);
  assertPlanMatchesGit(root, declared);
});

fixture('E3: retire_capabilities: false vetoes the retirement and the plan is refused with nothing written', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities: false\n` });
  const result = plan(root);
  assert.equal(result.status, 1);
  assert.equal(result.json.reason, 'retire-veto');
  assert.match(result.json.summary, /remove the `retire_capabilities: false` entry/);
  assert.notEqual(archive(root).status, 0);
});

fixture('E3: a retirement without .openspec.yaml is refused', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: null });
  const result = plan(root);
  assert.equal(result.status, 1);
  assert.equal(result.json.reason, 'retire-metadata');
  assert.equal(fs.existsSync(path.join(root, 'openspec/changes/demo/.openspec.yaml')), false, 'archive never creates it');
});

fixture('E3: a retirement whose metadata has no schema key is refused', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: 'created: 2026-01-01\n' });
  assert.equal(plan(root).json.reason, 'retire-metadata');
});

fixture('E4: a section below the requirements is unaccounted content, as the CLI judges it', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities: true\n`, main: mainSpec('alpha', REQ_OLD, '\n## Notes\nKeep these notes.\n') });
  const result = plan(root);
  assert.equal(result.status, 1);
  assert.equal(result.json.reason, 'retire-unaccounted-content');
  assert.match(result.json.summary, /alpha \("## Notes"\)/);
  assert.notEqual(archive(root).status, 0);
  assert.equal(fs.existsSync(path.join(root, 'openspec/specs/alpha/spec.md')), true);
});

fixture('E4: a section above the requirements is unaccounted content too', (t) => {
  const main = `# alpha Specification\n\n## Purpose\n${PURPOSE}\n\n## Notes\nKeep these notes.\n\n## Requirements\n\n${REQ_OLD}`;
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities: true\n`, main });
  const result = plan(root);
  assert.equal(result.json.reason, 'retire-unaccounted-content');
  assert.notEqual(archive(root).status, 0);
});

fixture('E5: a MODIFIED requirement that drops a scenario is refused before the CLI, as the CLI refuses it', (t) => {
  const dropped = `## MODIFIED Requirements

### Requirement: Old thing
The system SHALL do the old thing differently.

#### Scenario: A different scenario
- **WHEN** something else happens
- **THEN** another result follows
`;
  const root = project(t, { delta: dropped });
  const result = plan(root);
  assert.equal(result.status, 1);
  assert.equal(result.json.reason, 'scenario-dropped');
  assert.match(result.json.summary, /alpha \/ Old thing \/ Old works/);
  const cli = archive(root);
  assert.notEqual(cli.status, 0);
  assert.match(cli.stdout + cli.stderr, /scenario/i);
});

fixture('E6: a missing CORE artifact refuses the plan with the literal, unless the change is backfilled or skips specs', (t) => {
  const missing = project(t);
  fs.rmSync(path.join(missing, 'openspec/changes/demo/tasks.md'));
  fs.rmSync(path.join(missing, 'openspec/changes/demo/design.md'));
  const result = plan(missing);
  assert.equal(result.status, 1);
  assert.equal(result.json.reason, 'core-missing');
  assert.equal(result.json.summary, 'Missing CORE artifact(s): design, tasks. Archive blocked.');

  const backfilled = project(t, { meta: `${META}backfilled: true\nprior_intent: true\n` });
  fs.rmSync(path.join(backfilled, 'openspec/changes/demo/tasks.md'));
  fs.rmSync(path.join(backfilled, 'openspec/changes/demo/design.md'));
  const ok = plan(backfilled);
  assert.equal(ok.status, 0);
  assert.deepEqual(ok.json.core.skipped, ['design', 'tasks']);

  const skip = project(t, { delta: null, meta: `${META}skip_specs: true\n` });
  const skipped = plan(skip);
  assert.equal(skipped.status, 0);
  assert.deepEqual(skipped.json.delta_sync, []);
  assert.deepEqual(skipped.json.core.skipped, ['specs']);
  assert.equal(archive(skip).status, 0);
  assertPlanMatchesGit(skip, skipped);

  const noSpecs = project(t, { delta: null });
  assert.equal(plan(noSpecs).json.summary, 'Missing CORE artifact(s): specs. Archive blocked.');
});

fixture('the AUDIT line names every audit report that is absent', (t) => {
  const root = project(t, { extra: { 'openspec/changes/demo/review.md': '# r\n' } });
  const result = plan(root);
  assert.equal(result.json.audit.line, '[sai-archive] informational: missing AUDIT artifact(s): security, performance, accessibility');
  assert.deepEqual(result.json.audit.missing, ['security', 'performance', 'accessibility']);
});

fixture('E7: an implementer deletion that is already staged is not added again and stays in the commit', (t) => {
  const root = project(t, { files: { 'src/gone.js': 'gone\n', 'src/edited.js': 'one\n' } });
  git(root, ['rm', '-q', 'src/gone.js']);
  put(root, 'src/edited.js', 'two\n');
  const paths = outside(t, 'src/gone.js\nsrc/edited.js\n');
  const result = plan(root, 'demo', ['--implementer-paths-file', paths]);
  assert.equal(result.status, 0);
  assert.deepEqual(result.json.already_staged_deletions, ['src/gone.js']);
  assert.equal(result.json.owned_staging_paths.includes('src/gone.js'), false);
  assert.ok(result.json.covering_paths.includes('src/gone.js'));
  assert.equal(archive(root).status, 0);
  assertPlanMatchesGit(root, result);
  assert.match(git(root, ['diff', '--cached', '--name-status', '--no-renames']), /^D\tsrc\/gone\.js$/m);
});

fixture('the implementer paths may travel as repeatable arguments, with the same result as a file', (t) => {
  const root = project(t, { files: { 'src/a.js': 'a\n' } });
  put(root, 'src/a.js', 'changed\n');
  const byFile = plan(root, 'demo', ['--implementer-paths-file', outside(t, 'src/a.js\n')]).json;
  const byArgument = plan(root, 'demo', ['--implementer-path', 'src/a.js']).json;
  assert.equal(byArgument.plan_fingerprint, byFile.plan_fingerprint);
  assert.equal(plan(root, 'demo', ['--implementer-path', '../outside']).status, 2);
  assert.equal(plan(root, 'demo', ['--implementer-path']).status, 2);
});

fixture('an implementer deletion that is not staged is owned and staged deletion-aware', (t) => {
  const root = project(t, { files: { 'src/gone.js': 'gone\n' } });
  fs.rmSync(path.join(root, 'src/gone.js'));
  const paths = outside(t, 'src/gone.js\nsrc/never-existed.js\n');
  const result = plan(root, 'demo', ['--implementer-paths-file', paths]);
  assert.ok(result.json.owned_staging_paths.includes('src/gone.js'));
  assert.deepEqual(result.json.omitted_absent_paths, ['src/never-existed.js']);
  assert.equal(archive(root).status, 0);
  assertPlanMatchesGit(root, result);
});

fixture('E8: on the no-specs route the commit paths are the archived copies, proposal.md included and ignored files omitted', (t) => {
  const root = project(t, {
    change: null,
    main: null,
    ignore: 'openspec/changes/archive/**\n!openspec/changes/archive/**/\n!openspec/changes/archive/**/proposal.md\n',
  });
  const drafts = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-archive-drafts-'));
  t.after(() => fs.rmSync(drafts, { recursive: true, force: true }));
  const draftMeta = 'schema: spec-driven\ncreated: 2026-01-01\nbackfilled: true\nskip_specs: true\nbacklog_origin: https://github.com/owner/repo/issues/520\n';
  fs.writeFileSync(path.join(drafts, '.openspec.yaml'), draftMeta);
  fs.writeFileSync(path.join(drafts, 'proposal.md'), PROPOSAL);
  put(root, 'src/feature.js', 'feature\n');
  const paths = outside(t, 'src/feature.js\n');
  const result = plan(root, 'demo', ['--drafts-dir', drafts, '--implementer-paths-file', paths]);
  assert.equal(result.status, 0, JSON.stringify(result.json));
  const archived = `openspec/changes/archive/${today()}-demo`;
  assert.deepEqual(result.json.owned_staging_paths, [`${archived}/proposal.md`, 'src/feature.js']);
  assert.deepEqual(result.json.omitted_ignored_paths, [`${archived}/.openspec.yaml`]);
  assert.equal(result.json.owned_staging_paths.some((target) => target.startsWith('openspec/changes/demo/')), false, 'the pre-move destinations are not used');
  assert.equal(result.json.closing_line, 'Closes owner/repo#520');
  assert.ok(result.json.covering_paths.includes('openspec/changes/demo'), 'the draft destinations are covered by the moved directory');
  // The archive worker materializes the drafts, then the CLI archives.
  put(root, 'openspec/changes/demo/.openspec.yaml', draftMeta);
  put(root, 'openspec/changes/demo/proposal.md', PROPOSAL);
  const cli = archive(root);
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  assertPlanMatchesGit(root, result);
});

fixture('E9: a retire_capabilities value that is not a boolean is refused with its reason', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities: "yes"\n` });
  const result = plan(root);
  assert.equal(result.status, 1);
  assert.equal(result.json.reason, 'retire-unhonoured');
  assert.match(result.json.summary, /"yes", which is not a boolean/);
  assert.match(result.json.summary, /never guesses which boolean/);
  const unquoted = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities: yes\n` });
  assert.equal(plan(unquoted).json.reason, 'retire-unhonoured');
  const empty = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities:\n` });
  assert.equal(plan(empty).json.reason, 'retire-unhonoured');
});

fixture('E10: a .openspec.yaml the tool cannot read is refused with a read reason', (t) => {
  for (const meta of [`${META}broken: [x\n`, `${META}- item\n`, `${META}\tkey: 1\n`, `${META}key: |\n  block\n`]) {
    const root = project(t, { meta });
    const result = plan(root);
    assert.equal(result.status, 1, meta);
    assert.equal(result.json.reason, 'metadata-unreadable');
    assert.match(result.json.summary, /cannot be read/);
  }
});

fixture('E11: the plan carries the retirement body lines and the issue closing line for the message', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL, meta: `${META}retire_capabilities: true\nbacklog_origin: https://github.com/owner/repo/issues/42\n` });
  const result = plan(root);
  assert.equal(result.json.closing_line, 'Closes owner/repo#42');
  assert.deepEqual(result.json.commit_body_lines, ['Retired capability: alpha']);
  assert.equal(result.json.commit_count, 1);
  const none = plan(project(t));
  assert.equal(none.json.closing_line, null);
  assert.deepEqual(none.json.warnings, []);
  const invalid = plan(project(t, { meta: `${META}backlog_origin: https://example.com/not-an-issue\n` }));
  assert.equal(invalid.json.closing_line, null);
  assert.ok(invalid.json.warnings.some((line) => /backlog_origin/.test(line)));
  const azure = plan(project(t, { meta: `${META}backlog_origin: https://dev.azure.com/org/proj/_workitems/edit/3\n` }));
  assert.equal(azure.json.closing_line, null);
  assert.deepEqual(azure.json.warnings, []);
});

fixture('E12: the plan changes when the working tree it describes changes, and not otherwise', (t) => {
  const root = project(t, { files: { 'src/a.js': 'a\n' } });
  const first = plan(root, 'demo', ['--implementer-paths-file', outside(t, 'src/a.js\n')]).json;
  assert.equal(plan(root, 'demo', ['--implementer-paths-file', outside(t, 'src/a.js\n')]).json.plan_fingerprint, first.plan_fingerprint);
  put(root, 'src/b.js', 'b\n');
  assert.notEqual(plan(root, 'demo', ['--implementer-paths-file', outside(t, 'src/a.js\nsrc/b.js\n')]).json.plan_fingerprint, first.plan_fingerprint);
});

fixture('E13: a validation the tool does not predict fails in the CLI after a clean plan', (t) => {
  const noScenario = `## ADDED Requirements

### Requirement: Weak thing
The system SHALL do the weak thing.
`;
  const root = project(t, { delta: noScenario });
  assert.equal(plan(root).status, 0);
  const cli = archive(root);
  assert.notEqual(cli.status, 0);
  assert.match(cli.stdout + cli.stderr, /archive_validation_failed/);
  assert.equal(fs.existsSync(path.join(root, 'openspec/changes/demo/proposal.md')), true, 'nothing moved');
});

fixture('the plan reads the repository only: nothing is written, staged, or moved', (t) => {
  const root = project(t, { delta: DELTA_REMOVE_ALL });
  const before = git(root, ['status', '--porcelain', '--ignored']);
  plan(root);
  assert.equal(git(root, ['status', '--porcelain', '--ignored']), before);
  assert.equal(git(root, ['diff', '--cached', '--name-only']), '');
});

fixture('an unknown change is refused and an invalid name is a usage error', (t) => {
  const root = project(t, { change: null });
  assert.equal(plan(root, 'missing').json.reason, 'change-not-found');
  assert.equal(plan(root, 'Bad Name').status, 2);
  assert.equal(plan(root, 'archive').status, 2);
});

test('I1: the sai-tools projection installs the tool for both harnesses and the cards point to it', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sai', 'install-manifest.json'), 'utf8'));
  const projection = manifest.projections.find((entry) => entry.id === 'sai-tools');
  assert.ok(projection, 'the sai-tools projection exists');
  assert.deepEqual(projection.harnesses, ['claude', 'opencode']);
  const read = (relative) => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
  for (const card of ['sai/commands/archive/coordinator.md', 'sai/commands/archive/instructions.md', 'sai/commands/archive/worker.md', 'sai/commands/explore/direct-build-coordinator.md', 'AGENTS.md', 'docs/commands/sai-archive.md']) {
    assert.match(read(card), /archive-plan\.js/, `${card} names the tool`);
  }
});

// ---------------------------------------------------------------------------
// the plan help, the archive worker order, and the footer amendment
// ---------------------------------------------------------------------------

const DRAFTS_TOOL = path.join(__dirname, '..', 'sai', 'tools', 'validate-backfill-drafts.js');
const run = (args, options = {}) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', ...options });
const sha256 = (text) => require('node:crypto').createHash('sha256').update(text).digest('hex');

/** The JSON help of one verb. */
function helpOf(verb) {
  const result = run([verb, '--help']);
  assert.equal(result.status, 0, result.stdout);
  return JSON.parse(result.stdout);
}

/** The parts of an archive worker order, read as the worker reads it. */
function readOrder(text) {
  const lines = text.replace(/\n$/, '').split('\n');
  assert.equal(lines[0], '--direct-build-execute');
  const fingerprint = /^plan_fingerprint: ([a-f0-9]{64})$/.exec(lines[2]);
  assert.ok(fingerprint, `plan_fingerprint line: ${lines[2]}`);
  assert.equal(lines[3], '--implementer-paths');
  const draftsAt = lines.indexOf('--drafts');
  const paths = lines.slice(4, draftsAt === -1 ? undefined : draftsAt);
  const drafts = draftsAt === -1 ? null : lines.slice(draftsAt + 1).join('\n');
  const transferDir = drafts === null ? null : /^transfer_dir: (.+)$/m.exec(drafts)[1];
  return { change: lines[1], fingerprint: fingerprint[1], paths, drafts, transferDir };
}

/** A no-specs project with its drafts in a transfer directory and the input file of the archive draft section. */
function noSpecsProject(t) {
  const root = project(t, { change: null, main: null, files: { 'README.md': 'readme\n' } });
  const transfer = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-archive-transfer-'));
  t.after(() => fs.rmSync(transfer, { recursive: true, force: true }));
  const meta = 'schema: spec-driven\ncreated: 2026-01-01\nbackfilled: true\nskip_specs: true\n';
  fs.writeFileSync(path.join(transfer, '.openspec.yaml'), meta);
  fs.writeFileSync(path.join(transfer, 'proposal.md'), PROPOSAL);
  put(root, 'src/feature.js', 'feature\n');
  const input = {
    change_name: 'demo',
    fingerprint: 'a'.repeat(64),
    transfer_dir: transfer,
    draft_references: [
      { path: path.join(transfer, '.openspec.yaml'), sha256: sha256(meta), destination: 'openspec/changes/demo/.openspec.yaml' },
      { path: path.join(transfer, 'proposal.md'), sha256: sha256(PROPOSAL), destination: 'openspec/changes/demo/proposal.md' },
    ],
  };
  const inputFile = outside(t, JSON.stringify(input));
  return { root, transfer, inputFile, paths: outside(t, 'src/feature.js\n') };
}

test('the plan help documents exactly the top-level fields of a real plan', (t) => {
  const documented = helpOf('plan').notes.map((line) => /^ {2}([a-z_]+): \S/.exec(line)).filter(Boolean).map((match) => match[1]);
  assert.equal(new Set(documented).size, documented.length, 'each field is documented once');
  const root = project(t, { files: { 'src/a.js': 'a\n' } });
  const result = plan(root, 'demo', ['--implementer-paths-file', outside(t, 'src/a.js\n')]);
  assert.equal(result.status, 0, JSON.stringify(result.json));
  assert.deepEqual([...documented].sort(), Object.keys(result.json).sort());
});

test('order prints the archive worker order, and the plan recomputed from its own inputs has its fingerprint', (t) => {
  const root = project(t, { files: { 'src/a.js': 'a\n' } });
  put(root, 'src/b.js', 'b\n');
  const paths = outside(t, './src/a.js\nsrc/b.js\nsrc/a.js\n');
  const text = run(['order', 'demo', '--implementer-paths-file', paths, '--cwd', root]);
  assert.equal(text.status, 0, text.stdout);
  const order = readOrder(text.stdout);
  assert.equal(order.change, 'demo');
  assert.deepEqual(order.paths, ['src/a.js', 'src/b.js'], 'normalized and duplicate-free');
  assert.equal(order.drafts, null);
  // The worker's validation: the plan run with the order's inputs is no refusal and carries the order's fingerprint.
  const again = plan(root, order.change, order.paths.flatMap((target) => ['--implementer-path', target]));
  assert.equal(again.status, 0);
  assert.equal(again.json.plan_fingerprint, order.fingerprint);
  const json = run(['order', 'demo', '--implementer-paths-file', paths, '--json', '--cwd', root]);
  assert.equal(json.status, 0, json.stdout);
  const parsed = JSON.parse(json.stdout);
  assert.deepEqual(Object.keys(parsed).sort(), ['change', 'ok', 'order', 'plan', 'plan_fingerprint']);
  assert.equal(parsed.ok, true);
  assert.equal(`${parsed.order}\n`, text.stdout);
  assert.equal(parsed.plan_fingerprint, order.fingerprint);
  assert.equal(parsed.plan.plan_fingerprint, order.fingerprint);
});

test('order on the no-specs route carries the archive draft section of validate-backfill-drafts and validates with its transfer directory', (t) => {
  const { root, transfer, inputFile, paths } = noSpecsProject(t);
  const result = run(['order', 'demo', '--implementer-paths-file', paths, '--drafts-input', inputFile, '--json', '--cwd', root]);
  assert.equal(result.status, 0, result.stdout);
  const { order: text } = JSON.parse(result.stdout);
  const order = readOrder(text);
  const section = spawnSync(process.execPath, [DRAFTS_TOOL, 'order', '--target', 'archive', '--input-file', inputFile], { encoding: 'utf8' });
  assert.equal(section.status, 0, section.stdout);
  assert.equal(order.drafts, section.stdout.replace(/\n$/, ''));
  assert.equal(order.transferDir, transfer);
  const again = plan(root, order.change, [...order.paths.flatMap((target) => ['--implementer-path', target]), '--drafts-dir', order.transferDir]);
  assert.equal(again.status, 0, JSON.stringify(again.json));
  assert.equal(again.json.plan_fingerprint, order.fingerprint);
});

test('order refuses as plan refuses, and a drafts input for another change or an empty path set is a tooling error', (t) => {
  const { root, transfer, inputFile, paths } = noSpecsProject(t);
  const refused = run(['order', 'missing', '--implementer-paths-file', paths, '--cwd', root]);
  assert.equal(refused.status, 1);
  assert.equal(JSON.parse(refused.stdout).reason, 'change-not-found');
  const other = outside(t, JSON.stringify({ ...JSON.parse(fs.readFileSync(inputFile, 'utf8')), change_name: 'other' }));
  const mismatch = run(['order', 'demo', '--implementer-paths-file', paths, '--drafts-input', other, '--cwd', root]);
  assert.equal(mismatch.status, 2);
  assert.match(JSON.parse(mismatch.stdout).error, /names change "other"/);
  const empty = run(['order', 'demo', '--implementer-paths-file', outside(t, '\n'), '--drafts-input', inputFile, '--cwd', root]);
  assert.equal(empty.status, 2);
  assert.match(JSON.parse(empty.stdout).error, /empty/);
  assert.equal(run(['order', 'demo', '--cwd', root]).status, 2, '--implementer-paths-file is required');
  assert.ok(fs.existsSync(transfer));
});

test('the order help examples run through the tool', (t) => {
  const { root, inputFile } = noSpecsProject(t);
  const examples = helpOf('order').examples;
  assert.equal(examples.length, 2);
  const pathsFile = path.join(root, 'implementer-paths.txt');
  for (const example of examples) {
    const args = example.split(' ').slice(2).map((token) => ({
      'my-change': 'demo',
      '/path/to/project': root,
      'implementer-paths.txt': outside(t, 'src/feature.js\n'),
      'archive-order-input.json': inputFile,
    }[token] ?? token));
    const result = run(args);
    if (!example.includes('--drafts-input')) {
      // Without the drafts the no-specs change does not exist yet: the plan refuses, as `plan` would.
      assert.equal(result.status, 1, `${example}: ${result.stdout}`);
      assert.equal(JSON.parse(result.stdout).reason, 'change-not-found');
      continue;
    }
    assert.equal(result.status, 0, `${example}: ${result.stdout}`);
    assert.equal(JSON.parse(result.stdout).ok, true);
  }
  assert.equal(fs.existsSync(pathsFile), false);
});

/** A temp repository whose HEAD carries `message`, with an optional commit-msg hook. */
function footerRepo(t, message, hook = null) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-footer-amend-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ['init', '-q']);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'Test']);
  put(root, 'file.txt', 'one\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', message]);
  if (hook) {
    const file = path.join(root, '.git', 'hooks', 'commit-msg');
    fs.writeFileSync(file, `#!/bin/sh\n${hook}\n`);
    fs.chmodSync(file, 0o755);
  }
  return root;
}

function amend(t, root, line = 'Closes owner/repo#12') {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sai-footer-out-')), 'message.txt');
  t.after(() => fs.rmSync(path.dirname(output), { recursive: true, force: true }));
  const result = run(['footer', '--commit', 'HEAD', '--closing-line', line, '--output', output, '--amend', '--json', '--cwd', root]);
  return { status: result.status, json: JSON.parse(result.stdout) };
}

const headOf = (root) => git(root, ['rev-parse', '--short', 'HEAD']).trim();
const messageOf = (root) => git(root, ['show', '-s', '--format=%B', 'HEAD']).replace(/\n+$/, '');

test('footer --amend leaves a present closing line unchanged', (t) => {
  const root = footerRepo(t, 'feat: archive\n\nCloses owner/repo#12');
  const before = headOf(root);
  const result = amend(t, root);
  assert.equal(result.status, 0);
  assert.equal(result.json.status, 'present');
  assert.equal(result.json.commit, before);
  assert.equal(headOf(root), before);
});

test('footer --amend amends a missing, moved, or additional closing line and re-checks the new HEAD', (t) => {
  const cases = [
    ['missing', 'feat: archive', 'feat: archive\n\nCloses owner/repo#12'],
    ['moved', 'feat: archive\n\nCloses owner/repo#12\n\nRetired capability: alpha', 'feat: archive\n\nRetired capability: alpha\n\nCloses owner/repo#12'],
    ['additional', 'feat: archive\n\nCloses other/repo#9', 'feat: archive\n\nCloses other/repo#9\n\nCloses owner/repo#12'],
  ];
  for (const [previous, message, expected] of cases) {
    const root = footerRepo(t, message);
    const before = headOf(root);
    put(root, 'file.txt', 'staged change\n');
    git(root, ['add', 'file.txt']);
    const result = amend(t, root);
    assert.equal(result.status, 0, JSON.stringify(result.json));
    assert.equal(result.json.ok, true);
    assert.equal(result.json.status, 'amended', previous);
    assert.equal(result.json.previous_status, previous);
    assert.equal(result.json.previous_commit, before);
    assert.equal(result.json.commit, headOf(root));
    assert.notEqual(result.json.commit, before);
    assert.equal(messageOf(root), expected);
    assert.match(git(root, ['diff', '--cached', '--name-only']), /file\.txt/, '--only keeps the staged change out of the amended commit');
  }
});

test('footer --amend fails and leaves the commit as it is when the amend fails', (t) => {
  const root = footerRepo(t, 'feat: archive', 'exit 1');
  const before = headOf(root);
  const result = amend(t, root);
  assert.equal(result.status, 1);
  assert.equal(result.json.ok, false);
  assert.equal(result.json.status, 'failed');
  assert.match(result.json.reason, /git commit --amend failed/);
  assert.equal(headOf(root), before);
  assert.equal(messageOf(root), 'feat: archive');
});

test('footer --amend fails when the re-check of the amended commit does not read present', (t) => {
  const root = footerRepo(t, 'feat: archive', 'printf "\\nSigned-off-by: Hook <hook@example.com>\\n" >> "$1"');
  const result = amend(t, root);
  assert.equal(result.status, 1);
  assert.equal(result.json.status, 'failed');
  assert.match(result.json.reason, /re-check of the amended commit reads moved/);
  assert.equal(result.json.commit, headOf(root));
});

test('footer --amend amends HEAD only', (t) => {
  const root = footerRepo(t, 'feat: first');
  put(root, 'file.txt', 'two\n');
  git(root, ['commit', '-q', '-am', 'feat: second']);
  const result = run(['footer', '--commit', 'HEAD~1', '--closing-line', 'Closes owner/repo#12', '--output', path.join(root, 'm.txt'), '--amend', '--json', '--cwd', root]);
  assert.equal(result.status, 2);
  assert.match(JSON.parse(result.stdout).error, /amends HEAD only/);
});
