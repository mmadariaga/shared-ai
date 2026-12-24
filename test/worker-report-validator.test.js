'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'worker-report-validator.js');

const RECEIVED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;

function tool(stdinData, args, cwd = REPO_ROOT) {
  const result = spawnSync(process.execPath, [TOOL, ...args], {
    cwd,
    input: stdinData,
    encoding: 'utf8',
  });
  let payload = null;
  if (result.stdout.trim() && args.includes('--json')) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (err) {
      assert.fail(`tool stdout was not valid JSON: ${result.stdout}`);
    }
  }
  return { status: result.status, payload, stdout: result.stdout, stderr: result.stderr };
}

function assertValidSidecar(result, kind) {
  assert.equal(result.status, 0);
  assert.equal(result.payload.ok, true);
  assert.equal(result.payload.errors.length, 0);
  assert.equal(result.payload.kind, kind);
  // contains assert: received_at is the first key and well-formed; ignore exact value (non-deterministic)
  assert.equal(Object.keys(result.payload)[0], 'received_at');
  assert.match(result.payload.received_at, RECEIVED_AT_PATTERN);
  assert.ok(!('validated_at' in result.payload));
}

function assertInvalidNoSidecar(result) {
  assert.equal(result.status, 1);
  assert.equal(result.payload.ok, false);
  assert.ok(result.payload.errors.length > 0);
  assert.equal(Object.keys(result.payload)[0], 'received_at', 'invalid response carries received_at first');
  assert.match(result.payload.received_at, RECEIVED_AT_PATTERN);
  assert.ok(!('validated_at' in result.payload));
}

test('validate terminal payload - completed (valid)', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed successfully',
    changed_files: ['file1.js', 'file2.js'],
    resolved_change_name: 'test-change',
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertValidSidecar(result, 'terminal');
});

test('validate terminal payload - needs_input (valid)', () => {
  const payload = {
    status: 'needs_input',
    summary: 'Awaiting user input',
    changed_files: [],
    question: 'What is your choice?',
    options: [
      { label: 'Option A', value: 'a' },
      { label: 'Option B', value: 'b' },
    ],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertValidSidecar(result, 'terminal');
});

test('an unresolved-gap question validates as an ordinary input', () => {
  const payload = { status: 'needs_input', summary: 'Question', changed_files: [],
    resolved_change_name: 'example-change',
    question: 'Step 2 needs the error-handling convention; the explorer found none. Which one applies?',
    options: [{ label: 'Result type', value: 'result' }, { label: 'Exceptions', value: 'exceptions' }] };
  assertValidSidecar(tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']), 'terminal');
});

test('validate terminal payload - failed with failure_class (valid)', () => {
  const payload = {
    status: 'failed',
    summary: 'Task failed',
    changed_files: [],
    resolved_change_name: 'test-change',
    failure_class: 'validation-failed',
    unrecoverable: false,
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertValidSidecar(result, 'terminal');
});

test('validate terminal payload - missing status field', () => {
  const payload = {
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('status is missing')));
});

test('validate terminal payload - invalid status value', () => {
  const payload = {
    status: 'invalid-status',
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('status must be one of')));
});

test('valid terminal payload response carries received_at without rewriting payload', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertValidSidecar(result, 'terminal');
  // decision stays deterministic: ok true, no errors; presentation carries time
  assert.deepEqual(result.payload.errors, []);
});

test('invalid terminal payload response still carries received_at', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    // changed_files missing -> invalid
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
});

test('an unknown key is rejected, whatever its value', () => {
  for (const legacy of ['2026-09-12T14:30:15+02:00', '2026-09-12T14:30:15Z']) {
    const payload = { status: 'completed', summary: 'Task completed', changed_files: [], legacy_time: legacy };
    const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
    assertInvalidNoSidecar(result);
    assert.ok(result.payload.errors.some((e) => e.includes('legacy_time is not a field of a direct-build report')));
  }
});

test('validate terminal payload - missing summary field', () => {
  const payload = {
    status: 'completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('summary is missing')));
});

test('validate terminal payload - missing changed_files field', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('changed_files is missing')));
});

test('validate terminal payload - needs_input missing question', () => {
  const payload = {
    status: 'needs_input',
    summary: 'Awaiting input',
    changed_files: [],
    options: [{ label: 'A', value: 'a' }],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('question is missing')));
});

test('validate terminal payload - needs_input missing options', () => {
  const payload = {
    status: 'needs_input',
    summary: 'Awaiting input',
    changed_files: [],
    question: 'Choose one',
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('options is missing')));
});

test('validate terminal payload - failed post-resolution missing failure_class', () => {
  const payload = {
    status: 'failed',
    summary: 'Task failed',
    changed_files: [],
    resolved_change_name: 'test-change',
    unrecoverable: false,
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('failure_class is missing')));
});

test('validate terminal payload - invalid failure_class', () => {
  const payload = {
    status: 'failed',
    summary: 'Task failed',
    changed_files: [],
    resolved_change_name: 'test-change',
    failure_class: 'unknown-failure',
    unrecoverable: false,
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('failure_class must be one of')));
});

test('validate progress payload (valid)', () => {
  const payload = {
    event: 'progress',
    step_ids: ['step1', 'step2'],
    changed_files: ['file1.js'],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'progress', '--json']);
  assertValidSidecar(result, 'progress');
});

test('validate progress payload - missing step_ids', () => {
  const payload = {
    event: 'progress',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'progress', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('step_ids is missing')));
});

test('validate without --kind reads the kind from the content, and a terminal report then needs --command', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--json']);
  assert.equal(result.status, 1);
  assert.equal(result.payload.kind, 'terminal');
  assert.ok(result.payload.errors.some((e) => e.startsWith('a terminal report needs --command <name>, one of [spec, design, implement, ')));
  const both = tool(JSON.stringify({ ...payload, event: 'progress', step_ids: ['1'] }), ['validate', '--command', 'implement', '--json']);
  assert.equal(both.status, 1, 'a payload with both kinds is invalid');
});

test('validate with invalid --kind value', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'invalid-kind', '--json']);
  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes('invalid --kind value'));
});

test('validate with malformed JSON input', () => {
  const result = tool('{ invalid json }', ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assert.equal(result.status, 1);
  assert.equal(result.payload.ok, false);
  assert.ok(result.payload.errors.some((e) => e.includes('invalid payload on stdin')));
  assert.ok(!('validated_at' in result.payload));
  assert.equal(Object.keys(result.payload)[0], 'received_at');
});

test('validate with non-object JSON input', () => {
  const result = tool('"just a string"', ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assert.equal(result.status, 1);
  assert.equal(result.payload.ok, false);
  assert.ok(result.payload.errors.some((e) => e.includes('must be a mapping')));
});

test('validate with help flag', () => {
  const result = tool('', ['--help']);
  assert.equal(result.status, 0);
  assert.ok(result.stdout.includes('Usage:'));
  assert.ok(result.stdout.includes('validate'));
});

test('--help with --command prints only that command\'s role row and a content example that validates', () => {
  const validator = require('../sai/tools/worker-report-validator.js');
  const commands = Object.keys(validator.COMMAND_FIELDS);
  for (const command of commands) {
    const result = tool('', ['validate', '--help', '--command', command]);
    assert.equal(result.status, 0, command);
    const rows = result.stdout.split('\n').filter((line) => /^  [a-z-]+: /.test(line)).map((line) => line.trim().split(':')[0]);
    assert.deepEqual(rows, [command], `${command}: the role rows`);
    assert.match(result.stdout, /^Schema\. A terminal report: /m, `${command}: the schema head`);
    const blocks = result.stdout.split('Content examples:\n')[1].split('\n\n');
    assert.equal(blocks.length, 1, `${command}: one content example`);
    const [invocation, ...body] = blocks[0].split('\n');
    assert.match(invocation, new RegExp(`--command ${command} `), command);
    const text = body.map((line) => line.slice(4)).join('\n');
    const verdict = validator.validateText(text, 'terminal', { command });
    assert.deepEqual(verdict.errors, [], `${command}: the example validates`);
    assert.equal(verdict.ok, true, command);
  }
});

test('the implement filtered help shows a plan RED report with plan_tests and modified_tests', () => {
  const result = tool('', ['validate', '--help', '--command', 'implement']);
  const text = result.stdout.split('Content examples:\n')[1].split('\n').slice(1).map((line) => line.slice(4)).join('\n');
  const payload = JSON.parse(text);
  assert.ok(Array.isArray(payload.plan_tests) && payload.plan_tests[0].tests.length > 0);
  assert.equal(typeof payload.plan_tests[0].tests[0].regression_guard, 'boolean');
  assert.ok(Array.isArray(payload.modified_tests) && payload.modified_tests[0].reason);
  assert.equal(payload.test_command, payload.plan_tests[0].test_command);
  assert.match(result.stdout, /never chains several test runs with && in one command/);
});

test('--help with an unknown --command is a usage error', () => {
  const result = tool('', ['validate', '--help', '--command', 'nope']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /invalid --command value: nope/);
  assert.equal(result.stdout, '');
});

test('--help without --command keeps every role row and every content example', () => {
  const validator = require('../sai/tools/worker-report-validator.js');
  const result = tool('', ['validate', '--help']);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, `${validator.usage()}\n`);
  for (const command of Object.keys(validator.COMMAND_FIELDS)) {
    assert.match(result.stdout, new RegExp(`^  ${command}: `, 'm'), command);
    assert.ok(result.stdout.includes(`--kind terminal --command ${command} --json --input-file report.json`), command);
  }
  assert.ok(result.stdout.includes('--kind progress --json --input-file progress.yaml'));
  // The plan RED's extra example fields stay out of the unfiltered help.
  assert.ok(!result.stdout.includes('shows the greeting banner'));
});

test('validate with unknown flag', () => {
  const result = tool('{}', ['validate', '--unknown-flag']);
  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes('unknown flag'));
});

test('validate terminal - changed_files not an array', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    changed_files: 'not-an-array',
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('changed_files must be an array')));
});

test('validate terminal - changed_files with non-string element', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    changed_files: ['file1.js', 123],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('must be an array of strings')));
});

test('validate terminal - summary is not a string', () => {
  const payload = {
    status: 'completed',
    summary: 123,
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('summary must be a string')));
});

test('validate with empty stdin', () => {
  const result = tool('', ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assert.equal(result.status, 1);
  assert.equal(result.payload.ok, false);
  assert.ok(result.payload.errors.some((e) => e.includes('empty payload')));
});

test('text output format for valid payload carries received_at suffix', () => {
  const payload = {
    status: 'completed',
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build']);
  assert.equal(result.status, 0);
  assert.ok(result.stdout.includes('valid'));
  assert.ok(result.stdout.includes('terminal'));
  // contains assert for non-deterministic sidecar
  assert.match(result.stdout, /received_at \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}/);
});

test('text output format for invalid payload is unchanged and carries no timestamp', () => {
  const payload = {
    status: 'invalid',
    summary: 'Task completed',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build']);
  assert.equal(result.status, 1);
  assert.ok(result.stdout.includes('invalid'));
  assert.ok(!result.stdout.includes('received_at'));
});

test('validate cancelled status', () => {
  const payload = {
    status: 'cancelled',
    summary: 'Task cancelled',
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertValidSidecar(result, 'terminal');
});

test('validate progress payload with empty step_ids', () => {
  const payload = {
    event: 'progress',
    step_ids: [],
    changed_files: [],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'progress', '--json']);
  assertValidSidecar(result, 'progress');
});

test('validate all valid failure classes', () => {
  const failureClasses = [
    'blocking-contradiction',
    'validation-failed',
    'generation-error',
    'dispatch-failed',
    'envelope-contract-violation',
    'unclassified-worker-fault',
  ];

  for (const failureClass of failureClasses) {
    const payload = {
      status: 'failed',
      summary: 'Task failed',
      changed_files: [],
      resolved_change_name: 'test-change',
      failure_class: failureClass,
      unrecoverable: false,
    };
    const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
    assert.equal(result.status, 0, `failed to validate failure_class: ${failureClass}`);
    assert.equal(result.payload.ok, true);
    assert.match(result.payload.received_at, RECEIVED_AT_PATTERN);
  }
});

test('received_at applies to both kinds', () => {
  const cases = [
    [{ status: 'completed', summary: 'ok', changed_files: [] }, 'terminal'],
    [{ event: 'progress', step_ids: ['a'], changed_files: [] }, 'progress'],
  ];
  for (const [payload, kind] of cases) {
    const result = tool(JSON.stringify(payload), ['validate', '--kind', kind, ...(kind === 'terminal' ? ['--command', 'direct-build'] : []), '--json']);
    assertValidSidecar(result, kind);
  }
});

test('the retired notice and conflict_detected kinds are usage errors', () => {
  for (const kind of ['notice', 'conflict_detected']) {
    const result = tool(JSON.stringify({ event: kind }), ['validate', '--kind', kind, ...(kind === 'terminal' ? ['--command', 'direct-build'] : []), '--json']);
    assert.equal(result.status, 2, kind);
    assert.match(result.stderr, new RegExp(`invalid --kind value: ${kind}`));
  }
  const validator = require('../sai/tools/worker-report-validator.js');
  assert.deepEqual(validator.VALID_KINDS, ['terminal', 'progress']);
  for (const retired of ['validateNotice', 'validateConflictDetected', 'VALID_EVENTS', 'VALID_CONTINUATION_STATES']) {
    assert.equal(validator[retired], undefined, `${retired} is retired`);
  }
});

test('the retired status vocabularies are rejected by the terminal kind', () => {
  for (const status of ['done', 'blocked', 'step-done', 'question', 'no-changes']) {
    const result = tool(JSON.stringify({ status, summary: 's', changed_files: [] }), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
    assertInvalidNoSidecar(result);
    assert.ok(result.payload.errors.some((e) => e.includes('status must be one of')), status);
  }
});

const REVIEW_FIELDS = { review_path: 'openspec/changes/x/review.md', counts: { critical: 0, high: 1, medium: 0, low: 0, questions: 0 } };

test('--command selects the outcome values a completed report may carry', () => {
  const completed = (extra = {}) => JSON.stringify({ status: 'completed', summary: 'ok', changed_files: [], ...extra });
  assertValidSidecar(tool(completed({ outcome: 'no-changes' }), ['validate', '--kind', 'terminal', '--command', 'review', '--json']), 'terminal');
  assertValidSidecar(tool(completed(REVIEW_FIELDS), ['validate', '--kind', 'terminal', '--command', 'review', '--json']), 'terminal');
  const other = tool(completed({ ...REVIEW_FIELDS, outcome: 'something-else' }), ['validate', '--kind', 'terminal', '--command', 'review', '--json']);
  assertInvalidNoSidecar(other);
  assert.ok(other.payload.errors.some((e) => e.includes('outcome must be one of [no-changes] for review')));
  const notAdmitted = tool(completed({ outcome: 'no-changes' }), ['validate', '--kind', 'terminal', '--command', 'implement', '--json']);
  assertInvalidNoSidecar(notAdmitted);
  assert.ok(notAdmitted.payload.errors.some((e) => e.includes('outcome is not admitted by implement')));
  const noCommand = tool(completed({ outcome: 'no-changes' }), ['validate', '--kind', 'terminal', '--json']);
  assert.equal(noCommand.status, 2);
  assert.match(noCommand.stderr, /validate --kind terminal requires --command/);
  const notCompleted = tool(JSON.stringify({ status: 'failed', summary: 'x', changed_files: [], outcome: 'no-changes' }),
    ['validate', '--kind', 'terminal', '--command', 'review', '--json']);
  assertInvalidNoSidecar(notCompleted);
  assert.ok(notCompleted.payload.errors.some((e) => e.includes('only on a completed report')));
});

test('the outcome table is the validator\'s own and an unknown command is a usage error', () => {
  const { COMMAND_OUTCOMES } = require('../sai/tools/worker-report-validator.js');
  assert.deepEqual(COMMAND_OUTCOMES.review, ['no-changes']);
  for (const command of ['implement', 'direct-build', 'spec', 'design', 'merge']) assert.deepEqual(COMMAND_OUTCOMES[command], [], command);
  const result = tool(JSON.stringify({ status: 'completed', summary: 'ok', changed_files: [] }),
    ['validate', '--kind', 'terminal', '--command', 'nonsense', '--json']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /invalid --command value: nonsense/);
});

test('validate accepts the YAML payload shapes workers return', () => {
  const cases = [
    ['terminal', 'status: completed\nsummary: "Done: all \\"good\\""\nchanged_files:\n  - a.md\n  - b/c.md\nresolved_change_name: x\n'],
    ['terminal', 'status: completed\nsummary: |\n  line one\n  line two\nchanged_files: []\nresolved_change_name: x\n'],
    ['terminal', 'status: needs_input\nsummary: ask\nchanged_files: []\nquestion: Which?\noptions:\n  - label: A\n    value: a\n  - label: B\n    value: b\n'],
    ['terminal', "status: needs_input\nsummary: ask\nchanged_files: []\nquestion: 'It''s?'\noptions: [{label: A, value: a}]\n"],
    ['progress', 'event: progress\nstep_ids:\n  - prereqs-and-change\n  - scope\nchanged_files:\n  - x.md\n'],
    ['progress', 'event: progress\nstep_ids: []\nchanged_files: []\n'],
  ];
  for (const [kind, text] of cases) {
    assertValidSidecar(tool(text, ['validate', '--kind', kind, ...(kind === 'terminal' ? ['--command', 'direct-build'] : []), '--json']), kind);
  }
});

test('validate rejects malformed YAML with a clear error and still accepts JSON', () => {
  const bad = tool('status: completed\nsummary: ok\n  changed_files: [\n', ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assert.equal(bad.status, 1);
  assert.equal(bad.payload.ok, false);
  assert.match(bad.payload.errors[0], /^invalid YAML on stdin: line \d+:/);
  const json = tool(JSON.stringify({ event: 'progress', step_ids: ['a'], changed_files: [] }), ['validate', '--kind', 'progress', '--json']);
  assertValidSidecar(json, 'progress');
});

const validator = require('../sai/tools/worker-report-validator.js');
const fs = require('fs');

const verdict = (payload, command, kind = 'terminal') => validator.validateText(JSON.stringify(payload), kind, command ? { command } : {});
const base = (extra = {}) => ({ status: 'completed', summary: 'ok', changed_files: [], ...extra });

// One accepted completed report per command, shaped as its worker card spells it.
const CONTRACT_REPORTS = {
  implement: base({ test_command: 'node --test test/x.test.js', notes: '' }),
  spec: base({ step_ids: ['spec-intake'], warnings: [{ spec_assertion: 'a', other_side: 'b', disagreement: 'c' }], notes: '', research_files: [{ path: '/tmp/research/explorer-1.md', sha256: 'f'.repeat(64) }] }),
  design: base({ step_ids: [], warnings: [], notes: 'n' }),
  review: base(REVIEW_FIELDS),
  security: base({ report_path: 'openspec/changes/x/security.md', counts: { critical: 0, high: 0, medium: 1, low: 0 } }),
  performance: base({ report_path: 'p.md', counts: { critical: 0, high: 0, medium: 0, low: 0, informational: 2 } }),
  accessibility: base({ report_path: 'a.md', counts: { critical: 0, high: 0, medium: 0, low: 0, informational: 0 } }),
  commit: base(),
  archive: base({ resolved_change_name: 'x' }),
  backfill: base({ resolved_change_name: 'x', draft_references: [{ path: '/tmp/a', sha256: 'f'.repeat(64), destination: 'openspec/changes/x/proposal.md' }], corrected_specs: [{ destination: 'd', content: 'c' }] }),
  merge: base({ strategy: 's', decisions: [{ conflict_id: 'code:a#1', decision: 'ours' }], escalations: [], analysis: 'a', corrections: [], resolution: { path: '/tmp/run/stop-1-resolution.json', sha256: 'a'.repeat(64) }, recipe: [{ path: '/tmp/run/recipes/lock.md', signature: 'a'.repeat(64) }] }),
  'direct-build': base({ resolved_change_name: 'x' }),
  'build-review': base({
    patches: [{ identifier: 'P1', paths: 'src/app.js', justification: 'the loop never ends' }],
    counters: [],
  }),
  'expert': base({
    findings: [
      { identifier: 'H1', severity: 'High', location: 'openspec/changes/x/proposal.md § Scope', issue: 'a behavior the scope asks for is missing', correction: 'state it' },
      { identifier: 'M1', severity: 'Medium', location: 'src/app.js', issue: 'a case is unhandled', correction: 'handle it', paths: ['src/app.js'] },
    ],
    corrected_documents: [{ path: '/tmp/report/document.md', sha256: 'f'.repeat(64), change_name: 'x' }],
  }),
};

test('the role-field table covers every command that has an outcome entry, and each contract report is accepted', () => {
  assert.deepEqual(Object.keys(validator.COMMAND_FIELDS).sort(), Object.keys(validator.COMMAND_OUTCOMES).sort());
  assert.deepEqual(Object.keys(CONTRACT_REPORTS).sort(), Object.keys(validator.COMMAND_FIELDS).sort());
  for (const [command, report] of Object.entries(CONTRACT_REPORTS)) {
    assert.deepEqual(verdict(report, command).errors, [], command);
  }
});

test('a spec report lists its research_files as {path, sha256} references, and a design report admits no such field', () => {
  const spec = CONTRACT_REPORTS.spec;
  assert.deepEqual(verdict({ ...spec, research_files: [] }, 'spec').errors, [], 'an empty list is valid');
  const missing = { ...spec };
  delete missing.research_files;
  assert.deepEqual(verdict(missing, 'spec').errors, ['research_files is missing (expected list of {path, sha256} (strings))']);
  assert.ok(verdict({ ...spec, research_files: 'x' }, 'spec').errors.some(error => /research_files must be an array/.test(error)));
  assert.ok(verdict({ ...spec, research_files: [{ path: '/tmp/a' }] }, 'spec').errors.some(error => /research_files\[0\] must have exactly the keys \[path, sha256\]/.test(error)));
  assert.ok(verdict({ ...spec, research_files: [{ path: '/tmp/a', sha256: 1 }] }, 'spec').errors.some(error => /research_files\[0\] must have string values/.test(error)));
  assert.deepEqual(verdict({ ...spec, status: 'failed' }, 'spec').errors, [], 'a failed spec report owes no research_files');
  assert.deepEqual(verdict({ ...spec, status: 'failed', research_files: undefined }, 'spec').errors, []);
  assert.ok(verdict({ ...CONTRACT_REPORTS.design, research_files: [] }, 'design').errors.some(error => /research_files/.test(error)), 'design does not list research_files');
});

test('an expert report carries its closed finding list and document copies', () => {
  const review = CONTRACT_REPORTS['expert'];
  assert.deepEqual(verdict({ ...review, findings: [] }, 'expert').errors, [], 'an empty finding list is valid');
  const noFindings = { ...review };
  delete noFindings.findings;
  assert.deepEqual(verdict(noFindings, 'expert').errors, ['findings is missing (expected list of {identifier, severity, location, issue, correction} with optional paths (string list); severity High|Medium|Low)']);
  const wrongSeverity = { ...review, findings: [{ ...review.findings[0], severity: 'Critical' }] };
  assert.ok(verdict(wrongSeverity, 'expert').errors.some(error => /findings\[0\]\.severity must be one of \[High, Medium, Low\]/.test(error)));
  const missingCorrection = { ...review, findings: [{ identifier: 'H1', severity: 'High', location: 'a', issue: 'b' }] };
  assert.ok(verdict(missingCorrection, 'expert').errors.some(error => /findings\[0\]\.correction must be a non-empty string/.test(error)));
  const unknownKey = { ...review, findings: [{ ...review.findings[0], summary: 'x' }] };
  assert.ok(verdict(unknownKey, 'expert').errors.some(error => /findings\[0\] has the unknown key summary/.test(error)));
  const wrongPaths = { ...review, findings: [{ ...review.findings[1], paths: 'src/app.js' }] };
  assert.ok(verdict(wrongPaths, 'expert').errors.some(error => /findings\[0\]\.paths must be an array of non-empty strings/.test(error)));
  assert.deepEqual(verdict({ status: 'failed', summary: 'x', changed_files: [] }, 'expert').errors, [], 'a failed report owes no finding list');
  assert.ok(verdict(base({ ...review, status: 'failed' }), 'expert').errors.some(error => error.includes('corrected_documents is allowed only on a completed report')));
});

test('the retired expert report command is not an alias', () => {
  const retired = 'adversarial-expert-review';
  const result = tool(JSON.stringify(CONTRACT_REPORTS.expert),
    ['validate', '--kind', 'terminal', '--command', retired, '--json']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /invalid --command value: adversarial-expert-review/);
});

test('E1: a role field of the wrong type is rejected, and a missing required one too', () => {
  const wrongType = verdict(base({ ...REVIEW_FIELDS, review_path: 42, counts: 'nope' }), 'review');
  assert.equal(wrongType.ok, false);
  assert.ok(wrongType.errors.includes('review_path must be a string, got number'));
  assert.ok(wrongType.errors.includes('counts must be an object, got string'));
  assert.ok(verdict(base({ ...REVIEW_FIELDS, counts: { critical: 0, high: 0, medium: 0, low: 0 } }), 'review').errors.some((e) => e.startsWith('counts must have exactly the keys')));
  assert.ok(verdict(base({ ...REVIEW_FIELDS, counts: { critical: -1, high: 0, medium: 0, low: 0, questions: 0 } }), 'review').errors.includes('counts.critical must be a non-negative integer'));
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.security, counts: { critical: 0, high: 0, medium: 0, low: 0, informational: 0 } }), 'security').errors.some((e) => e.startsWith('counts must have exactly the keys')));
  assert.ok(verdict(base({ test_command: 'x' }), 'implement').errors.includes('notes is missing (expected string)'));
  assert.ok(verdict(base(), 'archive').errors.some((e) => e.startsWith('resolved_change_name is missing')));
  assert.ok(verdict({ status: 'needs_input', summary: 's', changed_files: [], question: 'q', options: [] }, 'archive').errors.some((e) => e.startsWith('resolved_change_name is missing')));
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.spec, warnings: [{ spec_assertion: 'a' }] }), 'spec').errors.some((e) => e.startsWith('warnings[0] must have exactly the keys')));
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.merge, applicability: 'no-collision' }), 'merge').errors.some((e) => e.includes('applicability')), 'the renumbering plan left the worker');
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.merge, resolution: { path: '/tmp/r.json' } }), 'merge').errors.some((e) => e.startsWith('resolution must have exactly the keys')));
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.merge, resolution: '/tmp/r.json' }), 'merge').errors.some((e) => e.startsWith('resolution must be an object')));
  assert.ok(verdict({ status: 'failed', summary: 's', changed_files: [], resolution: { path: 'p', sha256: 'h' } }, 'merge').errors.length > 0, 'a resolution belongs to a completed report');
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.merge, recipe: [{ path: '/tmp/r.md' }] }), 'merge').errors.some((e) => e.startsWith('recipe[0] must have exactly the keys')));
  assert.ok(verdict(base({ ...CONTRACT_REPORTS.merge, recipe: '/tmp/r.md' }), 'merge').errors.includes('recipe must be an array, got string'));
  assert.ok(verdict({ status: 'failed', summary: 's', changed_files: [], recipe: [] }, 'merge').errors.length > 0, 'a recipe belongs to a completed report');
});

test('a review report that carries an outcome owes no role field, and a failed or needs_input one owes none either', () => {
  assert.deepEqual(verdict(base({ outcome: 'no-changes' }), 'review').errors, []);
  assert.deepEqual(verdict({ status: 'failed', summary: 'x', changed_files: [] }, 'review').errors, []);
  assert.deepEqual(verdict({ status: 'needs_input', summary: 'x', changed_files: [], question: 'q', options: [] }, 'implement').errors, []);
});

test('E2: an unknown key and a cross-kind key are rejected, for every command', () => {
  for (const [command, report] of Object.entries(CONTRACT_REPORTS)) {
    const unknown = verdict({ ...report, surprise: 1 }, command);
    assert.equal(unknown.errors.length, 1, command);
    assert.ok(unknown.errors[0].startsWith(`surprise is not a field of a ${command} report; its fields are: status, summary, changed_files`), command);
    const crossKind = verdict({ ...report, event: 'progress' }, command);
    assert.ok(crossKind.errors.some((e) => e.startsWith('event belongs to a progress report, not a terminal one; its fields are: status, ')), command);
  }
  const progress = { event: 'progress', step_ids: ['a'], changed_files: [] };
  assert.deepEqual(verdict(progress, null, 'progress').errors, []);
  assert.deepEqual(verdict({ ...progress, status: 'completed' }, null, 'progress').errors, ['status belongs to a terminal report, not a progress one; its fields are: event, step_ids, changed_files']);
  assert.deepEqual(verdict({ ...progress, extra: true }, null, 'progress').errors, ['extra is not a field of a progress report; its fields are: event, step_ids, changed_files']);
  // A role field of another command is an unknown key here.
  assert.ok(verdict({ ...CONTRACT_REPORTS.commit, notes: 'x' }, 'commit').errors.some((e) => e.startsWith('notes is not a field of a commit report')));
  // question and options belong to needs_input only.
  assert.ok(verdict({ ...CONTRACT_REPORTS.commit, question: 'q' }, 'commit').errors.includes('question is allowed only on a needs_input report'));
});

test('an unknown field error lists only the fields admitted at the report status', () => {
  const fieldsOf = (report, command) => verdict({ ...report, surprise: 1 }, command).errors
    .find((e) => e.startsWith('surprise ')).split('its fields are: ')[1].split(', ');
  assert.deepEqual(fieldsOf(base(REVIEW_FIELDS), 'review'), ['status', 'summary', 'changed_files', 'outcome', 'review_path', 'counts']);
  assert.deepEqual(fieldsOf(base({ test_command: 't', notes: '' }), 'implement'),
    ['status', 'summary', 'changed_files', 'test_command', 'notes', 'plan_tests', 'modified_tests', 'verification_receipts', 'out_of_scope_fixes']);
  assert.deepEqual(fieldsOf({ status: 'failed', summary: 's', changed_files: [] }, 'direct-build'),
    ['status', 'summary', 'changed_files', 'resolved_change_name', 'failure_class', 'unrecoverable']);
  assert.deepEqual(fieldsOf({ status: 'needs_input', summary: 's', changed_files: [], question: 'q', options: [] }, 'expert'),
    ['status', 'summary', 'changed_files', 'question', 'options', 'findings']);
  for (const [key, value] of [['step_ids', ['a']], ['event', 'progress']]) {
    assert.ok(verdict({ ...CONTRACT_REPORTS.implement, [key]: value }, 'implement').errors.some((e) => e.startsWith(`${key} `) && e.includes('test_command')), key);
  }
});

test('a missing field states its expected type, and the base types read the same in --help', () => {
  assert.deepEqual(verdict({}, 'commit').errors, [
    'status is missing (expected one of [completed, needs_input, failed, cancelled])',
    'summary is missing (expected string)',
    'changed_files is missing (expected list of strings)',
  ]);
  assert.deepEqual(verdict({ status: 'needs_input', summary: 's', changed_files: [] }, 'commit').errors,
    ['question is missing (expected string)', 'options is missing (expected list of {label, value} (strings))']);
  assert.deepEqual(verdict({}, null, 'progress').errors, [
    'event is missing (expected "progress")',
    'step_ids is missing (expected list of strings)',
    'changed_files is missing (expected list of strings)',
  ]);
  const help = validator.schemaNotes().join('\n');
  for (const field of ['summary (string)', 'question (string)', 'changed_files (list of strings)', 'step_ids (list of strings)', 'options (list of {label, value} (strings))']) {
    assert.ok(help.includes(field), field);
  }
  const failed = verdict({ status: 'failed', summary: 's', changed_files: [], resolved_change_name: 'x' }, 'archive').errors;
  assert.ok(failed.some((e) => /^failure_class is missing .*expected one of /.test(e)));
  assert.ok(failed.some((e) => /^unrecoverable is missing .*expected boolean/.test(e)));
});

test('an invalid list item states the keys it admits and the type of a missing one', () => {
  const [finding] = CONTRACT_REPORTS.expert.findings;
  const expert = (extra) => verdict({ ...CONTRACT_REPORTS.expert, ...extra }, 'expert').errors.join('\n');
  assert.ok(expert({ findings: [{ ...finding, extra: 1 }] }).includes('its keys are [identifier, severity, location, issue, correction, paths]'));
  const { severity, ...noSeverity } = finding;
  assert.ok(expert({ findings: [noSeverity] }).includes('findings[0].severity must be one of [High, Medium, Low]'));
  const plan = { step: 1, test_command: 't', tests: [{ path: 'p', name: 'n', extra: 1 }] };
  assert.ok(expert({ plan_tests: [plan], modified_tests: [] }).includes('its keys are [path, name, regression_guard]'));
  assert.ok(expert({ corrected_documents: [{ path: 'p' }] }).includes('must have exactly the keys [path, sha256, change_name] (strings)'));
  const hex = 'a'.repeat(64);
  const receipt = { check: 'unit-tests', key_fingerprint: hex, binding: hex, output_digest: hex, outcome: 'passed', exit_code: 0 };
  assert.ok(expert({ verification_receipts: [{ ...receipt, extra: 1 }] }).includes('its keys are [check, key_fingerprint, binding, output_digest, outcome, exit_code]'));
  const { exit_code, ...noExit } = receipt;
  assert.ok(expert({ verification_receipts: [noExit] }).includes('verification_receipts[0].exit_code is missing (expected a non-negative integer)'));
});

test('a missing or unknown --command states the valid values on every path', () => {
  const values = Object.keys(validator.COMMAND_OUTCOMES).join(', ');
  for (const args of [['--kind', 'terminal'], ['--command'], ['--command', 'nope'], ['--help', '--command', 'nope']]) {
    const result = tool(JSON.stringify(base()), ['validate', ...args]);
    assert.equal(result.status, 2, args.join(' '));
    assert.ok(result.stderr.split('\n')[0].includes(values), args.join(' '));
  }
  assert.ok(verdict(base(), null).errors[0].includes(values));
  assert.ok(verdict(base(), 'nope').errors[0].includes(values));
  assert.ok(verdict(base(), null, 'auto').errors[0].includes(values));
});

test('the commit role carries the authorized message, amend flag, and confirmed list on completed only', () => {
  const fields = { commit_message: 'feat: add a banner\n', amend: true, acknowledged_sensitive_files: ['.env'] };
  assert.deepEqual(verdict(base(fields), 'commit').errors, []);
  assert.deepEqual(verdict(base(), 'commit').errors, [], 'a declined run carries none of them');
  const asking = { status: 'needs_input', summary: 's', changed_files: [], question: 'q', options: [{ label: 'yes', value: 'yes' }] };
  for (const key of Object.keys(fields)) {
    assert.ok(verdict({ ...asking, [key]: fields[key] }, 'commit').errors.includes(`${key} is allowed only on a completed report`), key);
  }
  assert.deepEqual(verdict(base({ commit_message: 'feat: x\n' }), 'commit').errors,
    ['amend is missing (required on a completed report that carries commit_message; expected boolean)']);
  assert.ok(verdict(base({ commit_message: 3, amend: false }), 'commit').errors.some((e) => e.includes('commit_message')));
  assert.ok(verdict(base({ amend: 'yes' }), 'commit').errors.some((e) => e.includes('amend')));
  assert.ok(verdict(base({ acknowledged_sensitive_files: '.env' }), 'commit').errors.some((e) => e.includes('acknowledged_sensitive_files')));
});

test('the failure fields exist only on the failed reports of archive, backfill, and direct-build', () => {
  const failed = (extra) => ({ status: 'failed', summary: 'x', changed_files: [], ...extra });
  for (const command of ['archive', 'backfill', 'direct-build']) {
    assert.deepEqual(verdict(failed({ resolved_change_name: 'x', failure_class: 'validation-failed', unrecoverable: true }), command).errors, [], command);
    assert.deepEqual(verdict(failed({}), command).errors, [], `${command} before resolution`);
    assert.ok(verdict(failed({ failure_class: 'validation-failed', unrecoverable: false }), command).ok, `${command} may carry them unresolved`);
    assert.ok(verdict(base({ resolved_change_name: 'x', failure_class: 'validation-failed' }), command).errors.includes('failure_class is allowed only on a failed report'), command);
  }
  for (const command of ['commit', 'review', 'merge', 'implement']) {
    assert.ok(verdict(failed({ failure_class: 'validation-failed' }), command).errors.some((e) => e.startsWith(`failure_class is not a field of a ${command} report`)), command);
  }
});

test('E3: a terminal validation without --command is a usage error; a progress one needs none', () => {
  const noCommand = tool(JSON.stringify(base()), ['validate', '--kind', 'terminal', '--json']);
  assert.equal(noCommand.status, 2);
  assert.match(noCommand.stderr, /validate --kind terminal requires --command/);
  assertValidSidecar(tool(JSON.stringify({ event: 'progress', step_ids: [], changed_files: [] }), ['validate', '--kind', 'progress', '--json']), 'progress');
  // The library refuses a terminal verdict without a command as well.
  assert.ok(verdict(base(), null).errors.some((e) => e.includes('--command')));
});

test('E6: the batch questions form of needs_input is rejected, while counts.questions stays valid', () => {
  const batch = verdict({ status: 'needs_input', summary: 's', changed_files: [], question: 'q', options: [],
    questions: [{ id: 'a', question: 'q', options: [{ label: 'a', value: 'a' }] }] }, 'merge');
  assert.deepEqual(batch.errors, ['questions is not a field of a merge report; its fields are: status, summary, changed_files, question, options, strategy, decisions, escalations, analysis, corrections']);
  const onlyBatch = verdict({ status: 'needs_input', summary: 's', changed_files: [],
    questions: [{ id: 'a', question: 'q', options: [] }] }, 'merge');
  assert.ok(onlyBatch.errors.some((e) => e.startsWith('question is missing')));
  assert.deepEqual(verdict(base(REVIEW_FIELDS), 'review').errors, []);
  assert.equal(fs.readFileSync(TOOL, 'utf8').includes('batch v1'), false, 'the batch form is gone from the validator');
});

test('every role field a worker card shapes is in its command\'s table', () => {
  const cards = {
    implement: 'sai/commands/implement/worker-common.md',
    spec: 'sai/commands/plan/worker-common.md',
    design: 'sai/commands/plan/worker-common.md',
    review: 'sai/commands/review/worker.md',
    security: 'sai/commands/audit/worker-common.md',
    performance: 'sai/commands/audit/worker-common.md',
    accessibility: 'sai/commands/audit/worker-common.md',
    archive: 'sai/commands/archive/worker.md',
    commit: 'sai/commands/commit/worker.md',
    'expert': 'sai/commands/expert/worker.md',
  };
  const baseKeys = new Set(['status', 'summary', 'changed_files', 'outcome', 'question', 'options', 'event', 'step_ids']);
  for (const [command, card] of Object.entries(cards)) {
    const text = fs.readFileSync(path.join(REPO_ROOT, card), 'utf8');
    for (const block of text.matchAll(/```yaml\n([\s\S]*?)```/g)) {
      for (const line of block[1].split('\n')) {
        const key = /^([a-z_]+):/.exec(line);
        if (!key || (baseKeys.has(key[1]) && key[1] !== 'step_ids')) continue;
        if (key[1] === 'step_ids' && !['spec', 'design'].includes(command)) continue;
        assert.ok(key[1] in validator.COMMAND_FIELDS[command], `${card} spells ${key[1]}, which ${command} does not list`);
      }
    }
  }
});

test('a relative report file resolves against the report directory, with containment and hash checks unchanged', () => {
  const transfer = require('../sai/tools/subagent-reports.js');
  const { dir } = transfer.open('claude');
  try {
    const saved = transfer.put(dir, 'step-1-red-1.json', Buffer.from(JSON.stringify(base({ test_command: 't', notes: '' }))), { exclusive: true });
    const absolute = validator.validateFile(dir, saved, 'terminal', { command: 'implement' });
    const relative = validator.validateFile(dir, { path: 'step-1-red-1.json', sha256: saved.sha256 }, 'terminal', { command: 'implement' });
    assert.equal(absolute.outcome, 'accepted');
    assert.deepEqual(relative, absolute);
    const wrongHash = validator.validateFile(dir, { path: 'step-1-red-1.json', sha256: 'f'.repeat(64) }, 'terminal', { command: 'implement' });
    assert.equal(wrongHash.outcome, 'delivery-failed');
    assert.match(wrongHash.errors[0], /sha256 differs/);
    for (const escaping of ['../step-1-red-1.json', 'sub/../../x.json']) {
      const refused = validator.validateFile(dir, { path: escaping, sha256: saved.sha256 }, 'terminal', { command: 'implement' });
      assert.equal(refused.outcome, 'delivery-failed', escaping);
      assert.match(refused.errors[0], /outside the transfer directory/, escaping);
    }
    const cli = spawnSync(process.execPath, [path.join(__dirname, '..', 'sai', 'tools', 'worker-report-validator.js'), 'validate', '--kind', 'terminal', '--command', 'implement', '--json', '--report-dir', dir, '--report-file', 'step-1-red-1.json', '--report-hash', saved.sha256], { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(JSON.parse(cli.stdout).outcome, 'accepted');
  } finally {
    transfer.close(dir);
  }
});

test('the plan RED report carries per-step plan_tests and modified_tests, typed and completed-only', () => {
  const plan = [{ step: 1, test_command: 'node --test test/a.test.js', tests: [{ path: 'test/a.test.js', name: 'Alpha works' }, { path: 'test/a.test.js', name: 'Alpha edge', regression_guard: true }] }];
  const modified = [{ path: 'test/old.test.js', reason: 'uses a changed signature' }];
  const good = base({ test_command: 't', notes: '', plan_tests: plan, modified_tests: modified });
  assert.deepEqual(verdict(good, 'implement').errors, []);
  assert.deepEqual(verdict(base({ test_command: 't', notes: '' }), 'implement').errors, [], 'the fields stay optional for the fix RED and GREEN');
  const bad = (override) => verdict(base({ test_command: 't', notes: '', plan_tests: plan, ...override }), 'implement').errors;
  assert.ok(bad({ plan_tests: [{ ...plan[0], step: 0 }] }).includes('plan_tests[0].step must be a positive integer'));
  assert.ok(bad({ plan_tests: [{ ...plan[0], tests: [] }] }).includes('plan_tests[0].tests must be a non-empty array'));
  assert.ok(bad({ plan_tests: [{ ...plan[0], tests: [{ path: 'p', name: '' }] }] }).includes('plan_tests[0].tests[0].name must be a non-empty string'));
  assert.ok(bad({ plan_tests: [{ ...plan[0], tests: [{ path: 'p', name: 'n', regression_guard: 'yes' }] }] }).includes('plan_tests[0].tests[0].regression_guard must be a boolean'));
  assert.ok(bad({ plan_tests: [{ ...plan[0], extra: 1 }] }).some((e) => e.startsWith('plan_tests[0] has the unknown key extra; its keys are [step, test_command, tests]')));
  assert.ok(bad({ modified_tests: [{ path: 'p' }] }).some((e) => e.startsWith('modified_tests[0] must have exactly the keys')));
  const needs = verdict({ status: 'needs_input', summary: 's', changed_files: [], question: 'q', options: [], plan_tests: plan }, 'implement');
  assert.ok(needs.errors.includes('plan_tests is allowed only on a completed report'));
});

test('a report with a UTF-8 byte order mark validates from stdin, an input file, and a report file; errors name the source', () => {
  const fs = require('fs');
  const os = require('os');
  const transfer = require('../sai/tools/subagent-reports.js');
  const yaml = 'status: completed\nsummary: done\nchanged_files: []\n';
  const bom = `﻿${yaml}`;
  assert.equal(validator.validateText(bom, 'terminal', { command: 'commit' }).ok, true);
  assertValidSidecar(tool(bom, ['validate', '--kind', 'terminal', '--command', 'commit', '--json']), 'terminal');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'validator-bom-'));
  const { dir } = transfer.open('claude');
  try {
    const file = path.join(scratch, 'report.yaml');
    fs.writeFileSync(file, bom);
    assertValidSidecar(tool('', ['validate', '--kind', 'terminal', '--command', 'commit', '--json', '--input-file', file]), 'terminal');
    fs.writeFileSync(file, 'status: completed\nsummary: ok\n  changed_files: [\n');
    const bad = tool('', ['validate', '--kind', 'terminal', '--command', 'commit', '--json', '--input-file', file]);
    assert.match(bad.payload.errors[0], /^invalid YAML on the input file: line \d+:/);
    const saved = transfer.put(dir, 'bom.yaml', Buffer.from(bom, 'utf8'), { exclusive: true });
    const verdict = validator.validateFile(dir, saved, 'terminal', { command: 'commit' });
    assert.equal(verdict.outcome, 'accepted', verdict.errors.join('; '));
    assert.equal(verdict.payload.summary, 'done');
  } finally {
    transfer.close(dir);
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('a review report carries no recommended_audits field: the deep-review Close states the audits itself', () => {
  const completed = JSON.stringify({ status: 'completed', summary: 'ok', changed_files: [], ...REVIEW_FIELDS, recommended_audits: 'Security: No' });
  const result = tool(completed, ['validate', '--kind', 'terminal', '--command', 'review', '--json']);
  assertInvalidNoSidecar(result);
  assert.ok(result.payload.errors.some((e) => e.includes('recommended_audits')), JSON.stringify(result.payload.errors));
});

test('an out-of-scope fix is valid on an implement report when its path is also changed', () => {
  const payload = {
    status: 'completed',
    summary: 'The step is complete.',
    changed_files: ['src/banner.js', 'docs/banner.md'],
    test_command: 'node --test test/banner.test.js',
    notes: 'None.',
    out_of_scope_fixes: [{ path: 'docs/banner.md', change: 'Corrected a typo.', reason: 'Follows from the approved proposal.' }],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'implement', '--json']);
  assertValidSidecar(result, 'terminal');
});

test('an out-of-scope fix whose path is not in changed_files is rejected', () => {
  const payload = {
    status: 'completed',
    summary: 'The step is complete.',
    changed_files: ['src/banner.js'],
    test_command: 'node --test test/banner.test.js',
    notes: 'None.',
    out_of_scope_fixes: [{ path: 'docs/banner.md', change: 'Corrected a typo.', reason: 'Follows from the approved proposal.' }],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'implement', '--json']);
  assertInvalidNoSidecar(result);
  assert.match(result.payload.errors.join('\n'), /out_of_scope_fixes\[0\]\.path must also appear in changed_files: docs\/banner\.md/);
});

test('out_of_scope_fixes is not a field of a direct-build report', () => {
  const payload = {
    status: 'completed',
    summary: 'The build is complete.',
    changed_files: ['docs/banner.md'],
    out_of_scope_fixes: [{ path: 'docs/banner.md', change: 'Corrected a typo.', reason: 'Follows from the approved proposal.' }],
  };
  const result = tool(JSON.stringify(payload), ['validate', '--kind', 'terminal', '--command', 'direct-build', '--json']);
  assertInvalidNoSidecar(result);
});
