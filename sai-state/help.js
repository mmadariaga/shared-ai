'use strict';

// help — the per-machine help of `sai-state --help <machineId>`. Each machine
// module exports a `HELP` descriptor beside its code, so the contract an agent
// reads is written next to the transitions it describes:
//
//   {
//     summary:    one line: what the machine holds,
//     stages:     the stage ids, in order (optional),
//     intents:    [[emit form, effect]] — events that carry `intent` (optional),
//     events:     [[event shape, effect]] — events without `intent` (optional),
//     rejections: { LITERAL: meaning } — `rejected` values, exit 0, state unchanged (optional),
//     warnings:   { LITERAL: meaning } — `warnings` values (optional),
//     notes:      [line] (optional),
//   }
//
// The step and run machine families share their vocabulary: `stepMachineHelp`
// and `runMachineHelp` build their descriptors from the factory options.

function section(title, rows) {
  if (!rows || rows.length === 0) return [];
  const lines = ['', `${title}:`];
  for (const [left, right] of rows) {
    lines.push(`  ${left}`);
    if (right) lines.push(`      ${right}`);
  }
  return lines;
}

/** The text block of one machine's help. */
function render(machineId, help) {
  const lines = [`${machineId} — ${help.summary}`];
  if (Array.isArray(help.stages) && help.stages.length > 0) lines.push('', `Stages: ${help.stages.join(', ')}`);
  lines.push(...section('Intents (--set intent=<name>, plus the fields shown)', help.intents));
  lines.push(...section('Events', help.events));
  lines.push(...section('Rejections (`rejected`, exit 0, state unchanged)', Object.entries(help.rejections || {})));
  lines.push(...section('Warnings (`warnings`)', Object.entries(help.warnings || {})));
  if (Array.isArray(help.notes) && help.notes.length > 0) lines.push('', 'Notes:', ...help.notes.map((note) => `  ${note}`));
  return lines.join('\n');
}

/** The descriptor of a linear step machine (`createLinearStepMachine`). */
function stepMachineHelp({ steps, summary }) {
  return {
    summary: summary || 'linear step machine: advance-only routing of one worker\'s step files.',
    stages: steps.concat(['done']),
    events: [
      ['--progress --report-dir <dir> --report-file <path> --report-hash <sha256>',
        'verifies the worker progress report (containment, symbolic links, sha256), validates it, and marks its declared step ids done; a refused report answers validation.outcome delivery-failed and advances nothing'],
      ['--progress --input-file <path>   ({"event": "progress", "step_ids": [...], "changed_files": [...]})',
        'validates the progress payload and marks its declared step ids done; an invalid payload (non-JSON included) is an invalid verdict, exit 1, discriminated by validation.ok'],
      ['{"step_ids": [...]}   (--add step_ids=<id> ...)', 'marks the declared ids done, in canonical order; marks are never reopened'],
    ],
    rejections: {
      UNKNOWN_STEP_ID: 'the report names an id the machine does not declare; nothing is applied, unknown_ids lists the ids, and next carries the unchanged active pointer: re-steer the worker with it',
    },
    notes: [
      'reset returns {stage, next} for the first filed step; the first step is fileless (follow: none).',
      'The stage is the first step not yet done; done returns next.follow none, which is terminal.',
    ],
  };
}

const RUN_CORE_EVENTS = Object.freeze([
  ['start {dir}', 'opens the run; dir is the run directory; a completed or stopped run starts fresh'],
  ['attempt {obstacle}', 'spends one of the obstacle\'s 3 attempts; a fourth answers rejected exhaustion with exhausted: <obstacle>'],
  ['escalate {obstacle}', 'the run waits for the user\'s answer'],
  ['answer {obstacle, choice}', 'choice continue resets the obstacle and resumes the run; stop stops it'],
  ['record {ref, path}', 'appends the path to the list of the ref kind'],
  ['close {outcome}', 'outcome: completed | escalated | stopped'],
  ['status {}', 'changes nothing; returns the run view'],
]);

/**
 * The descriptor of a run machine (`createRunMachine`): the core events, then the
 * machine's own (`events`, which replace a core event of the same name), its record
 * kinds (`refs`), and its closed choices (`choices`, each an event of the field's name).
 */
function runMachineHelp({ summary, events = [], refs = [], choices = {}, rejections = {}, warnings = {}, notes = [] }) {
  const nameOf = (shape) => shape.split(' ')[0];
  // A machine row replaces the core row of the same event, except `record`, whose
  // machine rows (such as the worker registration) add to the core one.
  const replaces = (shape) => nameOf(shape) !== 'record' && RUN_CORE_EVENTS.some((row) => nameOf(row[0]) === nameOf(shape));
  const own = new Map(events.filter(([shape]) => replaces(shape)).map((row) => [nameOf(row[0]), row]));
  const core = RUN_CORE_EVENTS.map((row) => {
    const name = nameOf(row[0]);
    if (name === 'record' && refs.length > 0) return [row[0], `${row[1]}; ref: ${refs.join(' | ')}`];
    return own.has(name) ? own.get(name) : row;
  });
  const extra = events.filter(([shape]) => !replaces(shape));
  const choiceRows = Object.entries(choices).map(([field, values]) => [`${field} {value}`, `closed choice: ${values.join(' | ')} ('' until answered); an explicit later value replaces it`]);
  return {
    summary,
    stages: ['idle', 'running', 'escalated', 'completed', 'stopped'],
    events: core.concat(extra, choiceRows),
    rejections: Object.assign({
      ALREADY_RUNNING: 'start while the run is running or escalated',
      exhaustion: 'an attempt past the obstacle\'s 3: exhausted names the obstacle; escalate it to the user',
    }, rejections),
    warnings,
    notes: [
      'Send an event as --set kind=<kind> plus one --set <field>=<value> per field (--set-path <field>="<path>" for a path), or as JSON in an input file.',
      'Any other rejection is a sentence naming the cause (for example `run is not running`); the state is unchanged. Every response carries budgets.',
    ].concat(notes),
  };
}

module.exports = { render, stepMachineHelp, runMachineHelp };
