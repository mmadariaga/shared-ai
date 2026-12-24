#!/usr/bin/env node

'use strict';

/**
 * worker-report-validator — deterministic validator for closed worker report payloads.
 *
 * Validates the closed payload shapes that a coordinator receives from a worker,
 * two kinds in all: terminal statuses (completed, needs_input, failed, cancelled)
 * and progress events. A `completed` report may carry an `outcome` that
 * distinguishes successful results; COMMAND_OUTCOMES below is the single source of
 * the values each command admits.
 *
 * Worker payloads carry no time field. The validator checks closed-shape field
 * presence and types and rejects malformed payloads without repair or inference.
 * Both kinds are closed: a key that is not part of the kind's shape (a terminal
 * report's base keys plus the role fields its command's table lists, or a progress
 * report's three keys) is rejected, and so is a key of the other kind. COMMAND_FIELDS
 * below is the single source of the role fields each command's reports carry.
 *
 * The verdict is timeless. The `validate` CLI response carries received_at (CLI
 * reception time in YYYY-MM-DDTHH:MM:SS±HH:MM form, local wall-clock with numeric
 * offset, never Z) as its first JSON key, and as a text suffix on valid results.
 * The time never alters the validation decision. Zone handling lives in received-at.js, the shared clock; the
 * coordinator never calls wall-clock time and forwards the verdict verbatim.
 *
 * Sub-commands:
 *   validate                   Read a closed payload from stdin and validate it.
 *   validate --report-dir <dir> --report-file <path> [--report-hash <sha256>]
 *                              Read a report file inside a private report directory and validate the
 *                              same bytes. A relative --report-file resolves against --report-dir before
 *                              the containment check; --report-hash adds a hash check for a shared artifact.
 *
 * Usage:
 *   node sai/tools/worker-report-validator.js validate --kind <kind> [--command <name>] --input-file <path> [--json] [--cwd <dir>]
 *
 * Without --kind the kind comes from the content: `event` makes a progress report and
 * `status` a terminal one; a payload with both keys or neither is invalid. A terminal
 * report needs --command (the table that closes its shape); a progress report takes none.
 *
 * Kinds:
 *   - terminal     Validate a terminal status payload (completed, needs_input, failed, cancelled)
 *   - progress     Validate a progress event payload
 *
 * Options:
 *   - --command <name>  The command whose role fields and `outcome` values a terminal report
 *                       may carry. Mandatory for --kind terminal. With --help it filters the help to the
 *                       schema head, that command's role fields, and its content example (an unknown name
 *                       exits 2); the help without --command lists every command, unchanged.
 *
 * Exit codes: 0 = validation passed; 1 = delivery or payload validation failed;
 * 2 = usage error or IO failure.
 */

const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const inputReader = require('./input-reader');
const { parseYaml } = require('./yaml-subset');
const usageKit = require('./usage');

/** Valid terminal statuses. */
const VALID_STATUSES = ['completed', 'needs_input', 'failed', 'cancelled'];

/** Valid failure classes for post-resolution failed outcomes. */
const VALID_FAILURE_CLASSES = [
  'blocking-contradiction',
  'validation-failed',
  'generation-error',
  'dispatch-failed',
  'envelope-contract-violation',
  'unclassified-worker-fault',
];

/** Payload kinds the validator admits. */
const VALID_KINDS = ['terminal', 'progress'];

/**
 * The `outcome` values a `completed` report may carry, per command: the single
 * source of the table. A command that lists no value admits no `outcome`.
 */
const COMMAND_OUTCOMES = Object.freeze({
  spec: [],
  design: [],
  implement: [],
  review: ['no-changes'],
  security: [],
  performance: [],
  accessibility: [],
  commit: [],
  archive: [],
  backfill: [],
  merge: [],
  'direct-build': [],
  'expert': [],
  'build-review': [],
});

/** The valid `--command` values, as every error about that flag states them. */
const COMMAND_VALUES = `[${Object.keys(COMMAND_OUTCOMES).join(', ')}]`;

const STRING = { kind: 'string' };
const STRING_LIST = { kind: 'string[]' };
const OBJECT_LIST = { kind: 'object[]' };
const OPTIONS = { kind: 'options' };
const BOOLEAN = { kind: 'boolean' };
const counts = (...keys) => ({ kind: 'counts', keys });
const records = (...keys) => ({ kind: 'records', keys });
const object = (...keys) => ({ kind: 'object', keys });
const oneOf = (...values) => ({ kind: 'enum', values });
const PLAN_TESTS = { kind: 'plan-tests' };
const FINDINGS = { kind: 'findings' };
const RECEIPTS = { kind: 'receipts' };

const RECEIPT_OUTCOMES = Object.freeze(['passed', 'nonzero']);
/** The closed verification receipt of a Plan producer, the identity of one signed proof record: each key with its form. */
const RECEIPT_FIELDS = Object.freeze({
  check: 'an approved check id',
  key_fingerprint: '64 lowercase hex characters',
  binding: '64 lowercase hex characters',
  output_digest: '64 lowercase hex characters',
  outcome: `one of [${RECEIPT_OUTCOMES.join(', ')}]`,
  exit_code: 'a non-negative integer',
});
const RECEIPT_KEYS = Object.freeze(Object.keys(RECEIPT_FIELDS));
const RECEIPT_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const RECEIPT_HEX = /^[0-9a-f]{64}$/;

/** The keys of one `plan_tests` item and of one entry of its `tests`. */
const PLAN_TESTS_KEYS = Object.freeze(['step', 'test_command', 'tests']);
const PLAN_TEST_KEYS = Object.freeze(['path', 'name', 'regression_guard']);

/** The closed severity set and finding keys of the expert report. */
const FINDING_SEVERITIES = Object.freeze(['High', 'Medium', 'Low']);
const FINDING_REQUIRED_KEYS = Object.freeze(['identifier', 'severity', 'location', 'issue', 'correction']);
const FINDING_KEYS = Object.freeze([...FINDING_REQUIRED_KEYS, 'paths']);

/**
 * The base fields of a terminal report, with their types, read by the errors and by --help alike.
 * `status` is checked against VALID_STATUSES. Every role field of COMMAND_FIELDS sits beside them.
 */
const TERMINAL_BASE_FIELDS = Object.freeze({
  summary: STRING,
  changed_files: STRING_LIST,
  outcome: STRING,
  question: STRING,
  options: OPTIONS,
});

/** Keys every terminal report may carry, whatever its command. */
const TERMINAL_BASE_KEYS = Object.freeze(['status', ...Object.keys(TERMINAL_BASE_FIELDS)]);

/** The fields of a progress report, with their types. */
const PROGRESS_FIELDS = Object.freeze({ event: STRING, step_ids: STRING_LIST, changed_files: STRING_LIST });

/** Keys of a progress report. */
const PROGRESS_KEYS = Object.freeze(Object.keys(PROGRESS_FIELDS));

/**
 * The role fields of each command's terminal reports: the single source of the
 * table, next to COMMAND_OUTCOMES. Each field has a type, the report statuses
 * that must carry it (`required`; `completed` means a completed report without an
 * `outcome`), and optionally the only statuses that may carry it (`only`). A key
 * that is neither a base key nor listed for the command is rejected.
 * `requiredWith` makes the field mandatory on a status when another key is present.
 * The validator's --help renders this table (`schemaNotes`), the only prose copy of it.
 */
const FAILURE_FIELDS = {
  failure_class: { type: oneOf(...VALID_FAILURE_CLASSES), only: ['failed'], requiredWith: { status: 'failed', key: 'resolved_change_name' } },
  unrecoverable: { type: BOOLEAN, only: ['failed'], requiredWith: { status: 'failed', key: 'resolved_change_name' } },
};
const PLAN_FIELDS = {
  step_ids: { type: STRING_LIST, required: ['completed'] },
  warnings: { type: records('spec_assertion', 'other_side', 'disagreement'), required: ['completed'] },
  notes: { type: STRING, required: ['completed'] },
  // The Plan producer's proof pointers: one per approved check it ran, each matching the signed record.
  verification_receipts: { type: RECEIPTS, only: ['completed'] },
  // Each out-of-scope fix the worker made under the out-of-scope-fixes policy: its file, change and reason.
  out_of_scope_fixes: { type: records('path', 'change', 'reason') },
};
const SPEC_FIELDS = {
  ...PLAN_FIELDS,
  research_files: { type: records('path', 'sha256'), required: ['completed'] },
};
const auditFields = (...keys) => ({
  report_path: { type: STRING, required: ['completed'] },
  counts: { type: counts(...keys), required: ['completed'] },
});
const COMMAND_FIELDS = Object.freeze({
  spec: SPEC_FIELDS,
  design: PLAN_FIELDS,
  implement: {
    test_command: { type: STRING, required: ['completed'] },
    notes: { type: STRING, required: ['completed'] },
    // The plan RED's per-step test facts and the existing tests it modified (ADR 0227a write-back).
    plan_tests: { type: PLAN_TESTS, only: ['completed'] },
    modified_tests: { type: records('path', 'reason'), only: ['completed'] },
    verification_receipts: { type: RECEIPTS, only: ['completed'] },
    out_of_scope_fixes: { type: records('path', 'change', 'reason') },
  },
  review: {
    review_path: { type: STRING, required: ['completed'] },
    counts: { type: counts('critical', 'high', 'medium', 'low', 'questions'), required: ['completed'] },
  },
  security: auditFields('critical', 'high', 'medium', 'low'),
  performance: auditFields('critical', 'high', 'medium', 'low', 'informational'),
  accessibility: auditFields('critical', 'high', 'medium', 'low', 'informational'),
  commit: {
    // The authorized commit that `commit.js apply --report` reads: the exact message, the amend
    // flag, and the sensitive-file list the user confirmed. Optional: a declined run is also completed;
    // `amend` is required beside `commit_message`, so an authorized amend is never silently dropped.
    commit_message: { type: STRING, only: ['completed'] },
    amend: { type: BOOLEAN, only: ['completed'], requiredWith: { status: 'completed', key: 'commit_message' } },
    acknowledged_sensitive_files: { type: STRING_LIST, only: ['completed'] },
  },
  archive: {
    resolved_change_name: { type: STRING, required: ['completed', 'needs_input'] },
    ...FAILURE_FIELDS,
  },
  backfill: {
    resolved_change_name: { type: STRING },
    draft_references: { type: records('path', 'sha256', 'destination'), only: ['completed'] },
    corrected_specs: { type: records('destination', 'content'), only: ['completed'] },
    ...FAILURE_FIELDS,
  },
  merge: {
    // Commit intent that cannot decide between two sides: the coordinator asks the user and continues the worker with the answer.
    escalations: { type: records('conflict_id', 'sides', 'recommendation'), only: ['completed'] },
    full_suite_tree: { type: { kind: 'tree-hash' }, only: ['completed'] },
    // The reviewer's findings of the final tree (reviewer mode); a resolving worker reports none.
    findings: { type: records('identifier', 'location', 'issue'), only: ['completed'] },
  },
  'direct-build': {
    resolved_change_name: { type: STRING },
    ...FAILURE_FIELDS,
  },
  'expert': {
    // The closed artifact review finding list of the reviewed product, and the
    // corrected change documents of document mode, each with its hash and name.
    findings: { type: FINDINGS, required: ['completed'] },
    corrected_documents: { type: records('path', 'sha256', 'change_name'), only: ['completed'] },
    verification_receipts: { type: RECEIPTS, only: ['completed'] },
    // The expert's revised test facts, in the implement worker's own shapes, so a
    // deterministic write-back reads them from the same closed fields.
    plan_tests: { type: PLAN_TESTS, only: ['completed'], pair: 'modified_tests' },
    modified_tests: { type: records('path', 'reason'), only: ['completed'], pair: 'plan_tests' },
  },
  'build-review': {
    // The review worker of the /sai-build review stage, in patch mode: each patch
    // is one change it made without a commit, with its justification, and a
    // continuation answers the code owner's retirements with counter-arguments.
    // `findings` lists the defects that need a test change, which the worker does
    // not patch; the coordinator keeps them as pending findings of the build.
    patches: { type: records('identifier', 'paths', 'justification'), only: ['completed'] },
    counters: { type: records('identifier', 'argument'), only: ['completed'] },
    findings: { type: records('identifier', 'location', 'issue'), only: ['completed'] },
  },
});

const { generateReceivedAt, RECEIVED_AT_PATTERN } = require('./received-at.js');

/** Usage error / tooling failure. Carries the exit code the caller sees. */
class ToolError extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

/**
 * Validate that a field is present and is a string.
 */
function validateStringField(payload, fieldName, errors) {
  if (!(fieldName in payload)) {
    errors.push(`${fieldName} is missing (expected ${describeType(STRING)})`);
  } else if (typeof payload[fieldName] !== 'string') {
    errors.push(`${fieldName} must be a string, got ${typeof payload[fieldName]}`);
  }
}

/**
 * Validate that a field is present and is an array of strings.
 */
function validateStringArray(payload, fieldName, errors) {
  if (!(fieldName in payload)) {
    errors.push(`${fieldName} is missing (expected ${describeType(STRING_LIST)})`);
  } else if (!Array.isArray(payload[fieldName])) {
    errors.push(`${fieldName} must be an array, got ${typeof payload[fieldName]}`);
  } else if (!payload[fieldName].every((v) => typeof v === 'string')) {
    errors.push(`${fieldName} must be an array of strings`);
  }
}

/**
 * Validate a closed option object ({label: string, value: string}).
 * Returns an error string or null when valid.
 */
function validateOptionObject(opt) {
  if (typeof opt !== 'object' || opt === null || !('label' in opt) || !('value' in opt)) {
    return 'options must be an array of objects with string label and value fields';
  }
  if (typeof opt.label !== 'string' || typeof opt.value !== 'string') {
    return 'each option must have string label and value';
  }
  return null;
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const describe = (value) => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value);

/**
 * Check one value against a field type. Returns an error string or null.
 */
function checkType(name, value, type) {
  switch (type.kind) {
    case 'tree-hash':
      return typeof value === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value) ? null : `${name} must be a git tree hash`;
    case 'string':
      return typeof value === 'string' ? null : `${name} must be a string, got ${describe(value)}`;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${name} must be a boolean, got ${describe(value)}`;
    case 'string[]':
      if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
      return value.every((v) => typeof v === 'string') ? null : `${name} must be an array of strings`;
    case 'object[]':
      if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
      return value.every(isRecord) ? null : `${name} must be an array of objects`;
    case 'enum':
      return type.values.includes(value)
        ? null
        : `${name} must be one of [${type.values.join(', ')}], got "${value}"`;
    case 'counts': {
      if (!isRecord(value)) return `${name} must be an object, got ${describe(value)}`;
      const keys = Object.keys(value);
      if (keys.length !== type.keys.length || !type.keys.every((k) => keys.includes(k))) {
        return `${name} must have exactly the keys [${type.keys.join(', ')}] (non-negative integers)`;
      }
      const bad = type.keys.find((k) => !Number.isInteger(value[k]) || value[k] < 0);
      return bad ? `${name}.${bad} must be a non-negative integer` : null;
    }
    case 'object': {
      if (!isRecord(value)) return `${name} must be an object, got ${describe(value)}`;
      const keys = Object.keys(value);
      if (keys.length !== type.keys.length || !type.keys.every((k) => keys.includes(k))) {
        return `${name} must have exactly the keys [${type.keys.join(', ')}] (strings)`;
      }
      return type.keys.every((k) => typeof value[k] === 'string') ? null : `${name} must have string values`;
    }
    case 'records': {
      if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
      for (const [index, item] of value.entries()) {
        if (!isRecord(item)) return `${name}[${index}] must be an object`;
        const keys = Object.keys(item);
        if (keys.length !== type.keys.length || !type.keys.every((k) => keys.includes(k))) {
          return `${name}[${index}] must have exactly the keys [${type.keys.join(', ')}] (strings)`;
        }
        if (!type.keys.every((k) => typeof item[k] === 'string')) return `${name}[${index}] must have string values`;
      }
      return null;
    }
    case 'plan-tests': {
      if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
      for (const [index, item] of value.entries()) {
        const at = `${name}[${index}]`;
        if (!isRecord(item)) return `${at} must be an object`;
        const extra = Object.keys(item).find((k) => !PLAN_TESTS_KEYS.includes(k));
        if (extra) return `${at} has the unknown key ${extra}; its keys are [${PLAN_TESTS_KEYS.join(', ')}]`;
        if (!Number.isInteger(item.step) || item.step < 1) return `${at}.step must be a positive integer`;
        if (typeof item.test_command !== 'string' || item.test_command === '') return `${at}.test_command must be a non-empty string`;
        if (!Array.isArray(item.tests) || item.tests.length === 0) return `${at}.tests must be a non-empty array`;
        for (const [n, test] of item.tests.entries()) {
          const where = `${at}.tests[${n}]`;
          if (!isRecord(test)) return `${where} must be an object`;
          const bad = Object.keys(test).find((k) => !PLAN_TEST_KEYS.includes(k));
          if (bad) return `${where} has the unknown key ${bad}; its keys are [${PLAN_TEST_KEYS.join(', ')}]`;
          if (typeof test.path !== 'string' || test.path === '') return `${where}.path must be a non-empty string`;
          if (typeof test.name !== 'string' || test.name === '') return `${where}.name must be a non-empty string`;
          if ('regression_guard' in test && typeof test.regression_guard !== 'boolean') return `${where}.regression_guard must be a boolean`;
        }
      }
      return null;
    }
    case 'receipts': {
      // The closed verification receipt list of a Plan producer: the exact identity fields of
      // one signed proof record. It is a pointer, never an inline proof of execution.
      if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
      for (const [index, item] of value.entries()) {
        const at = `${name}[${index}]`;
        if (!isRecord(item)) return `${at} must be an object`;
        const extra = Object.keys(item).find(key => !RECEIPT_KEYS.includes(key));
        if (extra) return `${at} has the unknown key ${extra}; its keys are [${RECEIPT_KEYS.join(', ')}]`;
        const missing = RECEIPT_KEYS.find(key => !(key in item));
        if (missing) return `${at}.${missing} is missing (expected ${RECEIPT_FIELDS[missing]})`;
        if (typeof item.check !== 'string' || !RECEIPT_ID.test(item.check)) return `${at}.check must be ${RECEIPT_FIELDS.check}`;
        for (const key of ['key_fingerprint', 'binding', 'output_digest']) {
          if (typeof item[key] !== 'string' || !RECEIPT_HEX.test(item[key])) return `${at}.${key} must be ${RECEIPT_FIELDS[key]}`;
        }
        if (!RECEIPT_OUTCOMES.includes(item.outcome)) {
          return `${at}.outcome must be ${RECEIPT_FIELDS.outcome}, got "${item.outcome}"`;
        }
        if (!Number.isInteger(item.exit_code) || item.exit_code < 0) return `${at}.exit_code must be ${RECEIPT_FIELDS.exit_code}`;
      }
      return null;
    }
    case 'findings': {
      // The closed artifact review finding list: five required string fields and,
      // in mutations mode, the working-tree paths the correction changed.
      if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
      for (const [index, item] of value.entries()) {
        const at = `${name}[${index}]`;
        if (!isRecord(item)) return `${at} must be an object`;
        const extra = Object.keys(item).find((k) => !FINDING_KEYS.includes(k));
        if (extra) return `${at} has the unknown key ${extra}; its keys are [${FINDING_KEYS.join(', ')}]`;
        for (const key of FINDING_REQUIRED_KEYS) {
          if (key === 'severity') continue;
          if (typeof item[key] !== 'string' || item[key] === '') return `${at}.${key} must be a non-empty string`;
        }
        if (!FINDING_SEVERITIES.includes(item.severity)) {
          return `${at}.severity must be one of [${FINDING_SEVERITIES.join(', ')}], got "${item.severity}"`;
        }
        if ('paths' in item && (!Array.isArray(item.paths) || item.paths.some((p) => typeof p !== 'string' || p === ''))) {
          return `${at}.paths must be an array of non-empty strings`;
        }
      }
      return null;
    }
    default:
      return `${name} has an unknown type`;
  }
}

/**
 * The fields a terminal report of `command` admits at `status`: the base fields, then the role fields. A field
 * that another status alone may carry is left out; a missing or invalid status narrows nothing.
 */
function terminalFieldNames(command, status) {
  const at = (statuses) => !VALID_STATUSES.includes(status) || statuses.includes(status);
  const base = TERMINAL_BASE_KEYS.filter((key) => {
    if (key === 'outcome') return COMMAND_OUTCOMES[command].length > 0 && at(['completed']);
    return !['question', 'options'].includes(key) || at(['needs_input']);
  });
  const role = Object.entries(COMMAND_FIELDS[command]).filter(([, spec]) => !spec.only || at(spec.only)).map(([key]) => key);
  return [...base, ...role].join(', ');
}

/**
 * Validate a terminal status payload against the closed shape of its command.
 * Base fields: status, summary, changed_files; `outcome` on a completed report;
 * `question` and `options` on a needs_input report. Every other key must be a role
 * field the command's COMMAND_FIELDS entry lists, with its type and, on the
 * statuses it names, its presence. No time field exists, and a key of the
 * progress kind (`event`) or an unlisted key is rejected without repair.
 */
function validateTerminal(payload, options = {}) {
  const errors = [];
  const { command } = options;
  const fields = command && Object.hasOwn(COMMAND_FIELDS, command) ? COMMAND_FIELDS[command] : null;
  if (!command) errors.push(`a terminal report needs the command whose shape applies (--command, one of ${COMMAND_VALUES})`);
  else if (!fields) errors.push(`unknown command: ${command}; the valid values are ${COMMAND_VALUES}`);

  if (!('status' in payload)) {
    errors.push(`status is missing (expected one of [${VALID_STATUSES.join(', ')}])`);
  } else if (!VALID_STATUSES.includes(payload.status)) {
    errors.push(`status must be one of [${VALID_STATUSES.join(', ')}], got "${payload.status}"`);
  }

  validateStringField(payload, 'summary', errors);
  validateStringArray(payload, 'changed_files', errors);

  const { status } = payload;

  if (status === 'needs_input') {
    validateStringField(payload, 'question', errors);
    if (!('options' in payload)) {
      errors.push(`options is missing (expected ${describeType(OPTIONS)})`);
    } else if (!Array.isArray(payload.options)) {
      errors.push(`options must be an array, got ${typeof payload.options}`);
    } else {
      for (const opt of payload.options) {
        const optionError = validateOptionObject(opt);
        if (optionError) {
          errors.push(optionError);
          break;
        }
      }
    }
  } else {
    for (const key of ['question', 'options']) {
      if (key in payload) errors.push(`${key} is allowed only on a needs_input report`);
    }
  }

  if ('outcome' in payload) {
    const admitted = command ? COMMAND_OUTCOMES[command] || [] : [];
    if (status !== 'completed') {
      errors.push('outcome is allowed only on a completed report');
    } else if (typeof payload.outcome !== 'string') {
      errors.push(`outcome must be a string, got ${typeof payload.outcome}`);
    } else if (!command) {
      errors.push('outcome needs the command that admits it (--command)');
    } else if (!admitted.includes(payload.outcome)) {
      errors.push(admitted.length === 0
        ? `outcome is not admitted by ${command}, got "${payload.outcome}"`
        : `outcome must be one of [${admitted.join(', ')}] for ${command}, got "${payload.outcome}"`);
    }
  }

  // The reading status of `required`: a completed report that carries an outcome
  // (for example review's no-changes) is a different shape and owes no role field.
  const reading = status === 'completed' && 'outcome' in payload ? 'completed-with-outcome' : status;
  for (const key of Object.keys(payload)) {
    if (TERMINAL_BASE_KEYS.includes(key)) continue;
    if (PROGRESS_KEYS.includes(key) && !(fields && key in fields)) {
      errors.push(`${key} belongs to a progress report, not a terminal one${fields ? `; its fields are: ${terminalFieldNames(command, status)}` : ''}`);
    } else if (!fields || !(key in fields)) {
      if (fields) errors.push(`${key} is not a field of a ${command} report; its fields are: ${terminalFieldNames(command, status)}`);
    } else if (fields[key].only && !fields[key].only.includes(status)) {
      errors.push(`${key} is allowed only on a ${fields[key].only.join(' or ')} report`);
    } else {
      const typeError = checkType(key, payload[key], fields[key].type);
      if (typeError) errors.push(typeError);
    }
  }
  for (const [key, spec] of Object.entries(fields || {})) {
    if (key in payload) continue;
    if (spec.required && spec.required.includes(reading)) {
      errors.push(`${key} is missing (expected ${describeType(spec.type)})`);
    } else if (spec.requiredWith && status === spec.requiredWith.status && spec.requiredWith.key in payload) {
      errors.push(status === 'failed'
        ? `${key} is missing (required for post-resolution failed; expected ${describeType(spec.type)})`
        : `${key} is missing (required on a ${status} report that carries ${spec.requiredWith.key}; expected ${describeType(spec.type)})`);
    }
  }
  // Each out-of-scope fix's file is also a changed file: the fix is a change the report must list.
  if (Array.isArray(payload.out_of_scope_fixes) && Array.isArray(payload.changed_files)) {
    for (const [index, fix] of payload.out_of_scope_fixes.entries()) {
      if (isRecord(fix) && typeof fix.path === 'string' && !payload.changed_files.includes(fix.path)) {
        errors.push(`out_of_scope_fixes[${index}].path must also appear in changed_files: ${fix.path}`);
      }
    }
  }
  // An optional pair arrives whole or not at all: one member alone states half a fact.
  for (const [key, spec] of Object.entries(fields || {})) {
    if (status !== 'completed' || !spec.pair || !(key in payload)) continue;
    if (!(spec.pair in payload)) errors.push(`${spec.pair} is missing (required with ${key}; expected ${describeType(fields[spec.pair].type)})`);
  }

  return errors;
}

/**
 * The test commands a completed report declares, in order: `test_command` and then
 * each `plan_tests[].test_command`. Call it on a payload the validator accepted: it
 * reads those two closed fields and repairs nothing, so a caller comparing a
 * report with an approved check plan never parses prose. A report that declares
 * none answers an empty list.
 */
function declaredTestCommands(payload) {
  if (!isRecord(payload)) return [];
  const commands = [];
  if (typeof payload.test_command === 'string') commands.push(payload.test_command);
  for (const item of Array.isArray(payload.plan_tests) ? payload.plan_tests : []) {
    if (isRecord(item) && typeof item.test_command === 'string') commands.push(item.test_command);
  }
  return commands;
}

/**
 * Validate a progress event payload.
 * Required fields: event: "progress", step_ids, changed_files. No time field.
 */
function validateProgress(payload) {
  const errors = [];

  if (!('event' in payload)) {
    errors.push('event is missing (expected "progress")');
  } else if (payload.event !== 'progress') {
    errors.push(`event must be "progress" for a progress event, got "${payload.event}"`);
  }

  validateStringArray(payload, 'step_ids', errors);
  validateStringArray(payload, 'changed_files', errors);

  for (const key of Object.keys(payload)) {
    if (PROGRESS_KEYS.includes(key)) continue;
    const reason = TERMINAL_BASE_KEYS.includes(key) ? 'belongs to a terminal report, not a progress one' : 'is not a field of a progress report';
    errors.push(`${key} ${reason}; its fields are: ${PROGRESS_KEYS.join(', ')}`);
  }

  return errors;
}

/**
 * The kind a report's content announces: `event` makes a progress report and `status` a terminal one. A payload with
 * both keys or neither answers `null`.
 */
function detectKind(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const progress = Object.hasOwn(payload, 'event');
  const terminal = Object.hasOwn(payload, 'status');
  if (progress === terminal) return null;
  return progress ? 'progress' : 'terminal';
}

const KIND_ERROR = 'a report carries exactly one of event (progress) or status (terminal)';

/**
 * Dispatch to the appropriate validator based on kind; `auto` reads the kind from the content (`detectKind`).
 */
function validatePayload(payload, kind, options = {}) {
  if (!payload || typeof payload !== 'object') {
    return ['payload must be a mapping (JSON object or YAML)'];
  }
  if (kind === 'auto') {
    const detected = detectKind(payload);
    if (detected === null) return [KIND_ERROR];
    if (detected === 'terminal' && !options.command) return [`a terminal report needs --command <name>, one of ${COMMAND_VALUES}`];
    return validatePayload(payload, detected, options);
  }

  switch (kind) {
    case 'terminal':
      return validateTerminal(payload, options);
    case 'progress':
      return validateProgress(payload);
    default:
      return [`unknown payload kind: ${kind}`];
  }
}

/**
 * Read stdin synchronously (up to a reasonable limit).
 */
function readStdin() {
  return new Promise((resolve, reject) => {
    let data = '';
    const stdin = process.stdin;
    stdin.setEncoding('utf8');
    stdin.on('readable', () => {
      let chunk;
      while ((chunk = stdin.read()) !== null) {
        data += chunk;
      }
    });
    stdin.on('end', () => resolve(data));
    stdin.on('error', reject);
  });
}

/** Parse a report payload as JSON or YAML. A leading UTF-8 byte order mark is dropped; `source` names the input in errors. */
function parsePayloadText(raw, source = 'stdin') {
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const trimmed = text.trim();
  if (trimmed === '') return { error: `empty payload on ${source}` };
  if (trimmed[0] === '{' || trimmed[0] === '[' || trimmed[0] === '"') {
    try {
      return { payload: JSON.parse(trimmed) };
    } catch (jsonErr) {
      try {
        return { payload: parseYaml(text) };
      } catch (yamlErr) {
        return { error: `invalid payload on ${source} (not JSON: ${jsonErr.message}; not YAML: ${yamlErr.message})` };
      }
    }
  }
  try {
    return { payload: parseYaml(text) };
  } catch (err) {
    return { error: `invalid YAML on ${source}: ${err.message}` };
  }
}

/**
 * Pure verdict builder: turns stdin text plus a payload kind into the closed
 * validation verdict (JSON or YAML parse, validatePayload). It is pure and carries no
 * time; the `validate` CLI and `sai-state emit --progress` both consume it.
 */
function validateText(text, kind, { source = 'stdin', ...options } = {}) {
  const parsed = parsePayloadText(text, source);
  if (parsed.error) {
    return {
      ok: false,
      action: 'validate',
      kind,
      errors: [parsed.error],
    };
  }
  const payload = parsed.payload;
  const errors = validatePayload(payload, kind, options);
  if (kind === 'auto') kind = detectKind(payload) || 'auto';
  if (errors.length !== 0) {
    return {
      ok: false,
      action: 'validate',
      kind,
      errors,
    };
  }
  return {
    ok: true,
    action: 'validate',
    kind,
    errors: [],
  };
}

async function commandValidate(kind, inputFile, options = {}) {
  const text = inputFile ? inputReader.readInputFile(inputFile) : await readStdin();
  return validateText(text, kind, { ...options, source: inputFile ? 'the input file' : 'stdin' });
}

/**
 * Read once and validate that exact buffer; never read the report again. A relative `path` resolves against `dir`.
 * A reference without `sha256` is a report the coordinator named: it is read inside `dir` with no hash check.
 */
function validateFile(dir, reference, kind, options = {}) {
  const { command, ...transferOptions } = options;
  let verified;
  try {
    const transfer = require('./subagent-reports');
    // A report file written relative to the report directory resolves against it; the containment check follows unchanged.
    const target = transfer.resolveReferencePath(dir, reference.path);
    verified = reference.sha256 === undefined || reference.sha256 === null
      ? transfer.readReport(dir, target, transferOptions)
      : transfer.verify(dir, { ...reference, path: target }, transferOptions);
  } catch (error) {
    return { ok: false, action: 'validate', kind, outcome: 'delivery-failed', errors: [error.message] };
  }
  return validateBytes(verified.bytes, kind, { command, source: 'the report file' });
}

/**
 * Validate the bytes of a report as `validateFile` does after its hash check: UTF-8 without control characters, then
 * the closed schema of `kind`. `subagent-reports.js put --command` runs the same check before it writes a draft.
 */
function validateBytes(bytes, kind, { command, source = 'the report file' } = {}) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) {
      throw new Error('Report contains unsupported control characters');
    }
  } catch (error) {
    return { ok: false, action: 'validate', kind, outcome: 'report-invalid', errors: [error.message] };
  }
  const verdict = validateText(text, kind, { command, source });
  return { ...verdict, outcome: verdict.ok ? 'accepted' : 'report-invalid',
    ...(verdict.ok ? { payload: parsePayloadText(text).payload } : {}) };
}

const VALIDATE = 'node sai/tools/worker-report-validator.js validate';
const TERMINAL_EXAMPLE_FIELDS = {
  spec: { step_ids: ['spec-intake'], warnings: [], notes: 'None.', research_files: [] },
  design: {
    step_ids: ['design-intake'],
    warnings: [],
    notes: 'None.',
    verification_receipts: [{
      check: 'unit-tests',
      key_fingerprint: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      binding: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      output_digest: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      outcome: 'passed',
      exit_code: 0,
    }],
  },
  implement: { test_command: 'node --test test/banner.test.js', notes: 'None.' },
  review: { review_path: 'review.md', counts: { critical: 0, high: 0, medium: 0, low: 0, questions: 0 } },
  security: { report_path: 'security.md', counts: { critical: 0, high: 0, medium: 0, low: 0 } },
  performance: { report_path: 'performance.md', counts: { critical: 0, high: 0, medium: 0, low: 0, informational: 0 } },
  accessibility: { report_path: 'accessibility.md', counts: { critical: 0, high: 0, medium: 0, low: 0, informational: 0 } },
  commit: { commit_message: 'feat(ui): add a greeting banner\n', amend: false, acknowledged_sensitive_files: [] },
  archive: { resolved_change_name: 'greeting-banner' },
  backfill: { resolved_change_name: 'greeting-banner' },
  merge: { escalations: [], findings: [] },
  'direct-build': { resolved_change_name: 'greeting-banner' },
  expert: {
    findings: [],
    plan_tests: [{ step: 1, test_command: 'node --test test/example.test.js', tests: [{ path: 'test/example.test.js', name: 'passes' }] }],
    modified_tests: [],
  },
  'build-review': { patches: [] },
};
const VALIDATE_CONTENT = [
  ...Object.entries(TERMINAL_EXAMPLE_FIELDS).map(([command, fields]) => ({
    invocation: `${VALIDATE} --kind terminal --command ${command} --json --input-file report.json`,
    text: JSON.stringify({ status: 'completed', summary: 'The greeting banner task is complete.', changed_files: [], ...fields }, null, 2),
  })),
  {
    invocation: `${VALIDATE} --kind progress --json --input-file progress.yaml`,
    text: 'event: progress\nstep_ids:\n  - step-1\nchanged_files:\n  - src/banner.js\n',
  },
];

/**
 * Fields added to one command's content example in its filtered help only (`--help --command <name>`), so the
 * unfiltered help stays as it was. The plan RED reads the `implement` help and needs a valid `plan_tests` shape.
 */
const FILTERED_EXAMPLE_EXTRA_FIELDS = {
  implement: {
    plan_tests: [{ step: 1, test_command: 'node --test test/banner.test.js', tests: [
      { path: 'test/banner.test.js', name: 'shows the greeting banner', regression_guard: false },
    ] }],
    modified_tests: [{ path: 'test/header.test.js', reason: 'MODIFIED scenario: the header shows the greeting' }],
  },
};

/** The content example of one command, as its filtered help shows it. */
function filteredContent(command) {
  const fields = { ...TERMINAL_EXAMPLE_FIELDS[command], ...(FILTERED_EXAMPLE_EXTRA_FIELDS[command] || {}) };
  return {
    invocation: `${VALIDATE} --kind terminal --command ${command} --json --input-file report.json`,
    text: JSON.stringify({ status: 'completed', summary: 'The greeting banner task is complete.', changed_files: [], ...fields }, null, 2),
  };
}

/** One line per type of COMMAND_FIELDS, so --help states the schema the validator enforces. */
function describeType(type) {
  switch (type.kind) {
    case 'counts': return `counts {${type.keys.join(', ')}} (integers)`;
    case 'records': return `list of {${type.keys.join(', ')}} (strings)`;
    case 'object': return `object {${type.keys.join(', ')}} (strings)`;
    case 'enum': return `one of ${type.values.join('|')}`;
    case 'plan-tests': return `list of {${PLAN_TESTS_KEYS.join(', ')}: list of {${PLAN_TEST_KEYS.join(', ')}}}`;
    case 'findings': return `list of {${FINDING_REQUIRED_KEYS.join(', ')}} with optional paths (string list); severity ${FINDING_SEVERITIES.join('|')}`;
    case 'receipts': return `list of {${RECEIPT_KEYS.join(', ')}}`;
    case 'tree-hash': return 'git tree hash (40 or 64 lowercase hex characters)';
    case 'string[]': return 'list of strings';
    case 'options': return 'list of {label, value} (strings)';
    default: return type.kind;
  }
}

/** The base fields of `names` with their types, as --help states them (`name (type)`). */
const typedFields = (table, names) => names.map((name) => `${name} (${describeType(table[name])})`).join(', ');

function describeField(name, field) {
  const parts = [`${name}: ${describeType(field.type)}`];
  if (field.required) parts.push(`required on ${field.required.join(', ')}`);
  if (field.only) parts.push(`only on ${field.only.join(', ')}`);
  if (field.requiredWith) parts.push(`required on ${field.requiredWith.status} with ${field.requiredWith.key}`);
  if (field.pair) parts.push(`given together with ${field.pair}`);
  return parts.join(', ');
}

/** The rule a plan_tests test_command follows, printed wherever plan_tests is described. */
const PLAN_TESTS_CHAIN_RULE = 'A plan_tests test_command never chains several test runs with && in one command: the first expected assertion failure stops the chain, so the later tests never run. A cd dir && prefix is fine.';

/** The closed schema and the role fields of every command, rendered from the tables above. */
function schemaNotes(only = null) {
  const roles = Object.entries(COMMAND_FIELDS).filter(([command]) => only === null || command === only).map(([command, fields]) => {
    const entries = Object.entries(fields).map(([name, field]) => describeField(name, field));
    const outcomes = COMMAND_OUTCOMES[command].length ? `; outcome: ${COMMAND_OUTCOMES[command].join('|')}` : '';
    return `  ${command}: ${entries.length ? entries.join('; ') : 'no role field'}${outcomes}`;
  });
  const describesPlanTests = Object.entries(COMMAND_FIELDS).some(([command, fields]) => 'plan_tests' in fields && (only === null || command === only));
  return [
    `Schema. A terminal report: status (completed|needs_input|failed|cancelled), ${typedFields(TERMINAL_BASE_FIELDS, ['summary', 'changed_files'])};`,
    `needs_input adds ${typedFields(TERMINAL_BASE_FIELDS, ['question', 'options'])}; a completed report may carry outcome when its command admits one.`,
    `A progress report: event (progress), ${typedFields(PROGRESS_FIELDS, ['step_ids', 'changed_files'])}. Both kinds are closed:`,
    'an unknown key, or a key of the other kind, is invalid. A failed report that carries resolved_change_name also carries',
    `failure_class (${VALID_FAILURE_CLASSES.join('|')}) and unrecoverable (boolean). Role fields per --command:`,
    ...roles,
    ...(describesPlanTests ? [PLAN_TESTS_CHAIN_RULE] : []),
  ];
}

const USAGE = {
  subcommands: {
    validate: {
      usage: [
        'node sai/tools/worker-report-validator.js validate [--kind <terminal|progress>] [--command <name>] --input-file <path> [--json] [--cwd <dir>]',
        'node sai/tools/worker-report-validator.js validate [--kind <terminal|progress>] [--command <name>] --report-dir <dir> --report-file <path> [--report-hash <sha256>] [--json]',
      ],
      notes: [
        'Without --kind the kind comes from the content: event makes a progress report, status a terminal one, and a payload',
        'with both keys or neither is invalid. --command names the command whose role fields and outcome values a terminal',
        'report may carry (mandatory for a terminal report, none for a progress report).',
        `--command is one of: ${Object.keys(COMMAND_OUTCOMES).join(', ')}.`,
        'Without --input-file the payload is read from stdin. --report-dir and --report-file read a file inside a private report',
        'directory and validate the same bytes (a relative --report-file resolves against --report-dir); --report-hash adds a',
        'sha256 check for a hashed shared artifact.',
        'Exit codes: 0 = valid; 1 = delivery or validation failed; 2 = usage or I/O error.',
        ...schemaNotes(),
      ],
      examples: [
        'node sai/tools/worker-report-validator.js validate --command implement --json --report-dir /path/to/report-dir --report-file implement-1.json',
        ...VALIDATE_CONTENT.map(item => item.invocation),
      ],
      content: VALIDATE_CONTENT,
      flags: {
        '--kind': VALID_KINDS,
        '--command': Object.keys(COMMAND_OUTCOMES),
        '--input-file': true,
        '--report-dir': true,
        '--report-file': true,
        '--report-hash': true,
        '--json': false,
        '--cwd': true,
      },
      messages: {
        required: { '--command': `value required for --command; the valid values are ${COMMAND_VALUES}` },
        invalid: { '--kind': value => `invalid --kind value: ${value}`, '--command': value => `invalid --command value: ${value}; the valid values are ${COMMAND_VALUES}` },
      },
    },
  },
};

function usage() {
  return usageKit.render(USAGE, 'validate');
}

/**
 * The help of one command (`--help --command <name>`): the usage, the schema head, that command's role row, and its
 * content example. A worker reads only its own shapes; the unfiltered help keeps every command for coordinators.
 */
function filteredUsage(command) {
  const content = filteredContent(command);
  const validate = USAGE.subcommands.validate;
  return usageKit.render({ subcommands: { validate: { ...validate, notes: schemaNotes(command), examples: [content.invocation], content: [content] } } }, 'validate');
}

/** The `--command` value of a help call, or null when the call is not a filtered help. */
function helpCommand(argv) {
  if (!usageKit.helpRequested(argv)) return null;
  const index = argv.indexOf('--command');
  if (index >= 0) return argv[index + 1] ?? '';
  const inline = argv.find((token) => token.startsWith('--command='));
  return inline === undefined ? null : inline.slice('--command='.length);
}

function parseArgs(argv) {
  const opts = { command: null, positional: [], json: false, cwd: null, kind: null, outcomeCommand: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--cwd') opts.cwd = argv[++i];
    else if (arg === '--kind') opts.kind = argv[++i];
    else if (arg === '--command') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) return { error: `missing value for --command; the valid values are ${COMMAND_VALUES}` };
      opts.outcomeCommand = argv[++i];
    }
    else if (arg === '--input-file') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) return { error: 'missing value for --input-file' };
      opts.inputFile = argv[++i];
    }
    else if (['--report-dir', '--report-file', '--report-hash'].includes(arg)) {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) return { error: `missing value for ${arg}` };
      const key = { '--report-dir': 'reportDir', '--report-file': 'reportFile', '--report-hash': 'reportHash' }[arg];
      opts[key] = argv[++i];
    }
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) return { error: `unknown flag: ${arg}` };
    else if (opts.command === null) opts.command = arg;
    else opts.positional.push(arg);
  }
  return { opts };
}

function renderText(payload) {
  if (!payload.ok) {
    return `invalid (${payload.kind}): ${payload.errors.join('; ')}`;
  }
  return `valid (${payload.kind}) received_at ${payload.received_at}`;
}

function render(payload, json) {
  process.stdout.write(json ? `${JSON.stringify(payload, null, 2)}\n` : `${renderText(payload)}\n`);
}

async function main(argv) {
  const filtered = helpCommand(argv);
  if (filtered !== null) {
    if (!Object.hasOwn(COMMAND_OUTCOMES, filtered)) {
      process.stderr.write(`invalid --command value: ${filtered}; the valid values are ${COMMAND_VALUES}\n${usage()}\n`);
      return 2;
    }
    process.stdout.write(`${filteredUsage(filtered)}\n`);
    return 0;
  }
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const parsed = parseArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n${usage()}\n`);
    return 2;
  }
  const { opts } = parsed;
  if (opts.help || opts.command === null) {
    process.stdout.write(`${usage()}\n`);
    return opts.help ? 0 : 2;
  }
  if (opts.command !== 'validate') {
    process.stderr.write(`unknown sub-command: ${opts.command}\n${usage()}\n`);
    return 2;
  }
  if (opts.positional.length > 0) {
    process.stderr.write(`validate takes no positional arguments\n${usage()}\n`);
    return 2;
  }

  // Without --kind the content decides the kind; an invalid value is a usage error (exit 2).
  const kind = opts.kind === null ? 'auto' : opts.kind;
  if (kind !== 'auto' && !VALID_KINDS.includes(kind)) {
    process.stderr.write(`invalid --kind value: ${kind}\n${usage()}\n`);
    return 2;
  }
  if (opts.outcomeCommand !== null && !Object.hasOwn(COMMAND_OUTCOMES, opts.outcomeCommand)) {
    process.stderr.write(`invalid --command value: ${opts.outcomeCommand}; the valid values are ${COMMAND_VALUES}\n${usage()}\n`);
    return 2;
  }
  if (kind === 'terminal' && opts.outcomeCommand === null) {
    process.stderr.write(`validate --kind terminal requires --command with one of: ${Object.keys(COMMAND_OUTCOMES).join(', ')}\n${usage()}\n`);
    return 2;
  }
  const verdictOptions = opts.outcomeCommand === null ? {} : { command: opts.outcomeCommand };

  try {
    const fileMode = ['reportDir', 'reportFile', 'reportHash'].some(key => opts[key] !== undefined);
    if (fileMode && ![opts.reportDir, opts.reportFile].every(Boolean)) {
      process.stderr.write('File validation requires --report-dir and --report-file together\n');
      return 2;
    }
    const receivedAt = generateReceivedAt();
    const verdict = fileMode
      ? validateFile(opts.reportDir, { path: opts.reportFile, sha256: opts.reportHash }, kind, verdictOptions)
      : await commandValidate(kind, opts.inputFile, verdictOptions);
    const payload = Object.assign({ received_at: receivedAt }, verdict);
    render(payload, opts.json);
    return payload.ok ? 0 : 1;
  } catch (err) {
    if (err instanceof ToolError) {
      process.stderr.write(`${err.message}\n`);
      return err.code;
    }
    process.stderr.write(`${err.message}\n`);
    return 2;
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}

module.exports = {
  main,
  commandValidate,
  validateText,
  validateFile,
  validateBytes,
  parsePayloadText,
  validatePayload,
  validateTerminal,
  validateProgress,
  detectKind,
  schemaNotes,
  filteredUsage,
  declaredTestCommands,
  generateReceivedAt,
  usage,
  USAGE,
  VALID_STATUSES,
  VALID_FAILURE_CLASSES,
  VALID_KINDS,
  COMMAND_OUTCOMES,
  COMMAND_FIELDS,
  TERMINAL_EXAMPLE_FIELDS,
  FILTERED_EXAMPLE_EXTRA_FIELDS,
  RECEIVED_AT_PATTERN,
};
