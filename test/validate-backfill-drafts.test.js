'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { makeTempDir, removeInside } = require('../sai/tools/temp-root');
const transfer = require('../sai/tools/subagent-reports');
const { collect, validate, write, order, checkStructure, parseInputText, PLAIN_BANNER, INTENT_BANNER, OUT_OF_SCOPE, STRUCTURE_REASON, DELTA_REASON, DELTA_INCOMPLETE_REASON } = require('../sai/tools/validate-backfill-drafts');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const tool = path.resolve(__dirname, '../sai/tools/validate-backfill-drafts.js');
const requirement = (name, scenarios) => `### Requirement: ${name}\nThe system SHALL perform the requested behavior reliably.\n` + scenarios.map(name => `#### Scenario: ${name}\n- **WHEN** invoked\n- **THEN** the behavior works\n`).join('');
const original = requirement('Existing', ['One', 'Two']);
const main = body => `# Example Specification\n\n## Purpose\nDescribe the required behavior of the example capability.\n\n## Requirements\n${body}`;
const PROPOSAL_BODY = '## Why\nSupport the requested example behavior.\n\n## What Changes\n- Update example behavior.\n\n## Capabilities\n### New Capabilities\n- None\n### Modified Capabilities\n- cap: Example behavior.\n\n## Impact\nExample behavior only.\n' + `${OUT_OF_SCOPE}\n`;
const PROPOSAL = `${PLAIN_BANNER}\n\n${PROPOSAL_BODY}`;
function fixture(t, delta = `## MODIFIED Requirements\n${original}`) {
  const cwd = makeTempDir('opencode', 'draft-test-');
  const { dir } = transfer.open('opencode');
  const write = (relative, bytes) => {
    const file = path.join(cwd, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return file;
  };
  write('openspec/config.yaml', 'schema: sai-workflow\n');
  fs.cpSync(path.resolve(__dirname, '../openspec/schemas/sai-workflow'), path.join(cwd, 'openspec/schemas/sai-workflow'), { recursive: true });
  write('openspec/specs/cap/spec.md', main(original));
  const input = { change_name: 'example-change', transfer_dir: dir, draft_references: [] };
  const put = (relative, body) => {
    const ref = { ...transfer.put(dir, relative, Buffer.from(body)), destination: `openspec/changes/example-change/${relative}` };
    const index = input.draft_references.findIndex(item => item.destination === ref.destination);
    if (index < 0) input.draft_references.push(ref); else input.draft_references[index] = ref;
    return ref;
  };
  put('.openspec.yaml', 'schema: sai-workflow\ncreated: 2026-10-25\nbackfilled: true\n');
  put('proposal.md', PROPOSAL);
  put('specs/cap/spec.md', delta);
  const results = [];
  const run = () => { const result = validate(input, { cwd, harness: 'opencode' }); results.push(result); return result; };
  t.after(() => {
    for (const result of results) if (result.project_dir) removeInside('opencode', result.project_dir);
    transfer.close(dir);
    removeInside('opencode', cwd);
  });
  return { cwd, dir, input, write, put, run };
}
const cli = spawnSync('openspec', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' });
const real = { skip: cli.error || cli.status !== 0 ? 'OpenSpec CLI unavailable' : false };

for (const scenarios of [['One'], ['One', 'Renamed']]) {
  test(`real CLI rejects MODIFIED scenario loss: ${scenarios}`, real, t => {
    const f = fixture(t, `## MODIFIED Requirements\n${requirement('Existing', scenarios)}`);
    const before = fs.readFileSync(path.join(f.cwd, 'openspec/specs/cap/spec.md'));
    const result = f.run();
    assert.equal(result.ok, false, JSON.stringify(result));
    assert.equal(result.diagnostic.exit_code, 1);
    assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
    assert.deepEqual(fs.readFileSync(path.join(f.cwd, 'openspec/specs/cap/spec.md')), before);
  });
}
test('real CLI accepts reordered, changed, and additional scenarios', real, t => {
  const f = fixture(t, `## MODIFIED Requirements\n${requirement('Existing', ['Two', 'New', 'One']).replace('invoked', 'updated')}`);
  assert.equal(f.run().ok, true);
});
for (const name of ['Existing', 'Replacement']) {
  for (const scenarios of [['One'], ['One', 'Renamed']]) {
    test(`real CLI validates and archives replacement ${name}: ${scenarios}`, real, t => {
      const f = fixture(t, `## REMOVED Requirements\n### Requirement: Existing\n**Reason**: Replace behavior.\n**Migration**: Use the replacement.\n\n## ADDED Requirements\n${requirement(name, scenarios)}`);
      const result = f.run();
      assert.equal(result.ok, name === 'Replacement', JSON.stringify(result));
      // Archive is exercised only in the isolated validation project, never in the source.
      const archive = spawnSync('openspec', ['archive', 'example-change', '--yes', '--json'], { cwd: result.project_dir, encoding: 'utf8', shell: process.platform === 'win32' });
      assert.equal(archive.status === 0, name === 'Replacement', archive.stdout + archive.stderr);
      assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
    });
  }
}
test('all specifications retain relative paths, even capabilities omitted from drafts', real, t => {
  const f = fixture(t);
  f.write('openspec/specs/nested/untouched/spec.md', main(requirement('Untouched', ['Works'])));
  const result = f.run();
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(fs.readFileSync(path.join(result.project_dir, 'openspec/specs/nested/untouched/spec.md')), fs.readFileSync(path.join(f.cwd, 'openspec/specs/nested/untouched/spec.md')));
  assert.ok(fs.existsSync(path.join(result.project_dir, 'openspec/schemas/sai-workflow/schema.yaml')));
});
test('copied main specification prevents an omitted-baseline false preservation pass', real, t => {
  const f = fixture(t, `## MODIFIED Requirements\n${requirement('Existing', ['One'])}`);
  const result = f.run();
  assert.equal(result.ok, false);
  assert.deepEqual(fs.readFileSync(path.join(result.project_dir, 'openspec/specs/cap/spec.md')), fs.readFileSync(path.join(f.cwd, 'openspec/specs/cap/spec.md')));
});
test('unreadable, symbolic, or incomplete inputs fail without a repository write', t => {
  const f = fixture(t);
  fs.renameSync(path.join(f.cwd, 'openspec/specs/cap/spec.md'), path.join(f.cwd, 'saved-spec.md'));
  fs.mkdirSync(path.join(f.cwd, 'openspec/specs/cap/spec.md/child'), { recursive: true });
  assert.equal(f.run().ok, false);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
  f.input.draft_references.pop();
  assert.throws(() => collect(f.input, f.cwd), /Incomplete draft set/);
});
test('existing symbolic specification is rejected, not treated as absent', { skip: process.platform === 'win32' }, t => {
  const f = fixture(t);
  fs.renameSync(path.join(f.cwd, 'openspec/specs/cap/spec.md'), path.join(f.cwd, 'saved-spec.md'));
  fs.symlinkSync(path.join(f.cwd, 'saved-spec.md'), path.join(f.cwd, 'openspec/specs/cap/spec.md'));
  // collect directly: validate probes the CLI first, so its error would depend on the CLI being installed.
  assert.throws(() => collect(f.input, f.cwd), /Symbolic input/);
  assert.equal(f.run().ok, false);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
});
test('freshness binds drafts, references, specifications, configuration, and schemas', real, t => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.ok, true, JSON.stringify(result));
  const check = () => spawnSync(process.execPath, [tool, 'check', '--cwd', f.cwd, '--fingerprint', result.fingerprint], { input: JSON.stringify(f.input), encoding: 'utf8' });
  assert.equal(check().status, 0);
  for (const relative of ['openspec/specs/cap/spec.md', 'openspec/config.yaml', 'openspec/schemas/sai-workflow/schema.yaml']) {
    const file = path.join(f.cwd, relative), before = fs.readFileSync(file);
    fs.appendFileSync(file, '\n# changed\n');
    assert.equal(check().status, 1, relative);
    fs.writeFileSync(file, before);
  }
  f.put('specs/cap/spec.md', `## MODIFIED Requirements\n${requirement('Existing', ['One', 'Two', 'New'])}`);
  assert.equal(check().status, 1);
  assert.equal(f.run().ok, true);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
});
test('missing CLI retains diagnostics and leaves repository drafts absent', t => {
  const f = fixture(t);
  const result = spawnSync(process.execPath, [tool, 'validate', '--harness', 'opencode', '--cwd', f.cwd], { input: JSON.stringify(f.input), encoding: 'utf8', env: { ...process.env, PATH: f.dir } });
  const report = JSON.parse(result.stdout);
  t.after(() => { if (report.project_dir) removeInside('opencode', report.project_dir); });
  assert.equal(report.ok, false);
  assert.equal(report.reason, 'openspec-cli-unavailable');
  assert.equal(report.project_dir, undefined);
  // A missing binary is a spawn error on POSIX; on Windows the shell reports it on stderr with a nonzero exit.
  assert.ok(report.diagnostic.error || (report.diagnostic.exit_code !== 0 && report.diagnostic.stderr));
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
});
test('missing CLI reason wins over invalid drafts', t => {
  const f = fixture(t);
  f.input.draft_references.pop();
  const result = spawnSync(process.execPath, [tool, 'validate', '--harness', 'opencode', '--cwd', f.cwd], { input: JSON.stringify(f.input), encoding: 'utf8', env: { ...process.env, PATH: f.dir } });
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.reason, 'openspec-cli-unavailable');
});
test('a rejected or incomplete draft set carries no CLI-unavailable reason', real, t => {
  const f = fixture(t, `## MODIFIED Requirements
${requirement('Existing', ['One'])}`);
  const result = f.run();
  assert.equal(result.ok, false);
  assert.notEqual(result.reason, 'openspec-cli-unavailable');
});
test('zero-exit incomplete CLI output cannot authorize writing', { skip: process.platform === 'win32' }, t => {
  const f = fixture(t);
  const executable = path.join(f.dir, 'openspec');
  fs.writeFileSync(executable, '#!/bin/sh\nprintf "{}"\n', { mode: 0o700 });
  const result = spawnSync(process.execPath, [tool, 'validate', '--harness', 'opencode', '--cwd', f.cwd], { input: JSON.stringify(f.input), encoding: 'utf8', env: { ...process.env, PATH: f.dir } });
  const report = JSON.parse(result.stdout);
  t.after(() => { if (report.project_dir) removeInside('opencode', report.project_dir); });
  assert.equal(report.ok, false);
  assert.equal(report.diagnostic.exit_code, 0);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
});
test('both receivers escalate a missing CLI as force majeure and remove validation projects at accepted closure', () => {
  const policy = fs.readFileSync(path.resolve(__dirname, '../sai/policies/backfill-draft-validation.md'), 'utf8');
  assert.match(policy, /openspec-cli-unavailable/);
  assert.match(policy, /force majeure/);
  assert.match(policy, /temp-root.js remove/);
  for (const file of ['sai/commands/backfill/coordinator.md', 'sai/commands/explore/direct-build-coordinator.md']) {
    const text = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    // The force-majeure classification and the project removal are the policy's; both receivers load it.
    assert.match(text, /Fetch\?? `@sai\/policies\/backfill-draft-validation.md`/, file);
  }
  const card = fs.readFileSync(path.resolve(__dirname, '../sai/commands/backfill/coordinator.md'), 'utf8');
  assert.match(card, /reason `openspec-cli-unavailable`, from your own run or carried in a worker `failed` report from the worker's own run, is force majeure as `backfill-draft-validation\.md` says/);
  assert.match(card, /remove the validation projects as `backfill-draft-validation\.md` says/);
});
test('both receivers require CLI validation and accepted-input freshness', () => {
  for (const file of ['sai/commands/backfill/coordinator.md', 'sai/commands/explore/direct-build-coordinator.md']) {
    const text = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    assert.match(text, /Fetch\?? `@sai\/policies\/backfill-draft-validation.md`/);
    assert.match(text, /run its `write` with the accepted fingerprint|fingerprint `check` of `backfill-draft-validation\.md`/);
  }
  assert.match(fs.readFileSync(path.resolve(__dirname, '../sai/commands/backfill/steps/direct-build-execute.md'), 'utf8'), /failed freshness check, or any other failure before the\nfirst write writes nothing/);
});
function noSpecsSet(f) {
  f.put('.openspec.yaml', 'schema: sai-workflow\ncreated: 2026-10-25\nbackfilled: true\nskip_specs: true\n');
  f.input.draft_references = f.input.draft_references.filter(ref => !ref.destination.includes('/specs/'));
}
test('a draft set that declares skip_specs and carries no spec is complete and the real CLI accepts it', real, t => {
  const f = fixture(t);
  noSpecsSet(f);
  assert.equal(collect(f.input, f.cwd).files.some(([file]) => file.startsWith('openspec/changes/example-change/specs/')), false);
  const result = f.run();
  assert.equal(result.ok, true, JSON.stringify(result));
});
test('a draft set without skip_specs still needs a spec, and skip_specs with a spec is rejected', t => {
  const withoutSpec = fixture(t);
  withoutSpec.input.draft_references = withoutSpec.input.draft_references.filter(ref => !ref.destination.includes('/specs/'));
  assert.throws(() => collect(withoutSpec.input, withoutSpec.cwd), /Incomplete draft set/);
  const withSpec = fixture(t);
  withSpec.put('.openspec.yaml', 'schema: sai-workflow\ncreated: 2026-10-25\nbackfilled: true\nskip_specs: true\n');
  assert.throws(() => collect(withSpec.input, withSpec.cwd), /declares skip_specs carries no capability spec/);
});

const FINGERPRINT = 'a'.repeat(64);
function orderInput(f) {
  return { change_name: 'example-change', fingerprint: FINGERPRINT, draft_references: f.input.draft_references, prepared_references: [...f.input.draft_references], transfer_dir: f.dir };
}
test('order prints the closed execute order of the worker route from the accepted references', t => {
  const f = fixture(t);
  const text = order(orderInput(f));
  const refs = f.input.draft_references;
  assert.equal(text, ['--direct-build-execute', 'change_name: example-change', `fingerprint: ${FINGERPRINT}`, 'drafts:',
    ...refs.flatMap(ref => [`- path: ${ref.path}`, `  sha256: ${ref.sha256}`, `  destination: ${ref.destination}`])].join('\n'));
  assert.match(read('sai/commands/backfill/steps/direct-build-execute.md'), /--direct-build-execute\nchange_name: <name>\nfingerprint: <accepted validation fingerprint>\ndrafts:\n- path: <absolute transfer file>\n {2}sha256: <hex>\n {2}destination: /);
});
test('order produces nothing when the references differ from the latest prepared set or break the allow-list', t => {
  const f = fixture(t);
  const input = orderInput(f);
  const stale = f.input.draft_references.map(ref => ref.destination.endsWith('proposal.md') ? { ...ref, sha256: 'b'.repeat(64) } : ref);
  assert.throws(() => order({ ...input, prepared_references: stale }), /do not match the latest prepared set/);
  assert.doesNotThrow(() => order({ ...input, prepared_references: [...input.draft_references].reverse() }));
  assert.throws(() => order({ ...input, draft_references: input.draft_references.slice(1), prepared_references: input.draft_references.slice(1) }), /Incomplete draft set/);
  assert.throws(() => order({ ...input, draft_references: [...input.draft_references, { ...input.draft_references[0], destination: 'openspec/changes/example-change/design.md' }], prepared_references: input.draft_references }), /Invalid draft destination/);
  assert.throws(() => order({ ...input, draft_references: [...input.draft_references, input.draft_references[0]], prepared_references: input.draft_references }), /Duplicate draft destination/);
  assert.throws(() => order({ ...input, prepared_references: undefined }), /Expected the latest prepared_references/);
  assert.throws(() => order({ ...input, fingerprint: 'short' }), /fingerprint/);
  assert.throws(() => order(input, 'other'), /--target/);
});
test('order --target archive prints the draft section limited to the two no-specs drafts', t => {
  const f = fixture(t);
  noSpecsSet(f);
  const input = orderInput(f);
  const section = order({ ...input, prepared_references: undefined }, 'archive');
  assert.match(section, new RegExp(`^transfer_dir: ${f.dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\nfingerprint: ${FINGERPRINT}\ndrafts:\n- path: `));
  assert.equal((section.match(/^- path: /gm) || []).length, 2);
  assert.doesNotMatch(section, /--direct-build-execute/);
  const withSpec = fixture(t);
  assert.throws(() => order(orderInput(withSpec), 'archive'), /Invalid draft destination/);
  assert.throws(() => order({ ...input, transfer_dir: '/elsewhere' }, 'archive'), /transfer directory/);
  assert.throws(() => order({ ...input, transfer_dir: undefined }, 'archive'), /transfer directory/);
});
test('the order command line prints the raw order text, or a JSON error with exit 1', t => {
  const f = fixture(t);
  const inputFile = path.join(f.dir, 'order-input.json');
  fs.writeFileSync(inputFile, JSON.stringify(orderInput(f)));
  const good = spawnSync(process.execPath, [tool, 'order', '--input-file', inputFile], { encoding: 'utf8' });
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.ok(good.stdout.startsWith('--direct-build-execute\nchange_name: example-change\n'));
  fs.writeFileSync(inputFile, JSON.stringify({ ...orderInput(f), fingerprint: 'bad' }));
  const bad = spawnSync(process.execPath, [tool, 'order', '--input-file', inputFile], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout).ok, false);
});
test('the command line reads --flag=value and flags placed before the sub-command, as its usage guard accepts', t => {
  const f = fixture(t);
  const file = f.write('order-input.json', JSON.stringify(orderInput(f)));
  const expected = `${order(orderInput(f))}\n`;
  for (const args of [['order', `--target=backfill`, `--input-file=${file}`], ['--target', 'backfill', 'order', '--input-file', file]]) {
    const result = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.stdout, expected);
  }
  assert.equal(spawnSync(process.execPath, [tool, 'order', '--target=nope', `--input-file=${file}`], { encoding: 'utf8' }).status, 2);
});

// Canonical form of .openspec.yaml (instructions § 6a) and proposal.md (§ 6b), checked after the CLI probe.
const PREFIX = 'openspec/changes/example-change/';
const THREE_KEY = 'schema: sai-workflow\ncreated: 2026-10-25\nbackfilled: true\n';
const FOUR_KEY = `${THREE_KEY}prior_intent: true\n`;
const codes = (metadata, proposal, specs = true) => checkStructure('example-change', [
  [`${PREFIX}.openspec.yaml`, Buffer.from(metadata)], [`${PREFIX}proposal.md`, Buffer.from(proposal)],
  ...(specs ? [[`${PREFIX}specs/cap/spec.md`, Buffer.from('')]] : []),
]).map(issue => issue.code);
test('the canonical three-key and four-key forms pass, each with its own banner and both optional origins', () => {
  assert.deepEqual(codes(THREE_KEY, PROPOSAL), []);
  assert.deepEqual(codes(FOUR_KEY, `${INTENT_BANNER}\n\n${PROPOSAL_BODY}`), []);
  const origins = 'backlog_origin: https://github.com/owner/repo/issues/7\nexplore_origin: [ses_abc, 805971e2-a1f0-4587-9672-97ffc6bb9d39]\n';
  assert.deepEqual(codes(THREE_KEY + origins, PROPOSAL), []);
  assert.deepEqual(codes(`${FOUR_KEY}${origins}skip_specs: true\n`, `${INTENT_BANNER}\n\n${PROPOSAL_BODY}`, false), []);
});
test('a key outside the canonical form, a missing or duplicate key, and a wrong value are rejected', () => {
  assert.deepEqual(codes(`${THREE_KEY}backfilled_at: 2026-10-25\n`, PROPOSAL), ['METADATA_KEY_UNKNOWN']);
  assert.deepEqual(codes('schema: sai-workflow\nbackfilled: true\n', PROPOSAL), ['METADATA_KEY_MISSING']);
  assert.deepEqual(codes(`${THREE_KEY}schema: sai-workflow\n`, PROPOSAL), ['METADATA_KEY_DUPLICATE']);
  assert.deepEqual(codes(THREE_KEY.replace('backfilled: true', 'backfilled: yes'), PROPOSAL), ['METADATA_VALUE_INVALID']);
  assert.deepEqual(codes(`${THREE_KEY}# comment\n`, PROPOSAL), ['METADATA_LINE_INVALID']);
  assert.deepEqual(codes(`${THREE_KEY}backlog_origin: https://example.com/x\n`, PROPOSAL), ['METADATA_BACKLOG_ORIGIN_INVALID']);
  assert.deepEqual(codes(`${THREE_KEY}explore_origin: [not-a-session]\n`, PROPOSAL), ['METADATA_EXPLORE_ORIGIN_INVALID']);
});
test('created must be a real date only in YYYY-MM-DD form', () => {
  for (const created of ['2026-10-25T10:00:00Z', '2026-10-25 10:00', '25-10-2026', '2026-02-30', '"2026-10-25"']) {
    assert.deepEqual(codes(THREE_KEY.replace('2026-10-25', created), PROPOSAL), ['METADATA_CREATED_INVALID'], created);
  }
});
test('the proposal needs its exact banner, the required headings once and in order, and the closing Out-of-scope line', () => {
  assert.deepEqual(codes(THREE_KEY, PROPOSAL_BODY), ['PROPOSAL_BANNER_MISSING']);
  assert.deepEqual(codes(THREE_KEY, `${INTENT_BANNER}\n\n${PROPOSAL_BODY}`), ['PROPOSAL_BANNER_MISMATCH']);
  assert.deepEqual(codes(FOUR_KEY, PROPOSAL), ['PROPOSAL_BANNER_MISMATCH']);
  const swapped = PROPOSAL.replace('## Why\nSupport the requested example behavior.\n\n## What Changes\n- Update example behavior.\n', '## What Changes\n- Update example behavior.\n\n## Why\nSupport the requested example behavior.\n');
  assert.deepEqual(codes(THREE_KEY, swapped), ['PROPOSAL_HEADINGS_MISORDERED']);
  assert.deepEqual(codes(THREE_KEY, PROPOSAL.replace('### New Capabilities\n', '')), ['PROPOSAL_HEADING_MISSING']);
  assert.deepEqual(codes(THREE_KEY, `${PROPOSAL}\n## Why\nAgain.\n`), ['PROPOSAL_HEADING_DUPLICATE']);
  assert.deepEqual(codes(THREE_KEY, PROPOSAL.replace(`${OUT_OF_SCOPE}\n`, '')), ['PROPOSAL_OUT_OF_SCOPE_MISSING']);
  assert.deepEqual(codes(THREE_KEY, PROPOSAL.replace(`${OUT_OF_SCOPE}\n`, `${OUT_OF_SCOPE}\nMore impact.\n`)), ['PROPOSAL_OUT_OF_SCOPE_MISSING']);
  // A later section closes Impact; a heading inside a code fence is not a heading.
  assert.deepEqual(codes(THREE_KEY, `${PROPOSAL}\n## Request Additional Notes\n\n\`\`\`\n## Why\n\`\`\`\n`), []);
});
test('the canonical banner and Out-of-scope texts live in the validator alone and match the no-specs composer', () => {
  // The instructions point to `validate --help` for the literals instead of copying them.
  const instructions = read('sai/commands/backfill/instructions.md');
  for (const text of [PLAIN_BANNER, INTENT_BANNER, OUT_OF_SCOPE]) assert.ok(!instructions.includes(text), text);
  assert.match(instructions, /`node <tool-path> validate --help` \(`validate-backfill-drafts\.js`/);
  const noSpecs = require('../sai/tools/backfill-no-specs');
  assert.equal(noSpecs.BANNER, INTENT_BANNER);
  assert.equal(noSpecs.OUT_OF_SCOPE, OUT_OF_SCOPE);
});
test('validate reports a canonical-form failure with its reason and issues, before any validation project', t => {
  const f = fixture(t);
  f.put('.openspec.yaml', `${THREE_KEY}extra: true\n`);
  f.put('proposal.md', PROPOSAL_BODY);
  const result = f.run();
  if (result.reason === 'openspec-cli-unavailable') return t.skip('OpenSpec CLI unavailable');
  assert.equal(result.ok, false);
  assert.equal(result.reason, STRUCTURE_REASON);
  assert.equal(result.project_dir, undefined);
  assert.deepEqual(result.issues.map(issue => [issue.destination, issue.code]), [
    [`${PREFIX}.openspec.yaml`, 'METADATA_KEY_UNKNOWN'], [`${PREFIX}proposal.md`, 'PROPOSAL_BANNER_MISSING']]);
});
test('validate reports skip_specs on a set with specs as a canonical-form issue', t => {
  const f = fixture(t);
  f.put('.openspec.yaml', `${THREE_KEY}skip_specs: true\n`);
  const result = f.run();
  if (result.reason === 'openspec-cli-unavailable') return t.skip('OpenSpec CLI unavailable');
  assert.equal(result.reason, STRUCTURE_REASON);
  assert.deepEqual(result.issues.map(issue => issue.code), ['METADATA_SKIP_SPECS_WITH_SPECS']);
});
test('missing CLI reason wins over a canonical-form failure', t => {
  const f = fixture(t);
  f.put('.openspec.yaml', `${THREE_KEY}extra: true\n`);
  f.put('proposal.md', PROPOSAL_BODY);
  const result = spawnSync(process.execPath, [tool, 'validate', '--harness', 'opencode', '--cwd', f.cwd], { input: JSON.stringify(f.input), encoding: 'utf8', env: { ...process.env, PATH: f.dir } });
  const report = JSON.parse(result.stdout);
  assert.equal(result.status, 1);
  assert.equal(report.reason, 'openspec-cli-unavailable');
  assert.equal(report.issues, undefined);
});
test('the drafts of the validate help example pass the real tool', real, t => {
  const help = JSON.parse(spawnSync(process.execPath, [tool, 'validate', '--help'], { encoding: 'utf8' }).stdout);
  const example = label => {
    const note = help.notes.find(line => line.startsWith(label));
    assert.ok(note, label);
    return `${note.slice(note.indexOf('\n') + 1)}\n`;
  };
  const f = fixture(t);
  f.put('.openspec.yaml', example('Example .openspec.yaml'));
  f.put('proposal.md', example('Example proposal.md'));
  const result = f.run();
  assert.equal(result.ok, true, JSON.stringify(result));
});

test('validate reports a misclassified header with the checker report, before the CLI and without a repository write', real, t => {
  const f = fixture(t, `## ADDED Requirements\n${original}`);
  const result = f.run();
  assert.equal(result.ok, false);
  assert.equal(result.reason, DELTA_REASON);
  assert.equal(result.diagnostic.exit_code, 1);
  assert.equal(JSON.parse(result.diagnostic.stdout).violations[0].problem, 'ADDED_DUPLICATE');
  assert.ok(result.project_dir);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
});
test('validate reports a MODIFIED scenario loss as a delta-header failure', real, t => {
  const f = fixture(t, `## MODIFIED Requirements\n${requirement('Existing', ['One'])}`);
  const result = f.run();
  assert.equal(result.reason, DELTA_REASON);
  assert.equal(JSON.parse(result.diagnostic.stdout).violations[0].problem, 'MODIFIED_SCENARIO_MISSING');
});
test('a comparison that cannot complete is a tooling failure distinct from a draft failure', real, t => {
  const f = fixture(t, '## MODIFIED Requirements\n### Requirement: Existing\nThe system SHALL perform the requested behavior reliably.\n');
  const result = f.run();
  assert.equal(result.ok, false);
  assert.equal(result.reason, DELTA_INCOMPLETE_REASON);
  assert.equal(result.diagnostic.exit_code, 2);
});
test('validate skips the delta-header comparison for a no-specs set', real, t => {
  const f = fixture(t);
  noSpecsSet(f);
  // A stray spec file left in the transfer directory is not part of the set and is never compared.
  transfer.put(f.dir, 'specs/cap/spec.md', Buffer.from(`## ADDED Requirements\n${original}`));
  const result = f.run();
  assert.equal(result.ok, true, JSON.stringify(result));
});
test('missing CLI reason wins over a delta-header failure', t => {
  const f = fixture(t, `## ADDED Requirements\n${original}`);
  const result = spawnSync(process.execPath, [tool, 'validate', '--harness', 'opencode', '--cwd', f.cwd], { input: JSON.stringify(f.input), encoding: 'utf8', env: { ...process.env, PATH: f.dir } });
  assert.equal(JSON.parse(result.stdout).reason, 'openspec-cli-unavailable');
});
test('the validate help states both POST-HOC RECORD blockquotes, the date-only created key, the heading order, and the Out-of-scope line', () => {
  const notes = JSON.parse(spawnSync(process.execPath, [tool, 'validate', '--help'], { encoding: 'utf8' }).stdout).notes.join('\n');
  for (const text of [PLAIN_BANNER, INTENT_BANNER, OUT_OF_SCOPE, 'created: <YYYY-MM-DD> date only', '## Why, ## What Changes, ## Capabilities, ### New Capabilities, ### Modified Capabilities, ## Impact', 'three-key form', 'four-key form', DELTA_REASON, DELTA_INCOMPLETE_REASON]) assert.ok(notes.includes(text), text);
});

const FINGERPRINT_ZERO = '0'.repeat(64);
test('write materializes every validated draft byte-for-byte and prints the written destinations', real, t => {
  const f = fixture(t);
  const validated = f.run();
  assert.equal(validated.ok, true, JSON.stringify(validated));
  const result = write(f.input, { cwd: f.cwd, fingerprint: validated.fingerprint });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.written, f.input.draft_references.map(ref => ref.destination));
  for (const ref of f.input.draft_references) assert.deepEqual(fs.readFileSync(path.join(f.cwd, ref.destination)), fs.readFileSync(ref.path));
});
test('write checks the fingerprint, every reference, and every destination before its first write', t => {
  const f = fixture(t);
  const { fingerprint } = collect(f.input, f.cwd);
  assert.deepEqual(write(f.input, { cwd: f.cwd, fingerprint: FINGERPRINT_ZERO }).written, []);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
  // A destination that is a directory fails the preflight: the drafts listed before it are not written either.
  fs.mkdirSync(path.join(f.cwd, 'openspec/changes/example-change/specs/cap/spec.md'), { recursive: true });
  const blocked = write(f.input, { cwd: f.cwd, fingerprint });
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.written, []);
  assert.match(blocked.error, /not a regular file/);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes/example-change/.openspec.yaml')), false);
  fs.rmSync(path.join(f.cwd, 'openspec/changes'), { recursive: true });
  // A changed transfer file fails the reference verification before any write.
  fs.writeFileSync(f.input.draft_references[0].path, 'changed\n');
  const tampered = write(f.input, { cwd: f.cwd, fingerprint });
  assert.equal(tampered.ok, false);
  assert.deepEqual(tampered.written, []);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
});
test('a file where a parent directory belongs fails the destination check before any write', t => {
  const f = fixture(t);
  f.write('openspec/changes/example-change/specs', 'not a directory\n');
  const result = write(f.input, { cwd: f.cwd, fingerprint: collect(f.input, f.cwd).fingerprint });
  assert.equal(result.ok, false);
  assert.deepEqual(result.written, []);
  assert.equal(result.unwritten, undefined);
  assert.match(result.error, /not a directory/);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes/example-change/proposal.md')), false);
});
const unwritable = { skip: process.platform === 'win32' || process.getuid?.() === 0 ? 'permissions are not enforced here' : false };
test('a failure mid-write names the written and the unwritten destinations', unwritable, t => {
  const f = fixture(t);
  // A directory the tool cannot write into passes the destination check and fails at the write itself.
  const locked = path.join(f.cwd, 'openspec/changes/example-change/specs/cap');
  fs.mkdirSync(locked, { recursive: true });
  fs.chmodSync(locked, 0o500);
  // The fixture's own cleanup runs first and can remove the empty directory; restore the mode only when it remains.
  t.after(() => { if (fs.existsSync(locked)) fs.chmodSync(locked, 0o700); });
  const result = write(f.input, { cwd: f.cwd, fingerprint: collect(f.input, f.cwd).fingerprint });
  assert.equal(result.ok, false);
  assert.deepEqual(result.written, ['openspec/changes/example-change/.openspec.yaml', 'openspec/changes/example-change/proposal.md']);
  assert.deepEqual(result.unwritten, ['openspec/changes/example-change/specs/cap/spec.md']);
});
test('the write help example input passes the real tool on a validated set', real, t => {
  const help = JSON.parse(spawnSync(process.execPath, [tool, 'write', '--help'], { encoding: 'utf8' }).stdout);
  const example = parseInputText(help.content[0].text);
  assert.deepEqual(Object.keys(example).sort(), ['change_name', 'draft_references', 'transfer_dir']);
  const f = fixture(t);
  const validated = f.run();
  const input = path.join(f.dir, 'draft-set.json');
  fs.writeFileSync(input, JSON.stringify(f.input));
  const args = help.examples[0].split(' ').slice(2)
    .map(arg => (arg === 'draft-set.json' ? input : arg === '/path/to/project' ? f.cwd : arg.length === 64 ? validated.fingerprint : arg));
  const result = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual(JSON.parse(result.stdout).written, f.input.draft_references.map(ref => ref.destination));
});
test('write --only checks the complete set and writes only the named corrected drafts', t => {
  const f = fixture(t);
  const { fingerprint } = collect(f.input, f.cwd);
  const proposal = 'openspec/changes/example-change/proposal.md';
  assert.equal(write(f.input, { cwd: f.cwd, fingerprint, only: ['openspec/changes/example-change/other.md'] }).ok, false);
  assert.equal(fs.existsSync(path.join(f.cwd, 'openspec/changes')), false);
  const result = write(f.input, { cwd: f.cwd, fingerprint, only: [proposal] });
  assert.deepEqual(result.written, [proposal]);
  assert.deepEqual(fs.readdirSync(path.join(f.cwd, 'openspec/changes/example-change')), ['proposal.md']);
  const cli = spawnSync(process.execPath, [tool, 'write', '--fingerprint', FINGERPRINT_ZERO, '--only', proposal, '--cwd', f.cwd], { input: JSON.stringify(f.input), encoding: 'utf8' });
  assert.equal(cli.status, 1);
  assert.deepEqual(JSON.parse(cli.stdout).written, []);
});
