'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { privateChild } = require('./private-child.js');

const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const DIGEST = /^[0-9a-f]{64}$/;
const OWNER_FILE = '.sai-implement-owner';
const TARGET_FILE = 'publication-target.json';
const ANSWERS_FILE = 'answers.txt';
const PUBLICATION = ['yes', 'no', 'draft'];
const EXPERT = ['no', 'auto', 'ask'];
const ARCHIVE = ['yes', 'no'];
const TARGET_KEYS = ['provider', 'host', 'repository_id', 'source', 'base', 'remote', 'push_url'];
const active = run => ['running', 'escalated'].includes(run.status);
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const writeNew = (file, text) => fs.writeFileSync(file, text, { flag: 'wx', mode: 0o600 });

function gitResult(cwd, args, optionalStatus) {
  const result = spawnSync('git', args, {
    cwd, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status === optionalStatus) return null;
  if (result.status !== 0) throw new Error(result.error?.message || result.stderr?.trim() || `git ${args[0]} failed`);
  return result.stdout;
}

function gitIdentity(cwd) {
  const worktree = fs.realpathSync(gitResult(cwd, ['rev-parse', '--show-toplevel']).replace(/\r?\n$/, ''));
  const gitDir = fs.realpathSync(gitResult(worktree, ['rev-parse', '--absolute-git-dir']).replace(/\r?\n$/, ''));
  const { dev, ino } = fs.statSync(gitDir);
  const head = gitResult(worktree, ['rev-parse', '--verify', 'HEAD']).trim();
  if (!SHA.test(head)) throw new Error('Git did not return a valid HEAD');
  const ref = spawnSync('git', ['symbolic-ref', '--quiet', '--short', 'HEAD'], { cwd: worktree, encoding: 'utf8' });
  const branch = ref.status === 0 ? ref.stdout.trim() : null;
  return { owner: { worktree, gitDir, dev, ino }, head, branch };
}

function ownsWorktree(saved, current) {
  return saved && Object.keys(current).every(key => saved[key] === current[key]);
}

function validTarget(target) {
  return target && typeof target === 'object' && !Array.isArray(target) &&
    Object.keys(target).length === TARGET_KEYS.length &&
    TARGET_KEYS.every(key => (key === 'repository_id' && Number.isSafeInteger(target[key]) && target[key] > 0) ||
      (typeof target[key] === 'string' && target[key].trim() && !/[\r\n\0]/.test(target[key])));
}

function regular(file, optional = false) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat && optional) return false;
  if (!stat?.isFile() || (process.getuid && (stat.uid !== process.getuid() || stat.nlink !== 1))) {
    throw new Error(`Not a private regular run file: ${file}`);
  }
  return true;
}

function ownedDir(root, dir, marker, transfer) {
  if (!dir) return null;
  const found = privateChild(root, dir);
  if (!found) return null;
  if (transfer) transfer.checkTransferDir(dir);
  const file = path.join(dir, transfer?.IMPLEMENT_OWNER ?? OWNER_FILE);
  regular(file);
  if (fs.readFileSync(file, 'utf8') !== marker) throw new Error(`Directory ownership cannot be verified: ${dir}`);
  return found;
}

function verifyReportDirectory({ result, marker }, root, transfer) {
  const { run } = result;
  const last = run.report_dirs.at(-1);
  // A disposed worker leaves its directory as a `.retired` copy (dispose.js); the next worker opens a new one.
  if (active(run) && !(last && fs.existsSync(`${last}.retired`)) && !ownedDir(root, last, marker, transfer)) {
    throw new Error('The held Implement report directory is missing; rerun the composing command to recover it');
  }
}

function savedTarget(run, dir, binding) {
  if (!dir || !binding.targetDigest || !['yes', 'draft'].includes(run.publication)) return null;
  const file = path.join(dir, TARGET_FILE);
  try {
    if (!regular(file, true)) return null;
    const text = fs.readFileSync(file, 'utf8');
    if (digest(text) !== binding.targetDigest) return null;
    const { choice, authorized_target: target } = JSON.parse(text);
    return choice === run.publication && validTarget(target) ? target : null;
  } catch {
    return null;
  }
}

const REPORTS = ['review', 'security', 'performance', 'accessibility'];

// The answers each caller resolves at inspection, and the project setting each falls back to.
const ANSWER_FIELDS = {
  build: { publication: PUBLICATION, expert: EXPERT, archive: ARCHIVE },
  'deep-review': { expert: EXPERT },
};
const SETTING_KEYS = {
  build: { publication: 'pr.publishAfterRun', expert: 'expert.build' },
  'deep-review': { expert: 'expert.deepReview' },
};
// Unattended defaults (Build only, with --unattended): a publication left unanswered publishes a PR ready for review,
// an expert left unset, or set to `ask` by the project, runs `auto`, and an archive left unanswered does not archive.
// A recorded `ask` stays recorded, with `applied: 'auto'`.
const UNATTENDED_DEFAULTS = { build: { publication: 'yes', expert: 'auto', archive: 'no' } };

function resolveAnswers(args, recorded, readSettings, cwd) {
  const questions = [];
  const answers = {};
  const replacements = {};
  const keys = SETTING_KEYS[args.caller];
  const unattended = args.caller === 'build' && args.unattended === true;
  for (const [field, values] of Object.entries(ANSWER_FIELDS[args.caller])) {
    const saved = recorded?.[field === 'expert' ? 'expert_answer' : field];
    const flag = args[field];
    if (flag) {
      answers[field] = { value: flag, source: 'flag' };
      if (values.includes(saved) && flag !== saved) replacements[field] = { previous: saved, value: flag };
    } else if (unattended && saved === 'ask') {
      answers[field] = { value: 'ask', applied: 'auto', source: 'recorded' };
    } else if (values.includes(saved)) {
      answers[field] = { value: saved, source: 'recorded' };
    } else {
      questions.push(field);
    }
  }
  // The archive answer has no settings key, so its question alone reads no settings.
  const settings = questions.some(field => keys[field]) ? readSettings({ cwd }) : { values: {}, warnings: [] };
  for (const field of questions.filter(name => keys[name])) {
    const key = keys[field];
    const value = settings.values[key];
    if ((field === 'expert' ? EXPERT : ['yes', 'no']).includes(value) && !(unattended && value === 'ask')) {
      answers[field] = { value, source: 'setting', key };
    }
  }
  if (unattended) {
    for (const field of questions.filter(name => !answers[name])) {
      answers[field] = { value: UNATTENDED_DEFAULTS.build[field], source: 'unattended' };
    }
  }
  return { answers, replacements, questions: questions.filter(field => !answers[field]), warnings: settings.warnings, notices: settings.notices ?? [] };
}

// A refusal of saved state the inspection cannot verify; the caller names the preserved session file.
function preservedRefusal(message) {
  return Object.assign(new Error(message), { preserved: true });
}

function inspectImplement({ args, identity, record, state, root, readSettings }) {
  const { run, budgets } = state;
  const binding = record?.implementBinding;
  const snapshot = state.snapshot.state;
  const initialized = Object.entries(snapshot).some(([field, value]) => (
    field === 'stage' ? value !== 'idle' : typeof value === 'string' ? Boolean(value) : Object.keys(value).length > 0
  ));
  if (binding || initialized) {
    if (!ownsWorktree(binding?.owner, identity.owner) || !DIGEST.test(binding?.generation) || !DIGEST.test(binding?.invocation)) {
      throw preservedRefusal('The saved Implement run belongs to a different worktree or has no verifiable worktree binding');
    }
  }
  if ((!run.build_owner && (active(run) || run.build_base || run.build_dir)) ||
      (run.build_owner && (!['build', 'deep-review'].includes(run.build_owner) || !SHA.test(run.build_base))) ||
      (run.build_head && !SHA.test(run.build_head))) {
    throw preservedRefusal('The saved Implement run has inconsistent build state');
  }
  const marker = binding ? `${binding.generation}\n` : '';
  const buildDir = ownedDir(root, run.build_dir, marker);
  const runDir = ownedDir(root, run.dir, marker);
  if (active(run) && !runDir) throw preservedRefusal('The active Implement run directory is missing');
  const conflict = Boolean(run.build_owner && run.build_owner !== args.caller);
  let continuity = conflict ? 'conflict' : 'new';
  if (!conflict && run.build_base) {
    const ancestor = gitResult(identity.owner.worktree, ['merge-base', '--is-ancestor', run.build_base, identity.head], 1) !== null;
    const checkpointMismatch = args.caller === 'build' && run.expert_checkpoint && identity.head !== run.build_head;
    continuity = ancestor && !checkpointMismatch ? 'retry' : 'start-over';
  }
  const result = { run, budgets, continuity, generation: binding?.invocation ?? null };
  if (!conflict && readSettings) {
    Object.assign(result, resolveAnswers(args, continuity === 'retry' ? run : null, readSettings, identity.owner.worktree));
    if (result.answers.publication?.source === 'recorded') {
      const target = savedTarget(run, buildDir, binding);
      result.authorized_target = target?.source === identity.branch ? target : null;
    }
  }
  return { result, buildDir, runDir, marker };
}

function restoreSwaps({ root, run, marker, identity, runRestore, assertCurrent, allowClosedImplement, allowHistoricalBuildDir }) {
  for (const file of run.swaps) {
    try {
      const dir = path.dirname(file);
      if (!path.isAbsolute(file) || path.resolve(file) !== file ||
          (!allowHistoricalBuildDir && ![run.dir, run.build_dir].includes(dir))) {
        throw new Error('Swap is outside the recorded run directories');
      }
      const owned = ownedDir(root, dir, marker);
      // Implement removes its own directory after completing its step cycle.
      if (!owned && allowClosedImplement && dir === run.dir && run.status === 'completed') continue;
      if (!owned) throw new Error('Swap directory is missing');
      regular(file);
      assertCurrent();
      const restored = runRestore({ record: file, cwd: identity.owner.worktree, owned: true });
      if (!['restored', 'clean'].includes(restored.verdict)) throw new Error(JSON.stringify(restored));
    } catch (error) {
      throw new Error(`Cannot restore swap ${file}: ${error.message}`);
    }
  }
}

function unsquashed(run, identity) {
  if (!run.build_base) return [];
  const cwd = identity.owner.worktree;
  const ancestor = commit => gitResult(cwd, ['merge-base', '--is-ancestor', commit, identity.head], 1) !== null;
  try {
    // A worker can commit a step before the outer coordinator records build_head.
    // Include those commits on the same history, but not a replacement branch.
    const tip = ancestor(run.build_base) && (!run.build_head || ancestor(run.build_head)) ? identity.head : run.build_head;
    if (!tip) return [];
    return gitResult(cwd, ['log', '--oneline', `${run.build_base}..${tip}`])
      .trimEnd().split('\n').filter(Boolean);
  } catch {
    return run.build_head ? [run.build_head] : [];
  }
}

function discardImplement(context) {
  const { inspected, args, identity, transfer, tempRoot, root, machine, commit, record } = context;
  const { result: { run, continuity }, runDir, buildDir, marker } = inspected;
  if (continuity !== 'conflict') throw new Error('There is no conflicting run to discard');
  restoreSwaps({ ...context, run, marker });
  const commits = unsquashed(run, identity);
  const stopped = { ...machine.initialState, stage: run.status === 'idle' ? 'idle' : 'stopped' };
  const binding = {
    owner: record.implementBinding.owner,
    generation: crypto.randomBytes(32).toString('hex'),
    invocation: crypto.randomBytes(32).toString('hex'),
    branch: identity.branch,
  };
  // Persist retirement and answer invalidation together, before cleanup.
  const saved = commit(stopped, binding, { resetSteps: true });
  const warnings = [];
  for (const dir of new Set([...run.report_dirs, runDir, buildDir].filter(Boolean))) {
    try {
      const report = run.report_dirs.includes(dir);
      if (report && fs.existsSync(`${dir}.retired`)) transfer.close(dir);
      if (!ownedDir(root, dir, marker, report && transfer)) continue;
      tempRoot.removeInside(args.harness, dir);
    } catch (error) {
      warnings.push(`Left ${dir}: ${error.message}`);
    }
  }
  return { saved, commits, warnings };
}

function baseline(dir, cwd, excluded = []) {
  const file = path.join(dir, 'baseline-dirty.txt');
  // An untracked directory summary would also cover the excluded report when
  // another untracked file lives beside it. Keep the remaining paths exact.
  const paths = excluded.length
    ? ['--untracked-files=all', '--no-renames', '--', '.', ...excluded.map(value => `:(exclude,literal)${value}`)]
    : [];
  writeNew(file, gitResult(cwd, ['status', '--porcelain', ...paths]));
  return file;
}

function replaceFile(file, bytes) {
  const staged = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    writeNew(staged, bytes);
    fs.renameSync(staged, file);
  } finally {
    fs.rmSync(staged, { force: true });
  }
}

// One `field: previous → new (flag)` line per flag that replaced a valid answer the same run recorded.
function replacementLines(recorded, input) {
  if (!recorded) return '';
  const lines = [];
  if (PUBLICATION.includes(recorded.publication) && PUBLICATION.includes(input.publication) && input.publication !== recorded.publication) {
    lines.push(`publication: ${recorded.publication} → ${input.publication} (--publish)`);
  }
  if (EXPERT.includes(recorded.expert_answer) && input.expert !== recorded.expert_answer) {
    lines.push(`expert: ${recorded.expert_answer} → ${input.expert} (--expert)`);
  }
  if (ARCHIVE.includes(recorded.archive) && ARCHIVE.includes(input.archive) && input.archive !== recorded.archive) {
    lines.push(`archive: ${recorded.archive} → ${input.archive} (--archive)`);
  }
  return lines.map(line => `${line}\n`).join('');
}

function openImplement(context) {
  const { args, input, identity, inspected, machine, record, tempRoot, transfer, root, commit } = context;
  const { result, marker } = inspected;
  const { run, continuity } = result;
  const review = args.caller === 'deep-review';
  const fix = args.phase === 'fix';
  if (continuity === 'conflict' || (fix && continuity !== 'retry')) {
    throw new Error('The held run cannot be opened by this caller');
  }
  if (fix && input.expert !== run.expert_answer) throw new Error('The held expert answer changed after Deep Review prepared the run');
  if (fix && ![record.implementBinding.preparedHead, run.build_head].includes(identity.head)) {
    throw new Error('HEAD differs from the prepared review base and the last recorded review commit');
  }

  restoreSwaps({
    ...context, run, marker, allowClosedImplement: true,
    // An interruption after the squash can leave references to swaps in the
    // Build directory that build_reset dropped. Its marker still proves ownership.
    allowHistoricalBuildDir: Boolean(marker && !run.build_owner && !run.build_dir),
  });
  const retry = continuity === 'retry';
  const recovered = retry && active(run);
  const commits = continuity === 'start-over' ? unsquashed(run, identity) : [];
  const binding = retry ? { ...record.implementBinding } : {
    owner: identity.owner, generation: crypto.randomBytes(32).toString('hex'),
  };
  if (!fix) {
    binding.invocation = crypto.randomBytes(32).toString('hex');
    binding.branch = identity.branch;
    binding.preparedHead = identity.head;
  }
  let state = retry ? context.state.snapshot.state : machine.initialState;
  let buildDir = retry ? inspected.buildDir : null;
  let runDir = recovered ? inspected.runDir : null;
  let reportDir = null;
  const created = [];
  const cwd = identity.owner.worktree;
  let rollbackTarget;
  let clearTarget;

  function send(event) {
    const outcome = machine.transition(state, event);
    if (!outcome || outcome.rejected) throw new Error(outcome?.rejected || `Invalid Implement event: ${event.kind}`);
    state = outcome.state;
  }

  function mark(dir, report = false) {
    created.push({ dir, report });
    writeNew(path.join(dir, report ? transfer.IMPLEMENT_OWNER : OWNER_FILE), `${binding.generation}\n`);
    return dir;
  }

  function make(prefix) {
    return mark(tempRoot.makeTempDir(args.harness, `${prefix}-${args.name.slice(0, 48)}-`));
  }

  try {
    if (!buildDir) {
      if (fix) throw new Error('The Deep Review build directory was lost after review started; rerun Deep Review');
      buildDir = make('build');
      // Deep Review commits its reports through the build directory: a report that is dirty when the run
      // binds is the run's own output, never protected foreign work.
      const prefix = review ? gitResult(args.cwd, ['rev-parse', '--show-prefix']).replace(/\r?\n$/, '') : '';
      baseline(buildDir, cwd, review ? REPORTS.map(report => `${prefix}openspec/changes/${args.name}/${report}.md`) : []);
      send({ kind: 'build_dir', dir: buildDir });
    } else {
      regular(path.join(buildDir, 'baseline-dirty.txt'));
    }
    if (!retry) {
      send({ kind: 'build_base', commit: identity.head });
      send({ kind: 'build_owner', value: args.caller });
    }
    if (args.phase !== 'prepare') {
      if (!recovered) {
        runDir = make('implement');
        send({ kind: 'start', dir: runDir });
        const prefix = input.reports.length ? gitResult(args.cwd, ['rev-parse', '--show-prefix']).replace(/\r?\n$/, '') : '';
        const excluded = input.reports.map(report => `${prefix}${report}`);
        send({ kind: 'record', ref: 'baseline', path: baseline(runDir, cwd, excluded) });
      } else {
        const file = path.join(runDir, 'baseline-dirty.txt');
        if (run.baselines.at(-1) !== file) throw new Error('The saved Implement baseline is unverifiable');
        regular(file);
        reportDir = ownedDir(root, run.report_dirs.at(-1), marker, transfer);
      }
      if (!reportDir) {
        reportDir = mark(transfer.open(args.harness).dir, true);
        send({ kind: 'record', ref: 'report-dir', path: reportDir });
      }
    }
    send({ kind: 'expert_answer', value: input.expert });
    // The archive answer is recorded only by Build; a null answer (no --archive) leaves the field as the start cleared it.
    if (!review && input.archive) send({ kind: 'archive', value: input.archive });
    let target = null;
    if (!review) {
      if (input.publicationSource === 'recorded') {
        if (!retry || run.publication !== input.publication) throw new Error('The recorded publication answer no longer matches');
        target = savedTarget(run, inspected.buildDir, binding);
      } else {
        target = input.target;
      }
      // The input has already been validated. Opening also records answers on
      // escalated runs without answering or advancing their pending escalation.
      state = { ...state, publication: input.publication === 'skip' ? '' : input.publication };
      if (target && identity.branch !== target.source) target = null;
      const file = path.join(buildDir, TARGET_FILE);
      const text = target ? `${JSON.stringify({ choice: input.publication, authorized_target: target })}\n` : null;
      if (text && input.publicationSource !== 'recorded') {
        const previous = regular(file, true) ? fs.readFileSync(file) : null;
        context.assertCurrent();
        replaceFile(file, text);
        rollbackTarget = () => previous === null ? fs.unlinkSync(file) : replaceFile(file, previous);
      } else if (!text) {
        clearTarget = file;
      }
      binding.targetDigest = text ? digest(text) : null;
      // Saved evidence may have been serialized differently, but its original bytes remain authoritative.
      if (target && input.publicationSource === 'recorded') binding.targetDigest = record.implementBinding.targetDigest;
    }
    const saved = commit(state, binding, { resetSteps: !retry && !fix });
    const warnings = [];
    let answersFile = null;
    if (!review) {
      // The current invocation's flag replacements of a same-run recorded answer, rewritten on every
      // opening so a reused build directory never carries an earlier invocation's notices.
      answersFile = path.join(buildDir, ANSWERS_FILE);
      try { replaceFile(answersFile, replacementLines(retry ? run : null, input)); } catch (error) {
        try { fs.rmSync(answersFile, { force: true }); } catch { /* reported below */ }
        warnings.push(`Flag replacement notices could not be recorded: ${error.message}`);
        answersFile = null;
      }
    }
    if (clearTarget) {
      try { fs.rmSync(clearTarget, { force: true }); } catch (error) {
        warnings.push(`Obsolete publication evidence is invalidated but could not be removed: ${error.message}`);
      }
    }
    return {
      saved, mode: recovered ? 'recovered' : 'fresh', continuity, unsquashed: commits,
      report_dir: reportDir, authorized_target: target, answers_file: answersFile, warnings,
    };
  } catch (error) {
    if (rollbackTarget) {
      try { rollbackTarget(); } catch (cleanupError) {
        error.message += `; could not restore previous publication evidence: ${cleanupError.message}`;
      }
    }
    // Nothing publishes the opening state until every required resource exists.
    // Only directories allocated by this attempt can be orphaned here.
    for (const { dir, report } of created.reverse()) {
      try {
        if (report) transfer.close(dir);
        else tempRoot.removeInside(args.harness, dir);
      } catch (cleanupError) {
        error.message += `; left ${dir}: ${cleanupError.message}`;
      }
    }
    throw error;
  }
}

module.exports = { digest, preservedRefusal, validTarget, gitIdentity, inspectImplement, verifyReportDirectory, discardImplement, openImplement };
