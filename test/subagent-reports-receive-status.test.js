'use strict';

// `subagent-reports.js receive` from the command line and the one-shot `status` activity line. The library behaviour of
// `put`, `receive`, and `watch` is covered in test/subagent-protocol-tools.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOL = path.join(__dirname, '..', 'sai', 'tools', 'subagent-reports.js');
const transfer = require(TOOL);

const GOOD = 'status: completed\nsummary: Step done.\nchanged_files: []\ntest_command: node --test\nnotes: ""\n';
const BROKEN = 'status: completed\nsummary: Step done.\nchanged_files: []\nbogus: 1\n';

function cli(args) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
  return { status: result.status, json: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
}

function withDir(body) {
  const { dir } = transfer.open('claude');
  try {
    return body(dir);
  } finally {
    transfer.close(dir);
  }
}

test('receive runs from the command line: exit 0 for an accepted report, 1 for an invalid or missing one, 2 without --command', () => {
  withDir(dir => {
    fs.writeFileSync(path.join(dir, 'implement-1.json'), GOOD);
    fs.writeFileSync(path.join(dir, 'implement-2.json'), BROKEN);
    const accepted = cli(['receive', '--dir', dir, '--path', 'implement-1.json', '--command', 'implement']);
    assert.equal(accepted.status, 0);
    assert.equal(accepted.json.outcome, 'accepted');
    assert.equal(accepted.json.kind, 'terminal');
    assert.equal(accepted.json.validation.payload.summary, 'Step done.');
    const invalid = cli(['receive', '--dir', dir, '--path', 'implement-2.json', '--command', 'implement']);
    assert.equal(invalid.status, 1);
    assert.equal(invalid.json.outcome, 'report-invalid');
    const missing = cli(['receive', '--dir', dir, '--path', 'implement-3.json', '--command', 'implement']);
    assert.equal(missing.status, 1);
    assert.equal(missing.json.outcome, 'report-invalid');
    assert.equal(cli(['receive', '--dir', dir, '--path', 'implement-1.json']).status, 2);
    assert.equal(cli(['receive', '--dir', dir, '--path', 'implement-1.json', '--command', 'implement', '--sha256', 'a'.repeat(64)]).status, 2,
      'the retired --sha256 flag is a usage error');
  });
});

test('status prints the newest activity under the directory, nested helper directories included, with the role in its line', () => {
  withDir(dir => {
    assert.equal(transfer.status(dir, { role: 'design' }).line, 'design worker: no activity recorded yet');
    const helper = transfer.open(null, { parent: dir }).dir;
    fs.writeFileSync(path.join(helper, 'explorer-1.md'), 'found');
    const answer = transfer.status(dir, { role: 'design', now: () => Date.now() + 5000 });
    assert.equal(answer.state, 'live');
    assert.equal(answer.active, true);
    assert.match(answer.line, /^design worker: active, last activity \d+s ago in .*explorer-1\.md$/);
    const later = transfer.status(dir, { role: 'design', since: Date.now() + 60000 });
    assert.equal(later.active, false);
    assert.match(later.line, /^design worker: no activity since its message was sent at /);
  });
});

test('status answers gone for a disposed directory and refuses a bad time', () => {
  const { dir } = transfer.open('claude');
  transfer.close(dir);
  const gone = transfer.status(dir, { role: 'review' });
  assert.equal(gone.state, 'gone');
  assert.match(gone.line, /^review worker: /);
  withDir(live => {
    const bad = cli(['status', '--dir', live, '--since', 'yesterday']);
    assert.equal(bad.status, 2);
  });
});

test('receive keeps ok, kind, and outcome once, at the top of the reply, and the validation keeps the payload and its errors', () => {
  withDir(dir => {
    fs.writeFileSync(path.join(dir, 'implement-1.json'), GOOD);
    fs.writeFileSync(path.join(dir, 'implement-2.json'), BROKEN);
    const accepted = cli(['receive', '--dir', dir, '--path', 'implement-1.json', '--command', 'implement']).json;
    assert.deepEqual([accepted.ok, accepted.kind, accepted.outcome], [true, 'terminal', 'accepted']);
    for (const repeated of ['ok', 'kind', 'outcome']) assert.equal(Object.hasOwn(accepted.validation, repeated), false, `validation has no ${repeated}`);
    assert.equal(accepted.validation.payload.summary, 'Step done.');
    const invalid = cli(['receive', '--dir', dir, '--path', 'implement-2.json', '--command', 'implement']).json;
    assert.deepEqual([invalid.ok, invalid.outcome], [false, 'report-invalid']);
    assert.ok(invalid.validation.errors.length >= 1);
    for (const repeated of ['ok', 'kind', 'outcome']) assert.equal(Object.hasOwn(invalid.validation, repeated), false, `validation has no ${repeated}`);
  });
});

const HEX = 'a'.repeat(64);
const RECEIPT = { check: 'unit-tests', key_fingerprint: HEX, binding: HEX, output_digest: HEX, outcome: 'passed', exit_code: 0 };
const BASE = { status: 'completed', summary: 'Done.', changed_files: [] };
const PLANNING = { ...BASE, step_ids: [], warnings: [], notes: '' };
const PRODUCERS = {
  spec: { ...PLANNING, research_files: [] },
  design: PLANNING,
  implement: { ...BASE, test_command: 'node --test', notes: '' },
  expert: { ...BASE, findings: [] },
};

/** Save `report` and receive it from the command line; it must be accepted, so an absent key is never the answer of a refusal. */
function receiveAccepted(dir, name, command, report) {
  fs.writeFileSync(path.join(dir, name), JSON.stringify(report));
  const { status, json } = cli(['receive', '--dir', dir, '--path', name, '--command', command]);
  assert.equal(json.outcome, 'accepted', JSON.stringify(json.validation.errors));
  assert.equal(status, 0);
  return json;
}

for (const [command, report] of Object.entries(PRODUCERS)) {
  test(`receive marks a completed ${command} report without receipts, and none that carries one`, () => {
    withDir(dir => {
      assert.equal(receiveAccepted(dir, 'missing.json', command, report).receipts, 'absent');
      assert.equal(receiveAccepted(dir, 'empty.json', command, { ...report, verification_receipts: [] }).receipts, 'absent');
      const carried = receiveAccepted(dir, 'carried.json', command, { ...report, verification_receipts: [RECEIPT] });
      assert.equal(Object.hasOwn(carried, 'receipts'), false);
    });
  });
}

test('receive reads the receipts of a report above the summary threshold before the summary drops them', () => {
  withDir(dir => {
    const long = { ...PRODUCERS.spec, notes: 'n'.repeat(9000) };
    const carried = receiveAccepted(dir, 'carried.json', 'spec', { ...long, verification_receipts: [RECEIPT] });
    assert.ok(carried.validation.summarized.omitted.some(({ field }) => field === 'verification_receipts'));
    assert.equal(Object.hasOwn(carried, 'receipts'), false);
    assert.equal(receiveAccepted(dir, 'missing.json', 'spec', long).receipts, 'absent');
  });
});

test('receive marks no report that is not completed, and none of another command', () => {
  withDir(dir => {
    const others = [
      ['spec', { event: 'progress', step_ids: ['spec-intake'], changed_files: [] }],
      ['spec', { ...BASE, status: 'needs_input', question: 'Which one?', options: [{ label: 'A', value: 'a' }] }],
      ['spec', { ...BASE, status: 'failed' }],
      ['spec', { ...BASE, status: 'cancelled' }],
      ['review', { ...BASE, review_path: 'review.md', counts: { critical: 0, high: 0, medium: 0, low: 0, questions: 0 } }],
    ];
    for (const [index, [command, report]] of others.entries()) {
      const answer = receiveAccepted(dir, `other-${index}.json`, command, report);
      assert.equal(Object.hasOwn(answer, 'receipts'), false, JSON.stringify(report));
    }
  });
});
