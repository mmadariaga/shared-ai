'use strict';

/**
 * The Plan proof tool: an approved check plan, a broker that executes and signs,
 * evidence bound to the exact input surface, offline verification against the
 * broker key, domain review for nonzero exits, and the closed report cross-check.
 * Every proof directory lives under the SAI temp root (never the repository).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const usage = require('../sai/tools/usage');

const ROOT = path.join(__dirname, '..');
const TOOL = path.join(ROOT, 'sai', 'tools', 'plan-proof.js');
const planProof = require(TOOL);
const transfer = require('../sai/tools/subagent-reports');
const validator = require('../sai/tools/worker-report-validator');
const tempRoot = require('../sai/tools/temp-root');
const planProofBroker = require('../sai/tools/plan-proof-broker');

const NODE = process.execPath;
const POSIX = process.platform !== 'win32';
const { NODE_TEST_CONTEXT, ...ENV } = process.env;
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const PASSING_TEST = "const test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('passes', () => assert.equal(1, 1));\n";

// Linux owns the harness root: stand in for it as the transfer tests do.
function harnessReady() {
  if (process.platform !== 'linux') return;
  const root = `/tmp/claude-${process.getuid()}`;
  if (!fs.existsSync(root)) fs.mkdirSync(root, { mode: 0o700 });
}

/** A disposable project plus the proof and report directories a test opens. */
function sandbox() {
  harnessReady();
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-plan-proof-test-'));
  const project = path.join(base, 'project');
  fs.mkdirSync(path.join(project, 'test'), { recursive: true });
  fs.mkdirSync(path.join(project, 'src'), { recursive: true });
  fs.mkdirSync(path.join(project, 'openspec', 'changes', 'demo', 'specs', 'cap'), { recursive: true });
  fs.writeFileSync(path.join(project, 'test', 'example.test.js'), PASSING_TEST);
  fs.writeFileSync(path.join(project, 'src', 'a.js'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(project, 'openspec', 'changes', 'demo', 'specs', 'cap', 'spec.md'), '# Spec\n');
  const opened = [];
  const brokers = [];
  return {
    base,
    project,
    proof() {
      const dir = planProof.open('claude').dir;
      opened.push(dir);
      return dir;
    },
    report() {
      const dir = transfer.open('claude').dir;
      opened.push(dir);
      return dir;
    },
    track(child) {
      brokers.push(child);
      return child;
    },
    async cleanup() {
      for (const child of brokers) {
        if (child.exitCode === null) child.kill('SIGKILL');
      }
      for (const dir of opened) {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
      }
      fs.rmSync(base, { recursive: true, force: true });
    },
  };
}

function cli(args, { cwd = ROOT, input } = {}) {
  const result = spawnSync(NODE, [TOOL, ...args], { cwd, input, encoding: 'utf8', env: ENV });
  let json = null;
  try { json = JSON.parse(result.stdout); } catch { /* usage text or a crash */ }
  return { status: result.status, json, stdout: result.stdout, stderr: result.stderr };
}

const planOf = checks => ({ version: 1, checks });
const checkOf = (id, overrides = {}) => ({
  id,
  stages: ['final'],
  roles: ['design'],
  command: [NODE, '-e', 'process.exit(0)'],
  inputs: [],
  expect: 'success',
  ...overrides,
});
const approveOf = (dir, checks) => planProof.approve(dir, JSON.stringify(planOf(checks)));
const receiptOf = answer => ({
  check: answer.check,
  key_fingerprint: answer.key_fingerprint,
  binding: answer.binding,
  output_digest: answer.output_digest,
  outcome: answer.outcome,
  exit_code: answer.exit_code,
});

/** Start the signing broker and wait for its ready line. */
function startBroker(box, dir, approval) {
  const child = box.track(spawn(NODE, [TOOL, 'broker', 'start', '--dir', dir, '--approval', approval, '--cwd', box.project], {
    env: ENV, stdio: ['ignore', 'pipe', 'pipe'],
  }));
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`broker did not start: ${stdout} ${stderr}`)); }, 15000);
    child.stdout.on('data', chunk => {
      stdout += chunk;
      const end = stdout.indexOf('\n');
      if (end < 0) return;
      clearTimeout(timer);
      let ready;
      try { ready = JSON.parse(stdout.slice(0, end)); } catch (error) { reject(new Error(`broker ready line: ${stdout}`)); return; }
      resolve({ child, key: ready.key, ready });
    });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`broker exited ${code}: ${stderr}`));
    });
  });
}

async function stopBroker(child, dir) {
  cli(['broker', 'stop', '--dir', dir]);
  if (child.exitCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 5000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  });
}

test('the usage declaration is closed, its examples are accepted, and --help exits 0', () => {
  assert.deepEqual(usage.lint(planProof.USAGE), []);
  const helped = cli(['--help']);
  assert.equal(helped.status, 0);
  assert.equal(helped.json.ok, true);
  assert.equal(typeof helped.json.usage, 'string');
  const bare = cli([]);
  assert.equal(bare.status, 2);
  assert.equal(bare.json.ok, false);
  const unknown = cli(['approve', '--no-such-flag']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.json.error, /--no-such-flag/);
  assert.ok(unknown.json.examples.length > 0);
  for (const name of ['open', 'approve', 'broker', 'run', 'verify', 'close']) {
    assert.ok(helped.json.usage.includes(` ${name}`), name);
  }
  const content = planProof.USAGE.subcommands.approve.content[0];
  assert.ok(content.invocation.includes('--input-file'));
  assert.deepEqual(planProof.validatePlan(JSON.parse(content.text)), []);
});

test('every help example runs for real after its placeholders are filled', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const example = (name, index = 0) => usage.exampleArguments(planProof.USAGE.subcommands[name].examples[index]);
    const proof = cli(example('open'));
    assert.equal(proof.status, 0, proof.stderr);
    const dir = proof.json.dir;
    assert.match(path.basename(dir), /^sai-proof-[A-Za-z0-9]{6}$/);
    const planFile = path.join(box.base, 'plan.json');
    fs.writeFileSync(planFile, planProof.USAGE.subcommands.approve.content[0].text);
    const approved = cli(example('approve').map(argument => {
      if (argument === '/path/to/proof-dir') return dir;
      if (argument === 'plan.json') return planFile;
      return argument;
    }));
    assert.equal(approved.status, 0, approved.stdout);
    assert.match(approved.json.approval, /^[0-9a-f]{64}$/);
    assert.deepEqual(approved.json.checks, ['unit-tests']);

    const brokerArgs = example('broker').map(argument => {
      if (argument === '/path/to/proof-dir') return dir;
      if (argument === planProof.EXAMPLE_APPROVAL) return approved.json.approval;
      if (argument === '/path/to/project') return box.project;
      return argument;
    });
    assert.deepEqual(brokerArgs.slice(0, 2), ['broker', 'start']);
    broker = await startBroker(box, dir, approved.json.approval);

    const filled = argument => {
      if (argument === '/path/to/proof-dir') return dir;
      if (argument === '/path/to/project') return box.project;
      if (argument === planProof.EXAMPLE_APPROVAL) return approved.json.approval;
      if (argument === planProof.EXAMPLE_KEY) return broker.key;
      return argument;
    };
    const ran = cli(example('run').map(filled));
    assert.equal(ran.status, 0, ran.stdout);
    assert.equal(ran.json.ok, true, JSON.stringify(ran.json));
    assert.equal(ran.json.outcome, 'passed');
    const verified = cli(example('verify').map(filled));
    assert.equal(verified.status, 0, verified.stdout);
    assert.equal(verified.json.ok, true);
    assert.equal(verified.json.passed, 1);
    assert.deepEqual(JSON.parse(fs.readFileSync(verified.json.detail)).required, ['unit-tests']);

    await stopBroker(broker.child, dir);
    broker = null;
    const closed = cli(example('close').map(filled));
    assert.equal(closed.status, 0, closed.stdout);
    assert.equal(closed.json.removed, true);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('approve stores the plan and its digest, refuses a second approval, and never writes a signing key', () => {
  const box = sandbox();
  try {
    const dir = box.proof();
    const plan = planOf([checkOf('unit', { inputs: ['src/a.js'] })]);
    const approved = planProof.approve(dir, JSON.stringify(plan));
    const raw = fs.readFileSync(path.join(dir, 'approval.json'), 'utf8');
    assert.equal(raw.includes('private'), false);
    assert.equal(raw.includes('public_key'), false);
    if (POSIX) assert.equal(fs.statSync(path.join(dir, 'approval.json')).mode & 0o777, 0o600);
    const record = JSON.parse(raw);
    assert.equal(record.plan_sha256, sha(planProof.canonical(planProof.normalizePlan(plan))));
    assert.equal(record.plan_sha256, approved.approval);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'approval.json')), Buffer.from(raw));
    const missingInput = cli(['approve', '--dir', dir, '--input-file', path.join(box.base, 'absent.json')]);
    assert.equal(missingInput.status, 2, 'a missing input file is a usage error');
    fs.writeFileSync(path.join(box.base, 'plan.json'), JSON.stringify(plan));
    const repeated = cli(['approve', '--dir', dir, '--input-file', path.join(box.base, 'plan.json')]);
    assert.equal(repeated.status, 1);
    assert.match(repeated.json.error, /already exists/);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'approval.json')), Buffer.from(raw), 'the approval is unchanged');
  } finally {
    box.cleanup();
  }
});

test('the broker signature authenticates evidence: an edited, fabricated, or foreign record never verifies', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [checkOf('unit', { inputs: ['src/a.js'] })]);
    broker = await startBroker(box, dir, approved.approval);
    const ran = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'unit']);
    assert.equal(ran.status, 0, ran.stdout);
    assert.equal(ran.json.ok, true);
    const verified = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key]);
    assert.equal(verified.status, 0, verified.stdout);

    const evidencePath = path.join(dir, 'evidence', 'unit.json');
    const record = JSON.parse(fs.readFileSync(evidencePath, 'utf8'));
    fs.writeFileSync(evidencePath, JSON.stringify({ ...record, duration_ms: 1 }));
    let verdict = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key]);
    assert.equal(verdict.status, 1);
    assert.equal(verdict.json.failed[0].status, 'invalid');
    assert.match(verdict.json.failed[0].detail, /signature/);

    const forged = { ...record, exit_code: 0, outcome: 'passed', signature: Buffer.from('not a signature').toString('base64') };
    fs.writeFileSync(evidencePath, JSON.stringify(forged));
    verdict = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key]);
    assert.equal(verdict.json.failed[0].status, 'invalid');

    fs.rmSync(evidencePath);
    verdict = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key]);
    assert.equal(verdict.json.failed[0].status, 'missing');

    fs.writeFileSync(evidencePath, JSON.stringify(record));
    const missingKey = cli(['verify', '--dir', dir, '--approval', approved.approval]);
    assert.equal(missingKey.status, 2);
    assert.match(missingKey.json.error, /--key/);
    const wrongKey = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', 'f'.repeat(64)]);
    assert.equal(wrongKey.status, 1);
    assert.match(wrongKey.json.error, /not issued with the key/);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a restarted broker mints a new key, so the earlier key and its evidence are dead', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [checkOf('unit', { inputs: ['src/a.js'] })]);
    broker = await startBroker(box, dir, approved.approval);
    const firstKey = broker.key;
    assert.equal(cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'unit']).status, 0);
    await stopBroker(broker.child, dir);
    broker = await startBroker(box, dir, approved.approval);
    assert.notEqual(broker.key, firstKey);
    const oldKey = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', firstKey]);
    assert.equal(oldKey.status, 1);
    assert.match(oldKey.json.error, /not issued with the key/);
    assert.equal(cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'unit']).status, 0);
    assert.equal(cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key]).status, 0);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('the binding makes a proof stale when an input changes or disappears, and a signed rerun restores it', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [checkOf('unit', { inputs: ['src/a.js'] })]);
    broker = await startBroker(box, dir, approved.approval);
    assert.equal((await planProof.run(dir, approved.approval, 'unit')).ok, true);
    const input = path.join(box.project, 'src', 'a.js');
    fs.writeFileSync(input, 'export const a = 2;\n');
    let verdict = planProof.verify(dir, approved.approval, { key: broker.key });
    assert.equal(verdict.checks[0].status, 'stale');
    assert.notEqual(verdict.checks[0].binding, verdict.checks[0].current_binding);
    await planProof.run(dir, approved.approval, 'unit');
    assert.equal(planProof.verify(dir, approved.approval, { key: broker.key }).ok, true);
    fs.rmSync(input);
    verdict = planProof.verify(dir, approved.approval, { key: broker.key });
    assert.equal(verdict.checks[0].status, 'stale');
    assert.match(verdict.checks[0].detail, /missing/);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('an edited or re-approved plan fails the approval digest the coordinator holds', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const first = approveOf(dir, [checkOf('unit', { inputs: ['src/a.js'] })]);
    const approvalPath = path.join(dir, 'approval.json');
    const record = JSON.parse(fs.readFileSync(approvalPath, 'utf8'));
    fs.writeFileSync(approvalPath, JSON.stringify({ ...record, plan: planOf([checkOf('unit')]) }));
    assert.throws(() => planProof.verify(dir, first.approval, { key: 'a'.repeat(64) }), /does not match its recorded digest|does not match the digest/);
    fs.rmSync(approvalPath);
    const second = approveOf(dir, [checkOf('unit')]);
    assert.notEqual(second.approval, first.approval);
    assert.throws(() => planProof.verify(dir, first.approval, { key: 'a'.repeat(64) }), /does not match the digest the coordinator holds/);
    broker = await startBroker(box, dir, second.approval);
    assert.equal(cli(['run', '--dir', dir, '--approval', second.approval, '--check', 'unit']).status, 0);
    assert.equal(planProof.verify(dir, second.approval, { key: broker.key }).ok, true);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a nonzero exit is never a successful assertion failure without the coordinator domain decision', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [
      checkOf('red-step', { expect: 'assertion-failure', command: [NODE, '-e', "console.error('1 !== 2'); process.exit(1)"] }),
      checkOf('passes'),
      checkOf('fails', { command: [NODE, '-e', 'process.exit(1)'] }),
      checkOf('too-slow', { command: [NODE, '-e', 'setTimeout(() => {}, 5000)'] }),
      checkOf('missing-command', { command: ['sai-plan-proof-no-such-command'] }),
      checkOf('red-that-passes', { expect: 'assertion-failure' }),
    ]);
    broker = await startBroker(box, dir, approved.approval);
    const red = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'red-step']);
    assert.equal(red.status, 0, red.stdout);
    assert.equal(red.json.outcome, 'nonzero');
    assert.equal(red.json.needs_domain_review, true);
    const stdoutPath = path.join(dir, 'evidence', 'red-step.stdout');
    const stderrPath = path.join(dir, 'evidence', 'red-step.stderr');
    assert.equal(fs.existsSync(stdoutPath), true);
    assert.match(fs.readFileSync(stderrPath, 'utf8'), /1 !== 2/, 'the complete output is exposed');
    assert.equal(red.json.output.stdout.bytes, fs.statSync(stdoutPath).size);

    let verdict = planProof.verify(dir, approved.approval, { key: broker.key, checks: ['red-step'] });
    assert.equal(verdict.ok, false);
    assert.equal(verdict.checks[0].status, 'domain-review');
    assert.equal(verdict.checks[0].accepted, undefined);
    const accepted = planProof.verify(dir, approved.approval, {
      key: broker.key, checks: ['red-step'], accepts: new Map([['red-step', verdict.checks[0].output_digest]]),
    });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.checks[0].accepted, 'domain');
    const wrongAccept = planProof.verify(dir, approved.approval, {
      key: broker.key, checks: ['red-step'], accepts: new Map([['red-step', 'c'.repeat(64)]]),
    });
    assert.equal(wrongAccept.checks[0].status, 'domain-mismatch');

    assert.equal(cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'passes']).json.outcome, 'passed');
    assert.equal(cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'fails']).status, 1);
    const slow = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'too-slow', '--timeout', '100']);
    assert.equal(slow.json.outcome, 'timed-out');
    assert.equal(slow.status, 1);
    const missing = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'missing-command']);
    assert.equal(missing.json.outcome, 'spawn-failed');
    const unexpected = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'red-that-passes']);
    assert.equal(unexpected.json.outcome, 'unexpected-success');
    assert.equal(unexpected.status, 1);
    const unexpectedVerdict = planProof.verify(dir, approved.approval, { key: broker.key, checks: ['red-that-passes'] });
    assert.equal(unexpectedVerdict.checks[0].status, 'unexpected-result');
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a command that changes its own input surface is reported and never verified', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [checkOf('mutates', {
      inputs: ['src/a.js'],
      command: [NODE, '-e', "require('node:fs').appendFileSync('src/a.js', '// touched\\n')"],
    })]);
    broker = await startBroker(box, dir, approved.approval);
    const ran = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'mutates']);
    assert.equal(ran.json.inputs_changed, true);
    assert.equal(ran.status, 1);
    const verdict = planProof.verify(dir, approved.approval, { key: broker.key });
    assert.equal(verdict.checks[0].status, 'invalid');
    assert.match(verdict.checks[0].detail, /input surface/);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a rerun check is executed by verify itself, because no stored record could authenticate it', () => {
  const box = sandbox();
  try {
    const dir = box.proof();
    const counter = path.join(box.project, 'counter.txt');
    const approved = approveOf(dir, [checkOf('independent', {
      origin: 'rerun',
      inputs: ['src/a.js'],
      command: [NODE, '-e', "require('node:fs').appendFileSync('counter.txt', 'x\\n')"],
    })]);
    assert.throws(() => planProof.evidence(dir, approved.approval, {
      root: box.project, checks: ['independent'], tests: ['counter'],
    }), /rerun check/);
    assert.equal(fs.existsSync(counter), false, 'the reader never executes a rerun');
    const first = planProof.verify(dir, approved.approval, { root: box.project });
    assert.equal(first.ok, true, JSON.stringify(first));
    assert.equal(first.checks[0].rerun, true);
    assert.equal(fs.existsSync(path.join(dir, 'evidence', 'independent.json')), false, 'verify persists no evidence');
    planProof.verify(dir, approved.approval, { root: box.project });
    assert.equal(fs.readFileSync(counter, 'utf8').split('\n').filter(Boolean).length, 2, 'every verify runs it again');
  } finally {
    box.cleanup();
  }
});

test('the approved plan is closed: unknown, missing, malformed, and duplicated fields are named', () => {
  const valid = planOf([checkOf('unit')]);
  assert.deepEqual(planProof.validatePlan(valid), []);
  const rejected = (change, pattern) => {
    const problems = planProof.validatePlan(change(JSON.parse(JSON.stringify(valid))));
    assert.ok(problems.some(problem => pattern.test(problem)), `${pattern} in ${JSON.stringify(problems)}`);
  };
  rejected(plan => ({ ...plan, extra: true }), /unknown key extra/);
  rejected(plan => ({ checks: plan.checks }), /plan\.version is missing/);
  rejected(plan => ({ ...plan, version: 2 }), /version must be 1/);
  rejected(plan => ({ ...plan, checks: [] }), /non-empty array/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], extra: 1 }] }), /unknown key extra/);
  rejected(plan => { delete plan.checks[0].stages; return plan; }, /stages is missing/);
  rejected(plan => ({ ...plan, checks: [plan.checks[0], plan.checks[0]] }), /duplicates unit/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], id: 'Unit' }] }), /id must match/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], command: [] }] }), /non-empty argv/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], command: ['node', 7] }] }), /non-empty strings/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], cwd: '..' }] }), /\.\./);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], inputs: ['/etc/passwd'] }] }), /relative path/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], inputs: ['../x'] }] }), /\.\./);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], inputs: ['src/a.js', 'src/a.js'] }] }), /twice/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], expect: 'maybe' }] }), /expect must be one of/);
  rejected(plan => ({ ...plan, checks: [{ ...plan.checks[0], origin: 'worker' }] }), /origin must be one of/);
  const box = sandbox();
  try {
    const dir = box.proof();
    const file = path.join(box.base, 'plan.json');
    fs.writeFileSync(file, JSON.stringify({ version: 1, checks: [] }));
    const result = cli(['approve', '--dir', dir, '--input-file', file]);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /invalid approved plan/);
  } finally {
    box.cleanup();
  }
});

test('stage and role select the required checks, and an unknown selection is refused', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [
      checkOf('design-artifacts', { stages: ['design-close'], roles: ['design'] }),
      checkOf('final-verification', { stages: ['final'], roles: ['expert'] }),
    ]);
    broker = await startBroker(box, dir, approved.approval);
    assert.equal(cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'design-artifacts']).status, 0);
    const design = planProof.verify(dir, approved.approval, { key: broker.key, stages: ['design-close'] });
    assert.equal(design.ok, true);
    assert.deepEqual(design.required, ['design-artifacts']);
    const final = planProof.verify(dir, approved.approval, { key: broker.key, stages: ['final'] });
    assert.equal(final.ok, false);
    assert.equal(final.checks[0].status, 'missing');
    assert.equal(planProof.verify(dir, approved.approval, { key: broker.key, roles: ['design'] }).ok, true);
    const all = planProof.verify(dir, approved.approval, { key: broker.key });
    assert.equal(all.required.length, 2);
    assert.equal(cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key, '--check', 'nope']).status, 1);
    assert.equal(cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key, '--stage', 'nope']).status, 1);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a closed report carries verification receipts that must match the signed evidence and cover every selected tool check', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const reportDir = box.report();
    const approved = approveOf(dir, [checkOf('unit-tests', {
      stages: ['design-close', 'final'],
      roles: ['design', 'expert'],
      command: [NODE, '--test', 'test/example.test.js'],
      inputs: ['test/example.test.js', 'openspec'],
    })]);
    broker = await startBroker(box, dir, approved.approval);
    const ran = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'unit-tests']);
    assert.equal(ran.status, 0, ran.stdout);
    const receipt = receiptOf(ran.json);
    const design = {
      status: 'completed',
      summary: 'The design segment artifacts are written.',
      changed_files: ['openspec/changes/demo/specs/cap/spec.md'],
      step_ids: [],
      warnings: [],
      notes: '',
      verification_receipts: [receipt],
    };
    const designPut = transfer.put(reportDir, 'design-1.json', Buffer.from(JSON.stringify(design)), { exclusive: true });
    const received = transfer.receive(reportDir, designPut.path, { command: 'design' });
    assert.equal(received.ok, true, JSON.stringify(received.validation));
    assert.equal(received.outcome, 'accepted');
    assert.deepEqual(received.validation.payload.verification_receipts, [receipt]);
    const verdict = planProof.verify(dir, approved.approval, {
      key: broker.key,
      roles: ['design'],
      report: { dir: reportDir, path: designPut.path, sha256: designPut.sha256, command: 'design' },
    });
    assert.equal(verdict.ok, true, JSON.stringify(verdict));
    assert.equal(verdict.report.status, 'ok');
    assert.deepEqual(verdict.report.missing_receipts, []);

    const withoutReceipt = { ...design };
    delete withoutReceipt.verification_receipts;
    const missingPut = transfer.put(reportDir, 'design-2.json', Buffer.from(JSON.stringify(withoutReceipt)), { exclusive: true });
    const missing = planProof.verify(dir, approved.approval, {
      key: broker.key,
      roles: ['design'],
      report: { dir: reportDir, path: missingPut.path, sha256: missingPut.sha256, command: 'design' },
    });
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.report.missing_receipts, ['unit-tests']);

    const altered = { ...design, verification_receipts: [{ ...receipt, binding: 'd'.repeat(64) }] };
    const alteredPut = transfer.put(reportDir, 'design-3.json', Buffer.from(JSON.stringify(altered)), { exclusive: true });
    const mismatch = planProof.verify(dir, approved.approval, {
      key: broker.key,
      roles: ['design'],
      report: { dir: reportDir, path: alteredPut.path, sha256: alteredPut.sha256, command: 'design' },
    });
    assert.equal(mismatch.ok, false);
    assert.deepEqual(mismatch.report.unmatched_receipts, [{ check: 'unit-tests', reason: 'receipt-disagrees-with-evidence' }]);

    const implement = {
      status: 'completed',
      summary: 'The plan tests pass.',
      changed_files: [],
      test_command: `${NODE} --test test/example.test.js`,
      notes: '',
      verification_receipts: [receipt],
    };
    const implementPut = transfer.put(reportDir, 'red-1.json', Buffer.from(JSON.stringify(implement)), { exclusive: true });
    const proven = planProof.verify(dir, approved.approval, {
      key: broker.key,
      roles: ['design'],
      report: { dir: reportDir, path: implementPut.path, sha256: implementPut.sha256, command: 'implement' },
    });
    assert.equal(proven.ok, true, JSON.stringify(proven));

    const tampered = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key, '--role', 'design',
      '--report-dir', reportDir, '--report-path', designPut.path, '--report-sha256', 'f'.repeat(64), '--command', 'design']);
    assert.equal(tampered.status, 1);
    assert.equal(tampered.json.report.status, 'delivery-failed');
    assert.match(tampered.json.report.detail, /sha256 differs/);

    const failedReport = { status: 'failed', summary: 'The segment stopped.', changed_files: [] };
    const stoppedPut = transfer.put(reportDir, 'design-4.json', Buffer.from(JSON.stringify(failedReport)), { exclusive: true });
    const stopped = planProof.verify(dir, approved.approval, {
      key: broker.key,
      roles: ['design'],
      report: { dir: reportDir, path: stoppedPut.path, sha256: stoppedPut.sha256, command: 'design' },
    });
    assert.equal(stopped.ok, false);
    assert.equal(stopped.report.status, 'not-completed');
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a changed file covered only by an unselected approved check stays uncovered', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const reportDir = box.report();
    const approved = approveOf(dir, [
      checkOf('step-1', { stages: ['step-1'], roles: ['green'], command: [NODE, '--test', 'test/example.test.js'], inputs: ['test/example.test.js'] }),
      checkOf('step-2', { stages: ['step-2'], roles: ['green'], command: [NODE, '-e', 'process.exit(0)'], inputs: ['src/a.js'] }),
    ]);
    broker = await startBroker(box, dir, approved.approval);
    const ran = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'step-1']);
    assert.equal(ran.status, 0, ran.stdout);
    fs.writeFileSync(path.join(box.project, 'src', 'a.js'), 'export const a = 2;\n');
    const report = {
      status: 'completed', summary: 'Step 1 is green.', changed_files: ['src/a.js'],
      test_command: `${NODE} --test test/example.test.js`, notes: '', verification_receipts: [receiptOf(ran.json)],
    };
    const put = transfer.put(reportDir, 'green-1.json', Buffer.from(JSON.stringify(report)), { exclusive: true });
    const verdict = planProof.verify(dir, approved.approval, {
      key: broker.key, checks: ['step-1'],
      report: { dir: reportDir, path: put.path, sha256: put.sha256, command: 'implement' },
    });
    assert.equal(verdict.ok, false);
    assert.equal(verdict.report.status, 'mismatch');
    assert.deepEqual(verdict.report.uncovered_paths, ['src/a.js']);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('the validator closes verification_receipts to the six identity fields and only for the Plan producers', () => {
  const base = { status: 'completed', summary: 'ok', changed_files: [] };
  const receipt = { check: 'unit-tests', key_fingerprint: 'a'.repeat(64), binding: 'b'.repeat(64), output_digest: 'c'.repeat(64), outcome: 'passed', exit_code: 0 };
  for (const command of ['spec', 'design', 'implement', 'expert']) {
    const fields = command === 'spec' ? { step_ids: [], warnings: [], notes: '', research_files: [] }
      : command === 'design' ? { step_ids: [], warnings: [], notes: '' }
        : command === 'implement' ? { test_command: 'node --test test/x.test.js', notes: '' }
          : { findings: [] };
    assert.deepEqual(validator.validateText(JSON.stringify({ ...base, ...fields, verification_receipts: [receipt] }), 'terminal', { command }).errors, [], command);
    assert.deepEqual(validator.validateText(JSON.stringify({ ...base, ...fields }), 'terminal', { command }).errors, [], `${command} without receipts`);
  }
  for (const command of ['commit', 'archive', 'review']) {
    const extra = command === 'review'
      ? { review_path: 'r.md', counts: { critical: 0, high: 0, medium: 0, low: 0, questions: 0 } }
      : command === 'archive' ? { resolved_change_name: 'x' } : {};
    const verdict = validator.validateText(JSON.stringify({ ...base, ...extra, verification_receipts: [receipt] }), 'terminal', { command });
    assert.equal(verdict.ok, false, command);
    assert.ok(verdict.errors.some((e) => e.startsWith(`verification_receipts is not a field of a ${command} report`)), JSON.stringify(verdict.errors));
  }
  const design = { ...base, step_ids: [], warnings: [], notes: '' };
  const rejected = (change, pattern) => {
    const verdict = validator.validateText(JSON.stringify({ ...design, verification_receipts: change([receipt]) }), 'terminal', { command: 'design' });
    assert.equal(verdict.ok, false);
    assert.ok(verdict.errors.some(error => pattern.test(error)), `${pattern} in ${JSON.stringify(verdict.errors)}`);
  };
  rejected(receipts => [...receipts, { ...receipt, extra: 'x' }], /unknown key extra/);
  rejected(receipts => [{ ...receipt, binding: undefined }], /binding is missing/);
  rejected(receipts => [{ ...receipt, key_fingerprint: 'xyz' }], /key_fingerprint must be 64 lowercase hex/);
  rejected(receipts => [{ ...receipt, outcome: 'failed' }], /outcome must be one of \[passed, nonzero\]/);
  rejected(receipts => [{ ...receipt, exit_code: -1 }], /exit_code must be a non-negative integer/);
  rejected(receipts => [{ ...receipt, check: 'Unit Tests' }], /check must be an approved check id/);
  const failed = validator.validateText(JSON.stringify({ status: 'failed', summary: 'stopped', changed_files: [], verification_receipts: [receipt] }), 'terminal', { command: 'design' });
  assert.ok(failed.errors.includes('verification_receipts is allowed only on a completed report'));
  const implement = { ...base, test_command: 'node --test test/x.test.js', notes: '',
    plan_tests: [{ step: 1, test_command: 'node --test test/step.test.js', tests: [{ path: 'test/step.test.js', name: 'ok' }] }] };
  assert.deepEqual(validator.declaredTestCommands(implement), ['node --test test/x.test.js', 'node --test test/step.test.js']);
  assert.deepEqual(validator.declaredTestCommands({ ...base, step_ids: [], warnings: [], notes: '' }), []);
  assert.deepEqual(validator.declaredTestCommands(null), []);
});

test('the expert report carries the implement test facts as one optional pair, and declaredTestCommands reads them', () => {
  const base = { status: 'completed', summary: 'ok', changed_files: [], findings: [] };
  const plan = { step: 1, test_command: 'node --test test/example.test.js', tests: [{ path: 'test/example.test.js', name: 'passes', regression_guard: true }] };
  const expert = { ...base, plan_tests: [plan], modified_tests: [{ path: 'test/example.test.js', reason: 'the assertion was inverted' }] };
  assert.deepEqual(validator.validateText(JSON.stringify(expert), 'terminal', { command: 'expert' }).errors, []);
  assert.deepEqual(validator.declaredTestCommands(expert), ['node --test test/example.test.js']);
  const half = validator.validateText(JSON.stringify({ ...base, plan_tests: [plan] }), 'terminal', { command: 'expert' });
  assert.ok(half.errors.includes('modified_tests is missing (required with plan_tests; expected list of {path, reason} (strings))'), JSON.stringify(half.errors));
  const otherHalf = validator.validateText(JSON.stringify({ ...base, modified_tests: [] }), 'terminal', { command: 'expert' });
  assert.ok(otherHalf.errors.some((e) => e.startsWith('plan_tests is missing (required with modified_tests; expected list of {step, ')), JSON.stringify(otherHalf.errors));
  assert.deepEqual(validator.validateText(JSON.stringify(base), 'terminal', { command: 'expert' }).errors, [], 'the pair is optional');
  const failed = validator.validateText(JSON.stringify({ ...expert, status: 'failed' }), 'terminal', { command: 'expert' });
  assert.ok(failed.errors.includes('plan_tests is allowed only on a completed report'));
  const example = validator.TERMINAL_EXAMPLE_FIELDS.expert;
  assert.ok(Array.isArray(example.plan_tests) && Array.isArray(example.modified_tests), 'the help example shows the pair');
  const exampleText = JSON.stringify({ status: 'completed', summary: 'The expert reviewed the plan.', changed_files: [], ...example });
  assert.deepEqual(validator.validateText(exampleText, 'terminal', { command: 'expert' }).errors, []);
});

test('a broker record cannot redirect the socket: stop and close never unlink a path it names', () => {
  const box = sandbox();
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [checkOf('unit')]);
    const victim = path.join(box.base, 'victim.txt');
    fs.writeFileSync(victim, 'keep me\n');
    fs.writeFileSync(path.join(dir, 'broker.json'), JSON.stringify({
      version: 1, socket: victim, public_key: 'not a public key', key_fingerprint: 'a'.repeat(64),
      approval: approved.approval, project_root: box.project, pid: 1, started_at: new Date().toISOString(),
    }));
    const stopped = cli(['broker', 'stop', '--dir', dir]);
    assert.equal(stopped.status, 0);
    assert.equal(stopped.json.stopped, false);
    assert.equal(fs.readFileSync(victim, 'utf8'), 'keep me\n', 'stop never unlinks a path from the record');
    const verdict = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', 'a'.repeat(64)]);
    assert.equal(verdict.status, 1);
    assert.match(verdict.json.error, /unexpected socket reference|not a public key/);
    assert.equal(cli(['close', '--dir', dir]).status, 0);
    assert.equal(fs.readFileSync(victim, 'utf8'), 'keep me\n');
  } finally {
    box.cleanup();
  }
});

test('a non-socket at the derived reference is refused, never replaced or unlinked', { skip: process.platform === 'win32' && 'a Windows broker listens on a named pipe, not a socket file' }, () => {
  const box = sandbox();
  try {
    const dir = box.proof();
    const approved = approveOf(dir, [checkOf('unit')]);
    const reference = planProofBroker.socketReferenceFor(dir);
    fs.writeFileSync(reference, 'not a socket\n');
    const started = cli(['broker', 'start', '--dir', dir, '--approval', approved.approval, '--cwd', box.project]);
    assert.equal(started.status, 1);
    assert.match(started.json.error, /not a socket|not a record/);
    assert.equal(fs.readFileSync(reference, 'utf8'), 'not a socket\n');
    const stopped = cli(['broker', 'stop', '--dir', dir]);
    assert.equal(stopped.status, 0);
    assert.equal(fs.readFileSync(reference, 'utf8'), 'not a socket\n');
  } finally {
    box.cleanup();
  }
});

test('a deep run directory uses a shortened socket reference that stays within the UNIX path limit', { skip: process.platform === 'win32' && 'a Windows broker listens on a named pipe, not a socket file' }, async () => {
  const box = sandbox();
  let broker = null;
  const deep = path.join(tempRoot.resolveTempRoot('claude'), `plan-run-${'x'.repeat(70)}-${crypto.randomBytes(3).toString('hex')}`);
  fs.mkdirSync(deep, { mode: 0o700 });
  try {
    const opened = planProof.open('claude', { runDir: deep });
    assert.ok(Buffer.byteLength(path.join(opened.dir, 'broker.sock')) > 100, 'the direct socket path would exceed the limit');
    const approved = approveOf(opened.dir, [checkOf('unit', { inputs: ['src/a.js'] })]);
    broker = await startBroker(box, opened.dir, approved.approval);
    const record = JSON.parse(fs.readFileSync(path.join(opened.dir, 'broker.json'), 'utf8'));
    assert.ok(Buffer.byteLength(record.socket) <= 100);
    assert.notEqual(record.socket, path.join(opened.dir, 'broker.sock'));
    assert.equal(path.dirname(record.socket), fs.realpathSync(path.dirname(deep)));
    assert.equal(cli(['run', '--dir', opened.dir, '--approval', approved.approval, '--check', 'unit']).status, 0);
    assert.equal(cli(['verify', '--dir', opened.dir, '--approval', approved.approval, '--key', broker.key]).status, 0);
    const reference = record.socket;
    await stopBroker(broker.child, opened.dir);
    broker = null;
    assert.equal(fs.existsSync(reference), false, 'the shortened socket is removed on stop');
    assert.equal(cli(['close', '--dir', opened.dir]).status, 0);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    fs.rmSync(deep, { recursive: true, force: true });
    await box.cleanup();
  }
});

test('a declared command binds exactly: lossless argv for a direct command, raw script for a shell', () => {
  const direct = [NODE, '--test', 'test/example.test.js'];
  assert.equal(planProof.directFormOf(direct), `${NODE} --test test/example.test.js`);
  assert.equal(planProof.declaredMatches(direct, `${NODE} --test test/example.test.js`), true);
  assert.equal(planProof.declaredMatches(direct, `${NODE}  --test test/example.test.js`), false, 'no whitespace normalization');
  assert.equal(planProof.declaredMatches(direct, `sh -c ${direct.join(' ')}`), false);
  const quoted = [NODE, '--test', '--test-name-pattern', 'a b'];
  assert.equal(planProof.directFormOf(quoted), null, 'a join would be ambiguous');
  assert.equal(planProof.declaredMatches(quoted, `${NODE} --test --test-name-pattern a b`), false);
  assert.equal(planProof.declaredMatches(quoted, `${NODE} --test --test-name-pattern "a b"`), false);
  const shell = ['sh', '-c', `${NODE} --test --test-name-pattern "a b"`];
  assert.equal(planProof.shellScriptOf(shell), `${NODE} --test --test-name-pattern "a b"`);
  assert.equal(planProof.declaredMatches(shell, `${NODE} --test --test-name-pattern "a b"`), true);
  assert.equal(planProof.declaredMatches(shell, `${NODE}  --test --test-name-pattern "a b"`), false, 'the raw script matches byte for byte');
  assert.equal(planProof.declaredMatches(['cmd.exe', '/c', 'node --test "a b"'], 'node --test "a b"'), true);
  assert.equal(planProof.declaredMatches(['cmd', '/c', 'node --test "a b"'], 'node --test "a b"'), true);
  assert.equal(planProof.declaredMatches([NODE, '--test'], ''), false);
});

test('a rerun check that expects an assertion failure is refused, because no output remains to accept', () => {
  const box = sandbox();
  try {
    const plan = planOf([checkOf('red', { origin: 'rerun', expect: 'assertion-failure' })]);
    assert.ok(planProof.validatePlan(plan).some(problem => /cannot combine origin rerun with expect assertion-failure/.test(problem)));
    const dir = box.proof();
    const file = path.join(box.base, 'plan.json');
    fs.writeFileSync(file, JSON.stringify(plan));
    const result = cli(['approve', '--dir', dir, '--input-file', file]);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /cannot combine origin rerun/);
  } finally {
    box.cleanup();
  }
});

test('open --run-dir places the proof resource inside the run directory the orchestration owns', () => {
  const box = sandbox();
  try {
    const root = tempRoot.resolveTempRoot('claude');
    const runDir = fs.mkdtempSync(path.join(root, 'plan-run-'));
    const opened = planProof.open('claude', { runDir });
    assert.equal(path.dirname(opened.dir), fs.realpathSync(runDir));
    assert.match(path.basename(opened.dir), /^sai-proof-[A-Za-z0-9]{6}$/);
    assert.equal(fs.existsSync(path.join(opened.dir, '.sai-proof')), true);
    const closed = cli(['close', '--dir', opened.dir]);
    assert.equal(closed.status, 0);
    assert.equal(fs.existsSync(opened.dir), false);
    assert.equal(fs.existsSync(runDir), true, 'the run directory stays with its orchestration');
    fs.rmSync(runDir, { recursive: true, force: true });
    assert.throws(() => planProof.open('claude', { runDir: box.base }), /must lie inside/);
    const link = path.join(box.base, 'link');
    fs.symlinkSync(root, link);
    assert.throws(() => planProof.open('claude', { runDir: link }), /symbolic link|must lie inside/);
    assert.throws(() => planProof.open('claude', { runDir: path.join(box.project, 'src', 'a.js') }), /existing directory/);
  } finally {
    box.cleanup();
  }
});

test('close removes only its own proof directory, once the broker has stopped', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const reportDir = box.report();
    const approved = approveOf(dir, [checkOf('unit')]);
    broker = await startBroker(box, dir, approved.approval);
    const running = cli(['close', '--dir', dir]);
    assert.equal(running.status, 1);
    assert.match(running.json.error, /still running/);
    await stopBroker(broker.child, dir);
    broker = null;
    assert.equal(cli(['close', '--dir', reportDir]).status, 1);
    const closed = cli(['close', '--dir', dir]);
    assert.equal(closed.status, 0);
    assert.equal(closed.json.removed, true);
    const again = cli(['close', '--dir', dir]);
    assert.equal(again.status, 0);
    assert.equal(again.json.removed, false);
    assert.equal(cli(['close', '--dir', box.base]).status, 1);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('testView bounds each named test: clipped lines, the total, ignored lines kept, and paging that always advances', () => {
  const text = [
    'ok 1 - adds the row',
    `AssertionError: adds the row ${'x'.repeat(400)} expected 2`,
    '# SKIP adds the row',
    'adds the row again',
  ].join('\n');
  const streams = [{ stream: 'stderr', text }];
  const view = planProof.testView('adds the row', streams, { limit: 120, offset: 0 });
  assert.equal(view.total, 4);
  assert.equal(view.status, 'ignored');
  assert.equal(view.ignored, 1);
  assert.ok(view.shown.some(line => /SKIP/.test(line.text)), 'an ignored line is shown even when earlier matches fill the limit');
  const size = view.shown.reduce((sum, line) => sum + line.text.length, 0);
  assert.ok(size <= 120, `the shown lines stay within the limit (${size})`);
  assert.ok(view.shown.every(line => line.text.length <= 243), 'a very long line is clipped around its match');
  assert.ok(view.next_offset === null || view.next_offset > 0, 'paging resumes after the first page');
  let offset = 0;
  const seen = [];
  for (let guard = 0; guard < 10; guard += 1) {
    const page = planProof.testView('adds the row', streams, { limit: 120, offset });
    seen.push(...page.shown.map(line => line.line));
    if (page.next_offset === null) break;
    assert.ok(page.next_offset > offset, 'each page advances');
    offset = page.next_offset;
  }
  assert.deepEqual(seen.sort(), [1, 2, 3, 4], 'paging reaches every match exactly once');
  const narrow = planProof.testView('row', [{ stream: 'stdout', text: `${'x'.repeat(500)} row ${'y'.repeat(500)}` }], { limit: 20, offset: 0 });
  assert.match(narrow.shown[0].text, /^\.{3}.*row.*\.{3}$/);
  assert.ok(narrow.shown[0].text.length <= 20);
  const missing = planProof.testView('no such test', streams, { limit: 120, offset: 0 });
  assert.equal(missing.status, 'not-found');
  assert.equal(missing.total, 0);
});

test('a path alone is not a test name and skip in a title is not a skip marker', () => {
  const streams = [{ stream: 'stdout', text: 'test/row.js\nrows\nFAIL skip empty records' }];
  const options = { limit: 100, offset: 0, declaredPath: 'test/row.js' };
  assert.equal(planProof.testView('row', streams, options).status, 'not-found');
  assert.equal(planProof.testView('skip empty records', streams, options).status, 'found');
});

test('chainWarnings warns about an assertion-failure script that chains several test runs, and never about a cd prefix', () => {
  const chained = { id: 'chain', expect: 'assertion-failure', command: ['bash', '-c', 'node --test a.test.js && node --test b.test.js'] };
  const navigated = { id: 'navigated', expect: 'assertion-failure', command: ['bash', '-c', 'cd test && node --test a.test.js'] };
  const success = { id: 'success', expect: 'success', command: ['bash', '-c', 'node --test a.test.js && node --test b.test.js'] };
  const warnings = planProof.chainWarnings([chained, navigated, success]);
  assert.deepEqual(warnings.map(warning => warning.check), ['chain']);
  assert.equal(planProof.chainWarnings([chained]).length, 1);
  assert.equal(planProof.chainWarnings([{ ...chained, command: ['/bin/bash', '-c', 'python -m unittest a && python -m unittest b'] }]).length, 1);
});

test('approve reports the && warning without refusing the plan', () => {
  const box = sandbox();
  try {
    const dir = box.proof();
    const answer = planProof.approve(dir, JSON.stringify(planOf([
      checkOf('red-chain', {
        expect: 'assertion-failure',
        command: ['bash', '-c', 'node --test test/a.test.js && node --test test/b.test.js'],
      }),
    ])));
    assert.deepEqual(answer.checks, ['red-chain']);
    assert.equal(answer.warnings.length, 1);
    assert.equal(answer.warnings[0].check, 'red-chain');
  } finally {
    box.cleanup();
  }
});

test('evidence reads the named tests from the authenticated output, and verify answers compactly with the full verdict on disk', async () => {
  const box = sandbox();
  let broker = null;
  try {
    const dir = box.proof();
    const script = "console.log('ok 1 - adds the row'); console.error('AssertionError: adds the row expected 2'); process.exit(1)";
    const approved = approveOf(dir, [
      checkOf('red-step', { expect: 'assertion-failure', command: [NODE, '-e', script] }),
      checkOf('passes'),
    ]);
    broker = await startBroker(box, dir, approved.approval);
    assert.equal(cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'red-step']).json.outcome, 'nonzero');

    const view = planProof.evidence(dir, approved.approval, {
      key: broker.key, checks: ['red-step'], tests: ['adds the row', 'no such test'], limit: 400,
    });
    assert.equal(view.status, 'domain-review');
    assert.equal(view.tests[0].status, 'found');
    assert.equal(view.tests[0].total, 2);
    assert.equal(view.tests[1].status, 'not-found');
    assert.ok(view.tests[0].shown.some(line => line.stream === 'stderr' && /AssertionError/.test(line.text)));

    const reading = cli(['evidence', '--dir', dir, '--approval', approved.approval, '--key', broker.key,
      '--check', 'red-step', '--test', 'adds the row', '--test-path', 'test/row.js', '--limit', '60']);
    assert.equal(reading.status, 0, reading.stdout);
    assert.equal(reading.json.tests[0].status, 'found');
    assert.equal(reading.json.tests[0].path, 'test/row.js');
    assert.equal(reading.json.output_digest, view.output_digest);
    assert.match(view.output_digest, /^[0-9a-f]{64}$/);
    assert.ok(reading.json.tests[0].shown.reduce((sum, line) => sum + line.text.length, 0) <= 60);

    const unverified = cli(['evidence', '--dir', dir, '--approval', approved.approval, '--key', broker.key,
      '--check', 'passes', '--test', 'anything']);
    assert.equal(unverified.status, 1);
    assert.match(unverified.json.error, /no authenticated output for passes/);

    const compact = cli(['verify', '--dir', dir, '--approval', approved.approval, '--key', broker.key, '--check', 'red-step']);
    assert.equal(compact.status, 1);
    assert.equal(compact.json.ok, false);
    assert.equal(compact.json.checks, undefined, 'the answer omits the full check list');
    assert.equal(compact.json.failed[0].status, 'domain-review');
    const full = JSON.parse(fs.readFileSync(compact.json.detail, 'utf8'));
    assert.equal(full.checks[0].status, 'domain-review');
    let reads = 0;
    const io = Object.create(fs);
    io.readFileSync = (file, ...args) => {
      if (file.endsWith('red-step.stdout') && ++reads === 2) return Buffer.from('edited');
      return fs.readFileSync(file, ...args);
    };
    assert.throws(() => planProof.evidence(dir, approved.approval, {
      key: broker.key, checks: ['red-step'], tests: ['edited'], io,
    }), /does not match the evidence record/);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

test('a plan test is accepted only with unambiguous evidence under its step command: an assertion failure, or a pass for a regression guard', async () => {
  const box = sandbox();
  let broker = null;
  try {
    fs.writeFileSync(path.join(box.project, 'test', 'red.test.js'),
      "const test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('adds the row', () => assert.equal(1, 2));\ntest('keeps the row', () => assert.equal(1, 1));\n");
    fs.writeFileSync(path.join(box.project, 'test', 'guard.test.js'),
      "const test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('keeps the header', () => assert.equal(1, 1));\n");
    const dir = box.proof();
    const reportDir = box.report();
    const approved = approveOf(dir, [
      checkOf('red-step', { expect: 'assertion-failure', command: ['sh', '-c', 'node --test test/red.test.js'], inputs: ['test/red.test.js'] }),
      checkOf('guard-step', { expect: 'success', command: ['sh', '-c', 'node --test test/guard.test.js'], inputs: ['test/guard.test.js'] }),
    ]);
    broker = await startBroker(box, dir, approved.approval);
    const red = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'red-step']);
    assert.equal(red.json.outcome, 'nonzero', red.stdout);
    const guard = cli(['run', '--dir', dir, '--approval', approved.approval, '--check', 'guard-step']);
    assert.equal(guard.json.outcome, 'passed', guard.stdout);
    const accepts = new Map([['red-step', red.json.output_digest]]);
    const testsOf = (name, guardFlag) => [{ path: 'test/red.test.js', name, ...(guardFlag ? { regression_guard: true } : {}) }];
    let reports = 0;
    const reportWith = (planTests) => {
      const report = {
        status: 'completed',
        summary: 'The plan RED tests are written.',
        changed_files: [],
        test_command: 'node --test test/red.test.js',
        notes: '',
        plan_tests: planTests,
        modified_tests: [],
        verification_receipts: [receiptOf(red.json), receiptOf(guard.json)],
      };
      reports += 1;
      const put = transfer.put(reportDir, `implement-${reports}.json`, Buffer.from(JSON.stringify(report)), { exclusive: true });
      return { dir: reportDir, path: put.path, sha256: put.sha256, command: 'implement' };
    };
    const verify = report => planProof.verify(dir, approved.approval, {
      key: broker.key, checks: ['red-step', 'guard-step'], accepts, report,
    });

    const valid = verify(reportWith([
      { step: 1, test_command: 'node --test test/red.test.js', tests: testsOf('adds the row') },
      { step: 2, test_command: 'node --test test/guard.test.js', tests: [{ path: 'test/guard.test.js', name: 'keeps the header', regression_guard: true }] },
    ]));
    assert.equal(valid.ok, true, JSON.stringify(valid.report));
    assert.deepEqual(valid.report.plan_test_evidence.map(item => [item.path, item.name, item.check, item.outcome]), [
      ['test/red.test.js', 'adds the row', 'red-step', 'assertion-failure'],
      ['test/guard.test.js', 'keeps the header', 'guard-step', 'pass'],
    ]);

    const mixed = verify(reportWith([
      { step: 1, test_command: 'node --test test/red.test.js', tests: [
        ...testsOf('adds the row'), ...testsOf('keeps the row', true),
      ] },
    ]));
    assert.equal(mixed.ok, true, JSON.stringify(mixed.report));
    assert.equal(mixed.report.plan_test_evidence[1].outcome, 'pass');

    const absent = verify(reportWith([
      { step: 1, test_command: 'node --test test/red.test.js', tests: [{ path: 'test/red.test.js', name: 'no such test' }] },
    ]));
    assert.equal(absent.ok, false);
    assert.match(absent.report.errors.join(' '), /test\/red\.test\.js::no such test is not named unambiguously/);
    const ambiguous = verify(reportWith([
      { step: 1, test_command: 'node --test test/red.test.js', tests: [
        ...testsOf('adds the row'), { path: 'test/another.js', name: 'adds the row' },
      ] },
    ]));
    assert.equal(ambiguous.ok, false);
    assert.match(ambiguous.report.errors.join(' '), /another\.js::adds the row is not named unambiguously/);

    const guardAsFailure = verify(reportWith([
      { step: 1, test_command: 'node --test test/red.test.js', tests: [{ path: 'test/red.test.js', name: 'adds the row', regression_guard: true }] },
    ]));
    assert.equal(guardAsFailure.ok, false);
    assert.match(guardAsFailure.report.errors.join(' '), /test\/red\.test\.js::adds the row has no approved success check/);
  } finally {
    if (broker && broker.child.exitCode === null) broker.child.kill('SIGKILL');
    await box.cleanup();
  }
});

const planRedObject = (overrides = {}) => ({
  status: 'completed',
  summary: 'The plan RED wrote its failing tests.',
  changed_files: ['test/example.test.js'],
  test_command: 'node --test test/example.test.js',
  notes: 'None.',
  plan_tests: [{ step: 1, test_command: 'node --test test/example.test.js', tests: [{ path: 'test/example.test.js', name: 'passes' }] }],
  ...overrides,
});
const planRedReport = (overrides = {}) => Buffer.from(JSON.stringify(planRedObject(overrides)));
const GATE = { version: 1, stages: ['plan-red'], roles: ['red'], inputs: ['openspec/changes/demo'] };
const BRIEF = { ...GATE, expectations: { 1: 'assertion-failure' } };

test('build uses coordinator expectations even for an unmarked guard and preserves exact scripts', () => {
  const command = '  cd app && node --test "a b.js"\n';
  const step = planRedObject().plan_tests[0];
  const report = planRedReport({ plan_tests: [{ ...step, test_command: command }, { ...step, step: 4 }] });
  const { plan } = planProof.buildPlan(report, { ...GATE, expectations: { 4: 'assertion-failure', 1: 'success' } });
  assert.deepEqual(plan.checks.map(check => check.expect), ['success', 'assertion-failure']);
  assert.deepEqual(plan.checks[0].command, ['bash', '-c', command]);
  assert.throws(() => planProof.buildPlan(report, BRIEF), /missing expectations for steps 4/);
  assert.throws(() => planProof.buildPlan(planRedReport({ plan_tests: [] }), BRIEF), /unknown step 1/);
});

test('approve help gives the coordinator the directory, name and shell rules', () => {
  const help = cli(['approve', '--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /directories.*\.git.*node_modules/);
  assert.match(help.stdout, /stages and roles.*lowercase.*digits.*hyphens.*64/);
  assert.match(help.stdout, /bash.*-c/);
});

test('build turns each plan_tests step into a bash-wrapped assertion-failure check that approve accepts', () => {
  const box = sandbox();
  try {
    const built = planProof.buildPlan(planRedReport(), BRIEF);
    assert.deepEqual(built.checks, ['step-1']);
    const [check] = built.plan.checks;
    assert.deepEqual(check.command, ['bash', '-c', 'node --test test/example.test.js']);
    assert.equal(check.expect, 'assertion-failure');
    assert.deepEqual(check.inputs, ['openspec/changes/demo', 'test/example.test.js']);
    const approved = planProof.approve(box.proof(), JSON.stringify(built.plan));
    assert.deepEqual(approved.checks, ['step-1']);
  } finally {
    box.cleanup();
  }
});

test('build expects success for a step whose tests are all regression guards, and merges companion checks', () => {
  const report = planRedObject({ plan_tests: [{ step: 2, test_command: 'node --test test/example.test.js', tests: [{ path: 'test/example.test.js', name: 'passes', regression_guard: true }] }] });
  const companion = { id: 'openspec-validate', stages: ['plan-red'], roles: ['red'], command: ['openspec', 'validate', 'demo'], inputs: ['openspec/changes/demo'], expect: 'success' };
  const built = planProof.buildPlan(Buffer.from(JSON.stringify(report)), { ...GATE, expectations: { 2: 'success' }, companion_checks: [companion] });
  assert.deepEqual(built.checks, ['openspec-validate', 'step-2']);
  assert.equal(built.plan.checks[1].expect, 'success');
});

test('build of a closure-only report makes one manifest-verify check from its test_command, expecting success', () => {
  const built = planProof.buildPlan(planRedReport({
    plan_tests: [],
    test_command: 'node sai/tools/file-manifest.js verify demo --json --cwd .',
  }), GATE);
  assert.deepEqual(built.checks, ['manifest-verify']);
  assert.deepEqual(built.plan.checks[0].command, ['bash', '-c', 'node sai/tools/file-manifest.js verify demo --json --cwd .']);
  assert.equal(built.plan.checks[0].expect, 'success');
});

test('build names the report value it lacks, refuses a duplicate step, and refuses a non-completed report', () => {
  const missing = Buffer.from(JSON.stringify({ status: 'completed', summary: 'Done.', changed_files: [], test_command: 'node --test x.js', notes: 'None.' }));
  assert.throws(() => planProof.buildPlan(missing, BRIEF), /no plan_tests/);
  assert.throws(() => planProof.buildPlan(planRedReport({ plan_tests: [], test_command: undefined }), GATE), /test_command/);
  assert.throws(() => planProof.buildPlan(planRedReport({ plan_tests: [{ step: 1, tests: [] }] }), BRIEF), /test_command/);
  const twice = planRedReport({
    plan_tests: [
      { step: 1, test_command: 'node --test test/example.test.js', tests: [{ path: 'test/example.test.js', name: 'a' }] },
      { step: 1, test_command: 'node --test test/example.test.js', tests: [{ path: 'test/example.test.js', name: 'b' }] },
    ],
  });
  assert.throws(() => planProof.buildPlan(twice, BRIEF), /repeats step 1/);
  const asked = Buffer.from(JSON.stringify({ status: 'needs_input', summary: 'Asked.', changed_files: [], question: 'Which?', options: [{ label: 'A', value: 'a' }] }));
  assert.throws(() => planProof.buildPlan(asked, BRIEF), /only a completed Plan RED report/);
});

test('build names the coordinator input it lacks or misuses', () => {
  assert.throws(() => planProof.buildPlan(planRedReport(), { version: 1, stages: ['plan-red'], roles: ['red'] }), /missing inputs/);
  assert.throws(() => planProof.buildPlan(planRedReport(), { ...BRIEF, stages: ['Plan Red'] }), /stages must be/);
  assert.throws(() => planProof.buildPlan(planRedReport(), { ...BRIEF, extra: true }), /unknown key extra/);
});

test('the build subcommand writes the plan file once and never overwrites it', () => {
  const box = sandbox();
  try {
    const reportFile = path.join(box.base, 'report.json');
    const briefFile = path.join(box.base, 'brief.json');
    const outFile = path.join(box.base, 'plan.json');
    fs.writeFileSync(reportFile, planRedReport());
    fs.writeFileSync(briefFile, JSON.stringify(BRIEF));
    const built = cli(['build', '--report', reportFile, '--input-file', briefFile, '--out', outFile]);
    assert.equal(built.status, 0, built.stdout);
    assert.equal(built.json.plan, outFile);
    assert.deepEqual(built.json.checks, ['step-1']);
    assert.deepEqual(JSON.parse(fs.readFileSync(outFile, 'utf8')).checks.map(check => check.id), ['step-1']);
    const again = cli(['build', '--report', reportFile, '--input-file', briefFile, '--out', outFile]);
    assert.equal(again.status, 2);
    assert.match(again.json.error, /already exists/);
    const missingFlag = cli(['build', '--report', reportFile, '--input-file', briefFile]);
    assert.equal(missingFlag.status, 2);
    assert.match(missingFlag.json.error, /--out/);
  } finally {
    box.cleanup();
  }
});

test('the compact verdict bounds a failed report cause list and keeps every cause in verification.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compact-verdict-'));
  try {
    const long = `${'x'.repeat(300)} tail`;
    const causes = Array.from({ length: 12 }, (_, index) => (index === 0 ? long : `cause ${index}`));
    const verdict = (report) => ({ ok: false, dir, approval: 'a'.repeat(64), key: 'b'.repeat(64), project_root: dir, stages: [], roles: [], checks: [], report });
    const invalid = planProof.compactVerdict(verdict({ ok: false, status: 'invalid', command: 'implement', errors: causes }));
    assert.equal(invalid.report.errors.length, 10);
    assert.equal(invalid.report.errors_omitted, 2);
    assert.equal(invalid.report.errors[0].length, 240);
    assert.ok(invalid.report.errors[0].endsWith('...'));
    assert.equal(invalid.report.errors[1], 'cause 1');
    const full = JSON.parse(fs.readFileSync(invalid.detail, 'utf8'));
    assert.deepEqual(full.report.errors, causes);

    const mismatch = planProof.compactVerdict(verdict({ ok: false, status: 'mismatch', command: 'implement', errors: ['one', 'two'] }));
    assert.deepEqual(mismatch.report.errors, ['one', 'two']);
    assert.equal('errors_omitted' in mismatch.report, false);

    const atLimits = Array.from({ length: 10 }, () => 'y'.repeat(240));
    const whole = planProof.compactVerdict(verdict({ ok: false, status: 'invalid', command: 'implement', errors: atLimits }));
    assert.deepEqual(whole.report.errors, atLimits);
    assert.equal('errors_omitted' in whole.report, false);

    for (const report of [
      { ok: true, status: 'ok', command: 'implement' },
      { ok: false, status: 'invalid', command: undefined, detail: 'report is not valid UTF-8' },
      { ok: false, status: 'not-completed', command: 'implement', detail: 'a proof cross-check needs a completed report' },
      { ok: false, status: 'delivery-failed', command: 'implement', detail: 'sha256 differs' },
    ]) assert.deepEqual(planProof.compactVerdict(verdict(report)).report, report, report.status);
    assert.equal(planProof.compactVerdict(verdict(null)).report, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the verify subcommand prints the causes of a mismatch and of an invalid report', async () => {
  const box = sandbox();
  try {
    const dir = box.proof();
    const reportDir = box.report();
    const { approval } = approveOf(dir, [checkOf('suite', { origin: 'rerun' })]);
    const verify = (name, report) => {
      transfer.put(reportDir, name, Buffer.from(JSON.stringify(report)), { exclusive: true });
      const result = cli(['verify', '--dir', dir, '--approval', approval, '--cwd', box.project,
        '--report-dir', reportDir, '--report-path', name, '--command', 'design']);
      assert.equal(result.status, 1, result.stderr);
      return { printed: result.json.report, full: JSON.parse(fs.readFileSync(result.json.detail, 'utf8')).report };
    };
    const design = { status: 'completed', summary: 'Written.', changed_files: ['src/a.js'], step_ids: [], warnings: [], notes: '' };
    const mismatch = verify('design-1.json', design);
    assert.equal(mismatch.printed.status, 'mismatch');
    assert.deepEqual(mismatch.printed.errors, ['changed files outside the input surface of the verified checks: src/a.js']);
    assert.deepEqual(mismatch.printed.errors, mismatch.full.errors);

    const invalid = verify('design-2.json', { status: 'completed', changed_files: [] });
    assert.equal(invalid.printed.status, 'invalid');
    assert.match(invalid.printed.errors.join(' '), /summary is missing/);
    assert.equal(invalid.printed.errors.length, invalid.full.errors.length);
  } finally {
    await box.cleanup();
  }
});
