#!/usr/bin/env node

'use strict';

/**
 * file-manifest — deterministic File Manifest net fold.
 *
 * Folds every `## Step N` section's `**Files Affected**` entries of a change's
 * `tasks.md` into the target-state File Manifest of the same change: the
 * `## File Manifest` section of `tasks.md`, or the `### File Manifest`
 * subsection of `design.md` when a plan of the earlier format keeps it there
 * (the tool then updates it in place). The fold applies the net-fold transition rules the
 * design step previously applied in prose; it is a move from prose to code,
 * not a semantic change.
 *
 * Only steps that carry `**Files Affected**` (the steps without tests) enter the
 * fold: the files of a step with tests pass through the plan RED, which shows
 * them as tests and `path :: signature` stubs (ADR 0227a decision 4).
 *
 * Sub-commands:
 *   fold       Compute the manifest and write it into tasks.md's
 *              `## File Manifest` section (created when absent, before
 *              `## Implementation Context`), or into the earlier design.md
 *              subsection when that one exists. Idempotent.
 *   verify     Compute the manifest and compare it with the persisted one;
 *              read-only. Exit 1 on divergence or a missing subsection.
 *   format     Answer whether tasks.md is in the current or the earlier format;
 *              read-only. Exit 1 on the earlier format.
 *   startable  Check the plan artifacts and step fields required by Implement;
 *              read-only. Exit 1 on refusal.
 *   writeback  Write `**Tests**`, `**Test Command**`, and the `[regression guard]`
 *              marks of every step with tests into tasks.md from the accepted
 *              plan RED report (`--input-file`). Idempotent.
 *
 * Failure policy: any malformed entry or illegal transition is reported with
 * its tasks.md line number and nothing is written (no partial write).
 *
 * Usage:
 *   node sai/tools/file-manifest.js <fold|verify|format|startable|writeback> <change-name>
 *     [--input-file <report>] [--guard "<test path> :: <test name>"]... [--json]
 *     [--cwd <dir>]
 *
 * Exit codes: 0 = folded / unchanged / verified / current format / written;
 * 1 = diagnostics, divergence, missing subsection, or earlier format;
 * 2 = usage or I/O error.
 */

const fs = require('fs');
const path = require('path');
const usageKit = require('./usage');

const MANIFEST_HEADING = '### File Manifest';
const TASKS_MANIFEST_HEADING = '## File Manifest';
const EMPTY_SENTINEL = 'None — no files affected';
const EMPTY_LINE =
  EMPTY_SENTINEL +
  ' (every touched path is created and deleted within the same change, so nothing remains at target state)';
// Written when no step carries `**Files Affected**`: every step has tests.
const RED_SENTINEL = 'None — every file passes through the plan RED';
const RED_LINE =
  RED_SENTINEL +
  ' (the tests and the `path :: signature` stubs of the plan show every file of the change)';
const GUARD_MARK = ' [regression guard]';
// The provisional tasks.md of a plan under construction (ADR 0361 amendment): the design worker writes it before the
// plan RED starts, and it carries this marker until the final accepted write-back removes it. `/sai-build` refuses
// the change while the marker stands, and `/sai-status` routes it to `/sai-plan`.
const PLAN_INCOMPLETE_MARKER = '<!-- sai-plan: incomplete -->';
const SCENARIOS_LABEL = 'Scenarios';

class ToolError extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

const FM = 'node sai/tools/file-manifest.js';
const FM_BASE = { '--json': false, '--cwd': true };
const FM_POSITIONALS = { min: 1, max: 1, names: ['change-name'] };
const EXPERT_WRITEBACK = `${FM} writeback my-change --input-file expert-report.json --report-command expert --json --cwd /path/to/project`;
const BANNER_TESTS = [{
  step: 1,
  test_command: 'node --test test/banner.test.js',
  tests: [{ path: 'test/banner.test.js', name: 'shows the greeting in a banner' }],
}];

const USAGE = {
  subcommands: {
    fold: {
      usage: [`${FM} fold <change-name> [--json] [--cwd <dir>]`],
      notes: ['Writes the net-folded File Manifest into the `## File Manifest` section of tasks.md, or into the earlier `### File Manifest` of design.md when that one exists (steps without tests only).'],
      examples: [`${FM} fold my-change --json --cwd /path/to/project`],
      flags: FM_BASE,
      positionals: FM_POSITIONALS,
    },
    verify: {
      usage: [`${FM} verify <change-name> [--json] [--cwd <dir>]`],
      notes: ['Compares the persisted manifest (tasks.md, or the earlier design.md location) with the fold (read-only).'],
      examples: [`${FM} verify my-change --json --cwd /path/to/project`],
      flags: FM_BASE,
      positionals: FM_POSITIONALS,
    },
    format: {
      usage: [`${FM} format <change-name> [--json] [--cwd <dir>]`],
      notes: ['Answers `current` or `earlier` for the format of tasks.md (read-only).'],
      examples: [`${FM} format my-change --json --cwd /path/to/project`],
      flags: FM_BASE,
      positionals: FM_POSITIONALS,
    },
    startable: {
      usage: [`${FM} startable <change-name> [--json] [--cwd <dir>]`],
      notes: [
        'Checks an already selected change for proposal.md, tasks.md, specs (or skip_specs: true), and a current, nonempty plan with Tests or Closure criterion in every step.',
        'With --json, prints {ok:true} (exit 0) or {ok:false, message} (exit 1); the message reads "Cannot fix <change-name>: <detail>", or "Cannot fix: <detail>" for an invalid name. '
          + 'Shared with invocation.js build, which heads the same detail with /sai-build.',
      ],
      examples: [`${FM} startable my-change --json --cwd /path/to/project`],
      flags: FM_BASE,
      positionals: FM_POSITIONALS,
    },
    writeback: {
      usage: [`${FM} writeback <change-name> --input-file <report> [--report-command <implement|expert>] [--guard "<path> :: <name>"]... [--json] [--cwd <dir>]`],
      notes: [
        'Writes **Tests**, **Test Command**, and the [regression guard] marks into tasks.md from the accepted Plan report given with --input-file.',
        'A provisional tasks.md (marked incomplete) takes one report per step: the steps the report names get their tests, the others keep their pending **Scenarios**, and the write that covers the last scenario-bearing step removes the marker and the **Scenarios** fields (the result prints plan: complete). A provisional plan whose steps carry no scenarios is closed by a report with an empty plan_tests list.',
        'The default is an implement (plan RED) report. With --report-command expert, the report must hold the revised facts for every step with scenarios.',
        '--guard marks one more test as a regression guard (repeatable).',
      ],
      examples: [`${FM} writeback my-change --input-file red-report.json --guard "test/banner.test.js :: shows the greeting in a banner" --json --cwd /path/to/project`, EXPERT_WRITEBACK],
      content: [{
        invocation: `${FM} writeback my-change --input-file red-report.json --guard "test/banner.test.js :: shows the greeting in a banner" --json --cwd /path/to/project`,
        text: JSON.stringify({
          status: 'completed',
          summary: 'The RED step defines the banner contract.',
          changed_files: ['test/banner.test.js'],
          test_command: 'node --test test/banner.test.js',
          notes: 'None.',
          plan_tests: BANNER_TESTS,
          modified_tests: [],
        }, null, 2),
      }, {
        invocation: EXPERT_WRITEBACK,
        text: JSON.stringify({
          status: 'completed',
          summary: 'The revised banner test keeps the scenario title.',
          changed_files: ['test/banner.test.js'],
          findings: [],
          plan_tests: BANNER_TESTS,
          modified_tests: [],
        }, null, 2),
      }],
      flags: { ...FM_BASE, '--input-file': true, '--guard': true, '--report-command': { once: true, values: ['implement', 'expert'] } },
      positionals: FM_POSITIONALS,
    },
  },
};
function usage() {
  return usageKit.render(USAGE);
}

function parseArgs(argv) {
  const opts = { json: false, cwd: process.cwd(), positional: [], guards: [], inputFile: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--cwd') {
      if (argv[i + 1] === undefined) throw new ToolError('--cwd requires a value');
      opts.cwd = argv[++i];
    } else if (arg === '--input-file') {
      if (argv[i + 1] === undefined) throw new ToolError('--input-file requires a value');
      opts.inputFile = argv[++i];
    } else if (arg === '--report-command') {
      opts.reportCommand = argv[++i];
      if (!['implement', 'expert'].includes(opts.reportCommand)) throw new ToolError('--report-command must be implement or expert');
    } else if (arg === '--guard') {
      if (argv[i + 1] === undefined) throw new ToolError('--guard requires a value');
      opts.guards.push(argv[++i]);
    } else if (arg.startsWith('--')) throw new ToolError(`unknown option: ${arg}`);
    else opts.positional.push(arg);
  }
  return opts;
}

// ---------------------------------------------------------------------------
// Parsing tasks.md
// ---------------------------------------------------------------------------

function norm(p) {
  return String(p).replace(/\\/g, '/').replace(/^\.\//, '');
}

function safePath(p) {
  return typeof p === 'string' && p === norm(p) && p.length > 0 &&
    !path.isAbsolute(p) && !p.includes(':') && !p.includes('\0') &&
    !p.split('/').some((part) => part === '..' || part === '.' || part === '.git' || !part) &&
    !/[\r\n*?\[\]]/.test(p);
}

// One basename family, one directory, a positive count; never a recursive glob.
function generatedEntry(text) {
  text = text.replace(/`/g, '');
  const m = text.match(/^A\s+([^\s]+)\s+— generated count=([1-9]\d*)$/);
  if (!m) return null;
  const pattern = norm(m[1]);
  const directory = path.posix.dirname(pattern);
  const family = path.posix.basename(pattern);
  if (!safePath(directory) || !/^[\w.-]+\*[\w.-]+$/.test(family)) return null;
  return { directory, family, count: Number(m[2]) };
}

/** Parse one declaration line; returns {token, path, src?, generated?}, {sentinel}, or {error}. */
function parseDeclaration(raw) {
  const text = raw.trim().replace(/^[-*+]\s+/, '').replace(/`/g, '');
  if (/^None\b/.test(text)) return { sentinel: true };
  const generated = generatedEntry(text);
  if (generated) return { token: 'A', path: `${generated.directory}/${generated.family}`, generated };
  if (text.includes('generated count=')) return { error: 'invalid bounded generated-file declaration' };
  const m = text.match(/^([AMDR])\s+(.+)$/);
  if (!m) return { error: 'unrecognized affected-file declaration' };
  const parts = m[2].replace(/\s+—\s+.*$/, '').split(/\s+->\s+/).map((p) => norm(p.trim()));
  if (m[1] === 'R' && parts.length === 2 && parts[0] === parts[1]) return { error: 'rename source and destination are identical' };
  if (parts.some((p) => !safePath(p)) || parts.length !== (m[1] === 'R' ? 2 : 1)) return { error: 'unsafe or unrecognized affected path' };
  return m[1] === 'R' ? { token: 'R', src: parts[0], path: parts[1] } : { token: m[1], path: parts[0] };
}

function declarationsOverlap(a, b) {
  if (a.directory !== b.directory) return false;
  const [ap, as] = a.family.split('*');
  const [bp, bs] = b.family.split('*');
  return (ap.startsWith(bp) || bp.startsWith(ap)) && (as.endsWith(bs) || bs.endsWith(as));
}

/** Parse one entry text; returns {token, path, src?} or throws a message string. */
function parseEntry(text) {
  return parseDeclaration(text);
}

/** Extract ordered entries from tasks.md text. Returns {entries, errors}. */
function extractEntries(text) {
  const entries = [];
  const errors = [];
  let sentinels = 0;
  const lines = text.split(/\r?\n/);
  let step = null;
  let inFiles = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const stepMatch = trimmed.match(/^##\s+Step\s+(\d+)\b/);
    if (stepMatch) {
      step = Number(stepMatch[1]);
      inFiles = false;
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      step = null;
      inFiles = false;
      continue;
    }
    if (step === null) continue;
    const idx = raw.indexOf('**Files Affected**');
    let entryText = null;
    if (idx !== -1) {
      inFiles = true;
      entryText = raw.slice(idx + '**Files Affected**'.length).replace(/^\s*:?\s*/, '');
    } else if (inFiles) {
      if (/^\*\*\S/.test(trimmed)) {
        inFiles = false;
        continue;
      }
      entryText = raw;
    } else {
      continue;
    }
    const t = entryText.trim();
    if (!t || /^<!--.*-->$/.test(t)) continue;
    const parsed = parseEntry(t);
    if (parsed.sentinel) { sentinels += 1; continue; }
    if (parsed.error) {
      errors.push({ line: i + 1, step, message: parsed.error });
      continue;
    }
    entries.push({ ...parsed, step, line: i + 1 });
  }
  return { entries, errors, sentinels };
}

// ---------------------------------------------------------------------------
// Step structure of tasks.md
// ---------------------------------------------------------------------------

const FIELD_LABEL = /^\*\*([A-Z][A-Za-z ]*)\*\*/;

/**
 * Parse the `## Step N` sections of tasks.md into line ranges and the field
 * blocks each one carries. A field block starts at a `**Label**` line and runs
 * to the next label line or heading; trailing blank lines are not part of it.
 */
function parseSteps(text) {
  const lines = text.split(/\r?\n/);
  const heads = [];
  lines.forEach((raw, i) => {
    const m = raw.trim().match(/^##\s+Step\s+(\d+)\b/);
    if (m) heads.push({ index: i, n: Number(m[1]) });
    else if (/^##\s+/.test(raw.trim()) && heads.length > 0 && !('end' in heads[heads.length - 1])) heads[heads.length - 1].end = i;
  });
  return heads.map((h, k) => {
    const end = h.end !== undefined ? h.end : (k + 1 < heads.length ? heads[k + 1].index : lines.length);
    const labels = [];
    for (let i = h.index + 1; i < end; i++) {
      const m = lines[i].trim().match(FIELD_LABEL);
      if (m) labels.push({ label: m[1], start: i });
    }
    const fields = labels.map((l, j) => {
      let stop = j + 1 < labels.length ? labels[j + 1].start : end;
      while (stop > l.start + 1 && lines[stop - 1].trim() === '') stop -= 1;
      return { label: l.label, start: l.start, stop };
    });
    const has = (label) => fields.some((f) => f.label === label);
    return {
      n: h.n,
      head: h.index,
      end,
      fields,
      hasScenarios: has('Scenarios'),
      hasTests: has('Tests'),
      hasClosure: has('Closure criterion'),
      hasFiles: has('Files Affected'),
      hasWhatWillBeDone: has('What Will Be Done'),
      hasExistingBroken: has('Existing Tests Broken'),
    };
  });
}

/** Whether tasks.md is a provisional plan: its marker line stands. */
function isProvisional(tasksText) {
  return tasksText.split(/\r?\n/).some((line) => line.trim() === PLAN_INCOMPLETE_MARKER);
}

/** A step with tests: the plan RED writes its tests, so it closes on no criterion. */
function withTests(step) {
  return (step.hasScenarios || step.hasTests) && !step.hasClosure;
}

/** Answer whether tasks.md is in the current or the earlier format. */
function formatCheck(tasksText, steps = parseSteps(tasksText)) {
  const signals = [];
  if (/^##\s+Required Documentation\s*$/m.test(tasksText)) signals.push('## Required Documentation');
  for (const step of steps) {
    if (step.hasWhatWillBeDone) signals.push(`**What Will Be Done** (Step ${step.n})`);
    if (step.hasExistingBroken) signals.push(`**Existing Tests Broken** (Step ${step.n})`);
    if (step.hasFiles && withTests(step)) signals.push(`**Files Affected** on a step with tests (Step ${step.n})`);
  }
  return { format: signals.length === 0 ? 'current' : 'earlier', signals };
}

// ---------------------------------------------------------------------------
// Write-back of the plan RED report into tasks.md
// ---------------------------------------------------------------------------

function entryText(test, guards) {
  const guard = test.regression_guard === true || guards.has(`${test.path} :: ${test.name}`);
  return `- ${test.path} :: ${test.name}${guard ? GUARD_MARK : ''}`;
}

/**
 * Plan the write-back: the new tasks.md text, or the errors that stop it.
 * `report` is the parsed payload of an accepted plan RED report.
 *
 * A provisional tasks.md (it carries the incomplete-plan marker) takes a report per step: the steps the report
 * does not name keep their pending `**Scenarios**`, and a report with no plan tests closes a plan that has no scenario
 * left. The write that covers the last scenario-bearing step is the final one: it removes the marker and every
 * `**Scenarios**` field, and the result says `plan: complete`. Any other plan takes the whole-plan check.
 */
function planWriteback(tasksText, report, guardList) {
  const errors = [];
  const earlier = formatCheck(tasksText);
  if (earlier.format === 'earlier') {
    return { errors: [{ line: 0, step: null, message: `tasks.md is in the earlier format (${earlier.signals.join('; ')}); run /sai-plan again` }] };
  }
  const provisional = isProvisional(tasksText);
  const steps = parseSteps(tasksText);
  const planned = new Map();
  for (const entry of report.plan_tests) {
    if (planned.has(entry.step)) errors.push({ line: 0, step: entry.step, message: `the report lists step ${entry.step} twice` });
    planned.set(entry.step, entry);
  }
  const guards = new Set(guardList);
  const known = new Set();
  for (const entry of report.plan_tests) for (const t of entry.tests) known.add(`${t.path} :: ${t.name}`);
  for (const g of guardList) if (!known.has(g)) errors.push({ line: 0, step: null, message: `--guard names a test the report does not list: ${g}` });
  const byNumber = new Map(steps.map((st) => [st.n, st]));
  for (const n of planned.keys()) {
    const st = byNumber.get(n);
    if (!st) errors.push({ line: 0, step: n, message: `the report names step ${n}, which tasks.md does not have` });
    else if (!withTests(st)) errors.push({ line: st.head + 1, step: n, message: `step ${n} carries no scenarios or carries a closure criterion, so it has no plan tests` });
    else if (planned.get(n).tests.length === 0) errors.push({ line: st.head + 1, step: n, message: `step ${n} has scenarios, and the report lists no plan tests for it` });
  }
  if (!provisional) {
    for (const st of steps) {
      if (withTests(st) && !planned.has(st.n)) errors.push({ line: st.head + 1, step: st.n, message: `step ${st.n} has tests to write, and the report lists none for it` });
    }
  }
  const lines = tasksText.split(/\r?\n/);
  const assigned = (st) => st.fields.some((f) => f.label === 'Tests' &&
    lines.slice(f.start + 1, f.stop).some((line) => /^- .+ :: .+/.test(line))) &&
    st.fields.some((f) => f.label === 'Test Command' && /^\*\*Test Command\*\*:\s*\S/.test(lines[f.start]));
  const pending = steps.filter((st) => st.hasScenarios && !planned.has(st.n) && !assigned(st));
  if (provisional && planned.size === 0 && pending.length > 0) {
    errors.push({ line: 0, step: null, message: `the plan has ${pending.length} step${pending.length === 1 ? '' : 's'} with scenarios and the report lists no plan tests for them` });
  }
  if (errors.length > 0) return { errors };

  // Final: every scenario-bearing step carries its tests, after this write.
  const final = provisional && pending.length === 0;
  if (final) {
    const unfinished = steps.find((st) => !st.hasScenarios && !st.hasClosure);
    if (!steps.length || unfinished) return { errors: [{ line: unfinished ? unfinished.head + 1 : 0,
      step: unfinished?.n ?? null, message: 'complete the untested steps with closure criteria before final write-back' }] };
  }
  const out = [];
  let cursor = 0;
  for (const st of steps) {
    const entry = planned.get(st.n);
    const drop = new Set();
    for (const f of st.fields) {
      const replaced = entry && (f.label === 'Tests' || f.label === 'Test Command');
      const scenarios = final && f.label === SCENARIOS_LABEL;
      if (!replaced && !scenarios) continue;
      for (let i = f.start; i < f.stop; i++) drop.add(i);
      if (f.stop < st.end && lines[f.stop].trim() === '') drop.add(f.stop);
    }
    // The block goes after the Scenarios block, else after Routing, else after the task checkbox line.
    const anchor = st.fields.find((f) => f.label === SCENARIOS_LABEL) || st.fields.find((f) => f.label === 'Routing');
    let after = anchor ? anchor.stop - 1 : st.head;
    if (!anchor) for (let i = st.head + 1; i < st.end; i++) if (/^- \[[ x]\]/.test(lines[i])) { after = i; break; }
    const block = entry && entry.tests.length > 0
      ? ['', '**Tests**:', ...entry.tests.map((t) => entryText(t, guards)), '', `**Test Command**: ${entry.test_command}`]
      : [];
    for (let i = cursor; i < st.end; i++) {
      if (!drop.has(i)) out.push(lines[i]);
      if (i === after) out.push(...block);
    }
    cursor = st.end;
  }
  for (let i = cursor; i < lines.length; i++) out.push(lines[i]);
  const kept = final ? out.filter((line) => line.trim() !== PLAN_INCOMPLETE_MARKER) : out;
  return {
    errors: [],
    text: kept.join(tasksText.includes('\r\n') ? '\r\n' : '\n'),
    steps: [...planned.keys()],
    plan: provisional ? (final ? 'complete' : 'incomplete') : 'complete',
  };
}

// The production report parse and payload checks that precede the tasks write:
// runWriteback and the help-example test share them.
function parseWritebackReport(reportText, command = 'implement', { allowEmpty = false } = {}) {
  const validator = require('./worker-report-validator.js');
  const parsed = validator.parsePayloadText(reportText);
  if (parsed.error) throw new ToolError(`the report cannot be read: ${parsed.error}`);
  const problems = validator.validatePayload(parsed.payload, 'terminal', { command });
  if (problems.length > 0) throw new ToolError(`the report is not a valid ${command} report: ${problems.join('; ')}`);
  if (parsed.payload.status !== 'completed') throw new ToolError(`the report status is ${parsed.payload.status}, not completed`);
  if (!Array.isArray(parsed.payload.plan_tests)) throw new ToolError('the report carries no plan_tests');
  if (parsed.payload.plan_tests.length === 0 && !allowEmpty) throw new ToolError('the report carries no plan_tests');
  return parsed.payload;
}

function runWriteback(changeName, cwd, inputFile, guardList, command) {
  if (!inputFile) throw new ToolError('writeback requires --input-file <accepted plan RED report>');
  const dir = path.join(path.resolve(cwd), 'openspec', 'changes', changeName);
  const tasksFile = path.join(dir, 'tasks.md');
  const tasks = readFile(tasksFile, 'tasks.md');
  const reportText = readFile(inputFile, 'the plan RED report');
  const result = { mode: 'writeback', change: changeName, tasks: tasksFile };
  const fail = (message) => ({ ...result, ok: false, status: 'error', errors: [{ line: 0, step: null, message }] });
  let payload;
  try { payload = parseWritebackReport(reportText, command, { allowEmpty: isProvisional(tasks) }); } catch (error) { return fail(error.message); }
  const plan = planWriteback(tasks, payload, guardList);
  if (plan.errors.length > 0) return { ...result, ok: false, status: 'error', errors: plan.errors };
  const modified = payload.modified_tests || [];
  if (plan.text === tasks) return { ...result, ok: true, status: 'unchanged', plan: plan.plan, steps: plan.steps, modified_tests: modified };
  fs.writeFileSync(tasksFile, plan.text);
  return { ...result, ok: true, status: 'written', plan: plan.plan, steps: plan.steps, modified_tests: modified };
}

function runFormat(changeName, cwd) {
  const tasksFile = path.join(path.resolve(cwd), 'openspec', 'changes', changeName, 'tasks.md');
  const check = formatCheck(readFile(tasksFile, 'tasks.md'));
  return { mode: 'format', change: changeName, tasks: tasksFile, ok: check.format === 'current', status: check.format, signals: check.signals };
}

function containsSpecFile(dir) {
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return false;
  return fs.readdirSync(dir, { withFileTypes: true }).some(entry =>
    entry.isFile() || (entry.isDirectory() && containsSpecFile(path.join(dir, entry.name))));
}

/**
 * Read-only entry check for both Implement callers. Validate the name before any path use.
 * A refusal returns only its detail; each caller heads it with its own command.
 * `named: false` marks an invalid name, which the head must not repeat.
 */
function checkStartable(name, cwd) {
  const { isChangeName } = require('./change-document');
  if (!isChangeName(name) || name === 'archive') {
    return { ok: false, named: false, detail: 'pass a kebab-case change name other than archive.' };
  }
  const fail = detail => ({ ok: false, named: true, detail });
  const dir = path.join(cwd, 'openspec', 'changes', name);
  const missing = [];
  const required = ['proposal.md', 'tasks.md'];
  const specs = 'specs/ or .openspec.yaml with skip_specs: true';
  try {
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      return fail(`missing ${[...required, specs].join(', ')}.`);
    }
    for (const file of required) {
      if (!fs.statSync(path.join(dir, file), { throwIfNoEntry: false })?.isFile()) missing.push(file);
    }
    if (!containsSpecFile(path.join(dir, 'specs'))) {
      const meta = path.join(dir, '.openspec.yaml');
      const metadata = fs.statSync(meta, { throwIfNoEntry: false })?.isFile()
        ? require('./yaml-subset').parseYaml(fs.readFileSync(meta, 'utf8'))
        : {};
      if (!Object.hasOwn(metadata, 'skip_specs') || metadata.skip_specs !== true) missing.push(specs);
    }
    if (missing.length) return fail(`missing ${missing.join(', ')}.`);
    const tasks = fs.readFileSync(path.join(dir, 'tasks.md'), 'utf8');
    const text = require('./spec-scenarios').structuralLines(tasks).join('\n');
    const steps = parseSteps(text);
    const replan = `Run /sai-plan ${name} again to redo the design.`;
    if (isProvisional(tasks)) return fail(`its plan is incomplete: the plan RED has not written every step's tests yet. Run /sai-plan ${name} to finish it.`);
    if (formatCheck(text, steps).format === 'earlier') return fail(`its plan is in the earlier format. ${replan}`);
    if (!steps.length || steps.some(step => !step.hasTests && !step.hasClosure)) return fail(`its plan has no plan tests. ${replan}`);
    return { ok: true };
  } catch (error) {
    return fail(`cannot read the plan (${error.message}).`);
  }
}

// ---------------------------------------------------------------------------
// Net fold
// ---------------------------------------------------------------------------

function union(...lists) {
  return [...new Set([].concat(...lists))].sort((a, b) => a - b);
}

function stepsOf(state) {
  return state.via ? union(state.via.srcSteps, state.via.dstSteps) : union(state.steps);
}

/**
 * State per path key:
 *   {t:'A'|'M'|'D', steps}                      plain
 *   {t:'A'|'R', via:{src, srcSteps, dstSteps}}  rename destination
 *   {t:'X', existed, steps}                     moved-away marker on a source
 * An absent key is the empty state (never touched or netted to nothing).
 */
function fold(entries) {
  const states = new Map();
  const errors = [];
  const get = (p) => states.get(p) || { t: 'E' };
  const fail = (e, message) => errors.push({ line: e.line, step: e.step, message });
  const findVia = (src) => {
    for (const [key, st] of states) if (st.via && st.via.src === src) return key;
    return null;
  };

  for (const e of entries) {
    const p = e.path;
    const s = e.step;
    const st = get(p);

    if (e.generated) {
      for (const [key, previous] of states) if (previous.generated && declarationsOverlap(previous.generated, e.generated)) fail(e, `overlapping generated families: ${key} and ${p}`);
      if (st.t !== 'E') fail(e, `generated family collides with affected path: ${p}`);
      states.set(p, { t: 'A', steps: [s], generated: e.generated });
      continue;
    }

    if (e.token === 'A') {
      if (st.t === 'E') states.set(p, { t: 'A', steps: [s] });
      else if (st.t === 'D') states.set(p, { t: 'M', steps: union(st.steps, [s]) });
      else if (st.t === 'X') {
        const dstKey = findVia(p);
        states.set(p, { t: st.existed ? 'M' : 'A', steps: union(st.steps, [s]) });
        if (dstKey !== null) {
          // The rename dissolves: the destination emits A on its own arc.
          states.set(dstKey, { t: 'A', steps: union(states.get(dstKey).via.dstSteps) });
        }
      } else fail(e, `illegal transition: A on '${p}' which already exists (state ${st.t})`);
    } else if (e.token === 'M') {
      if (st.t === 'E') states.set(p, { t: 'M', steps: [s] });
      else if (st.via) st.via.dstSteps = union(st.via.dstSteps, [s]);
      else if (st.t === 'A' || st.t === 'M') st.steps = union(st.steps, [s]);
      else fail(e, `illegal transition: M on '${p}' which ${st.t === 'D' ? 'was deleted' : 'was moved away'}`);
    } else if (e.token === 'D') {
      if (st.t === 'E') states.set(p, { t: 'D', steps: [s] });
      else if (st.t === 'M') states.set(p, { t: 'D', steps: union(st.steps, [s]) });
      else if (st.t === 'A' && !st.via) states.delete(p);
      else if (st.via && st.t === 'A') {
        states.delete(p);
        states.set(st.via.src, { t: 'E' });
      } else if (st.via) {
        const all = union(st.via.srcSteps, st.via.dstSteps, [s]);
        states.delete(p);
        states.set(st.via.src, { t: 'D', steps: all });
      } else fail(e, `illegal transition: D on '${p}' which ${st.t === 'D' ? 'was already deleted' : 'was moved away'}`);
    } else {
      renameEntry(e);
    }
  }

  function renameEntry(e) {
    const src = e.src;
    const dstKey = e.path;
    const s = e.step;
    const from = get(src);
    const dst = get(dstKey);
    if (from.t === 'D') return fail(e, `illegal transition: R from '${src}' which was deleted`);
    if (from.t === 'X') return fail(e, `illegal transition: R from '${src}' which was moved away`);
    if (dst.t === 'A' || dst.t === 'M' || dst.t === 'R' || dst.t === 'X') {
      return fail(
        e,
        dst.t === 'X'
          ? `unsupported transition: R onto '${dstKey}' which was moved away earlier (not covered by the fold table)`
          : `illegal transition: R onto '${dstKey}' which already exists`
      );
    }
    // Source-side facts.
    let viaSrc;
    let srcSteps;
    let dstSteps;
    let created; // the moved file was created by this change
    let existedAtBaseline;
    if (from.via) {
      viaSrc = from.via.src;
      srcSteps = from.via.srcSteps;
      dstSteps = union(from.via.dstSteps, [s]);
      created = from.t === 'A';
      existedAtBaseline = false;
    } else {
      viaSrc = src;
      srcSteps = from.t === 'E' ? [] : from.steps;
      dstSteps = [s];
      created = from.t === 'A';
      existedAtBaseline = from.t !== 'A';
    }
    if (dst.t === 'D') {
      // The destination existed at the baseline: no merge.
      const all = union(srcSteps, dstSteps);
      states.set(dstKey, { t: 'M', steps: union(dst.steps, [s]) });
      if (from.via) {
        states.set(src, { t: 'X', existed: false, steps: [] });
        if (from.t === 'A') states.set(viaSrc, { t: 'E' });
        else states.set(viaSrc, { t: 'D', steps: all });
      } else if (created) states.delete(src);
      else states.set(src, { t: 'D', steps: all });
      return undefined;
    }
    states.set(dstKey, { t: created ? 'A' : 'R', via: { src: viaSrc, srcSteps, dstSteps } });
    if (from.via) {
      states.set(src, { t: 'X', existed: false, steps: [] });
    } else {
      states.set(src, { t: 'X', existed: existedAtBaseline, steps: srcSteps });
    }
    return undefined;
  }

  const lines = [];
  for (const [key, st] of states) {
    if (st.t === 'E' || st.t === 'X') continue;
    const steps = stepsOf(st)
      .map((n) => `Step ${n}`)
      .join(', ');
    if (st.t === 'R') lines.push({ key, text: `R ${st.via.src} -> ${key} (${steps})` });
    else lines.push({ key, text: `${st.t} ${key}${st.generated ? ` — generated count=${st.generated.count}` : ''} (${steps})` });
  }
  lines.sort((a, b) => Buffer.compare(Buffer.from(a.key, 'utf8'), Buffer.from(b.key, 'utf8')));
  return { lines: lines.map((l) => l.text), errors };
}

// ---------------------------------------------------------------------------
// design.md manifest section
// ---------------------------------------------------------------------------

function findManifest(designLines, heading = MANIFEST_HEADING) {
  const start = designLines.findIndex((l) => l.trim() === heading);
  if (start === -1) return null;
  const level = heading.match(/^#+/)[0].length;
  let end = designLines.length;
  for (let i = start + 1; i < designLines.length; i++) {
    if (new RegExp(`^#{1,${level}}\\s`).test(designLines[i])) {
      end = i;
      break;
    }
  }
  return { start, end };
}

function persistedBody(designLines, loc) {
  return designLines
    .slice(loc.start + 1, loc.end)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '');
}

function renderBody(lines) {
  return lines.length === 0 ? [EMPTY_LINE] : lines.map((line) => `- ${line}`);
}

// A missing manifest goes at the end of `## Target State`. A design written
// before the Architecture Snapshot was retired still carries that subsection,
// and the manifest then goes after it.
function insertionPoint(designLines) {
  const snap = designLines.findIndex((l) => l.trim() === '### Architecture Snapshot');
  const target = designLines.findIndex((l) => l.trim() === '## Target State');
  const from = snap !== -1 ? snap : target;
  if (from === -1) return -1;
  for (let i = from + 1; i < designLines.length; i++) {
    if (/^##\s/.test(designLines[i]) && !/^###/.test(designLines[i])) return i;
  }
  return designLines.length;
}

// A missing manifest of tasks.md goes before `## Implementation Context`, else at the end.
function tasksInsertionPoint(lines) {
  const at = lines.findIndex((l) => /^##\s+Implementation Context\s*$/.test(l.trim()));
  return at === -1 ? lines.length : at;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function readFile(file, label) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new ToolError(`cannot read ${label}: ${file}`);
  }
}

function run(mode, changeName, cwd) {
  const dir = path.join(path.resolve(cwd), 'openspec', 'changes', changeName);
  const tasksFile = path.join(dir, 'tasks.md');
  const designFile = path.join(dir, 'design.md');
  const tasks = readFile(tasksFile, 'tasks.md');

  const { entries, errors: parseErrors, sentinels } = extractEntries(tasks);
  const result = { mode, change: changeName, tasks: tasksFile, design: designFile };
  if (parseErrors.length > 0) return { ...result, ok: false, status: 'error', errors: parseErrors };
  // No step carries **Files Affected**: every step has tests, so every file passes through the plan RED.
  const allTested = entries.length === 0 && sentinels === 0 && parseSteps(tasks).length > 0;
  if (entries.length === 0 && sentinels === 0 && !allTested) {
    return {
      ...result,
      ok: false,
      status: 'error',
      errors: [{ line: 0, step: null, message: 'tasks.md has no `## Step N` section to fold' }],
    };
  }
  const folded = fold(entries);
  if (folded.errors.length > 0) return { ...result, ok: false, status: 'error', errors: folded.errors };
  const body = allTested ? [RED_LINE] : renderBody(folded.lines);
  result.lines = body;

  // The manifest lives in tasks.md; a plan of the earlier format keeps it in design.md.
  let design = null;
  try { design = fs.readFileSync(designFile, 'utf8'); } catch (err) { design = null; }
  const earlier = design !== null && (findManifest(design.split(/\r?\n/)) !== null || design.split(/\r?\n/).some((l) => l.trim() === '## Target State'));
  const hostText = earlier ? design : tasks;
  const hostFile = earlier ? designFile : tasksFile;
  const heading = earlier ? MANIFEST_HEADING : TASKS_MANIFEST_HEADING;
  result.manifest = hostFile;

  const nl = hostText.includes('\r\n') ? '\r\n' : '\n';
  const hostLines = hostText.split(/\r?\n/);
  const loc = findManifest(hostLines, heading);

  if (mode === 'verify') {
    if (!loc) return { ...result, ok: false, status: 'missing', divergence: earlier ? 'design.md has no `### File Manifest`' : 'tasks.md has no `## File Manifest` section' };
    const persisted = persistedBody(hostLines, loc);
    const same =
      persisted.length === body.length && persisted.every((l, i) =>
        l === body[i] || (body[i].startsWith('- ') && l === body[i].slice(2)));
    if (same) return { ...result, ok: true, status: 'match' };
    return { ...result, ok: false, status: 'diverged', expected: body, persisted };
  }

  const block = [heading, '', ...body, ''];
  let next;
  if (loc) {
    const persisted = persistedBody(hostLines, loc);
    if (persisted.length === body.length && persisted.every((l, i) => l === body[i])) {
      return { ...result, ok: true, status: 'unchanged' };
    }
    next = [...hostLines.slice(0, loc.start), ...block, ...hostLines.slice(loc.end)];
  } else if (earlier) {
    const at = insertionPoint(hostLines);
    let head = hostLines.slice(0, at);
    while (head.length > 0 && head[head.length - 1].trim() === '') head.pop();
    next = [...head, '', ...block, ...hostLines.slice(at)];
  } else {
    const at = tasksInsertionPoint(hostLines);
    let head = hostLines.slice(0, at);
    while (head.length > 0 && head[head.length - 1].trim() === '') head.pop();
    const tail = hostLines.slice(at);
    next = [...head, '', ...block, ...(tail.length > 0 ? tail : [])];
  }
  fs.writeFileSync(hostFile, next.join(nl));
  return { ...result, ok: true, status: 'written' };
}

function render(result) {
  const out = [];
  if (result.status === 'error') {
    out.push(`file-manifest ${result.mode}: FAILED — no changes written`);
    for (const e of result.errors) {
      out.push(`  tasks.md${e.line ? `:${e.line}` : ''}${e.step ? ` (Step ${e.step})` : ''}: ${e.message}`);
    }
  } else if (result.mode === 'format') {
    out.push(`file-manifest format: ${result.status}${result.signals.length ? ` (${result.signals.join('; ')})` : ''}`);
  } else if (result.mode === 'writeback') {
    out.push(`file-manifest writeback: ${result.status} (${result.steps.length} step${result.steps.length === 1 ? '' : 's'})`);
  } else if (result.status === 'missing') {
    out.push(`file-manifest verify: ${result.divergence}`);
  } else if (result.status === 'diverged') {
    out.push('file-manifest verify: the persisted File Manifest diverges from the fold');
    out.push('  expected:');
    for (const l of result.expected) out.push(`    ${l}`);
    out.push('  persisted:');
    for (const l of result.persisted) out.push(`    ${l}`);
  } else {
    out.push(`file-manifest ${result.mode}: ${result.status} (${result.lines.length} line${result.lines.length === 1 ? '' : 's'})`);
  }
  return out.join('\n');
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  let opts;
  try {
    opts = parseArgs(argv);
    if (opts.help) {
      process.stdout.write(usage() + '\n');
      return 0;
    }
    const [mode, changeName, ...extra] = opts.positional;
    if (!mode || !USAGE.subcommands[mode]) throw new ToolError('sub-command required: fold, verify, format, startable, or writeback');
    if (!changeName) throw new ToolError('change name required');
    if (extra.length > 0) throw new ToolError(`unexpected argument: ${extra[0]}`);
    if (mode !== 'writeback' && (opts.inputFile || opts.guards.length > 0 || opts.reportCommand)) {
      throw new ToolError('--input-file, --guard and --report-command belong to writeback');
    }
    if (mode === 'startable') {
      const entry = checkStartable(changeName, opts.cwd);
      const verdict = entry.ok ? { ok: true } : { ok: false, message: `${entry.named ? `Cannot fix ${changeName}` : 'Cannot fix'}: ${entry.detail}` };
      process.stdout.write((opts.json ? JSON.stringify(verdict) : verdict.message ?? 'file-manifest startable: ready') + '\n');
      return verdict.ok ? 0 : 1;
    }
    const result = mode === 'format'
      ? runFormat(changeName, opts.cwd)
      : mode === 'writeback'
        ? runWriteback(changeName, opts.cwd, opts.inputFile, opts.guards, opts.reportCommand)
        : run(mode, changeName, opts.cwd);
    process.stdout.write((opts.json ? JSON.stringify(result, null, 2) : render(result)) + '\n');
    return result.ok ? 0 : 1;
  } catch (err) {
    if (err instanceof ToolError) {
      process.stderr.write(`file-manifest: ${err.message}\n${err.code === 2 ? usage() + '\n' : ''}`);
      return err.code;
    }
    throw err;
  }
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { USAGE, extractEntries, fold, run, main, EMPTY_LINE, RED_LINE, PLAN_INCOMPLETE_MARKER, isProvisional, parseDeclaration, declarationsOverlap, parseSteps, formatCheck, checkStartable, planWriteback, parseWritebackReport };
