#!/usr/bin/env node
'use strict';

// input file (or stdin): {change_name, transfer_dir, draft_references}; stdout: JSON evidence.
// Input: --input-file <path>; without it the input is read from stdin.
// validate --harness claude|opencode [--cwd root]
// check --fingerprint <successful validation fingerprint> [--cwd root]
// write --fingerprint <successful validation fingerprint> [--only <destination,...>] [--cwd root]: check the complete set, then write
//   every draft (or only the listed destinations) to its destination.
// order [--target backfill|archive]: input {change_name, fingerprint, draft_references, prepared_references (required for backfill), transfer_dir (archive)};
//   stdout: the closed text of the backfill worker's `--direct-build-execute` order, or, for `archive`, the draft section of the
//   archive worker's order, or a JSON error. The format is defined in sai/commands/backfill/steps/direct-build-execute.md.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { readInput } = require('./input-reader');
const usageKit = require('./usage');
const { verify, checkDestination, materialize } = require('./subagent-reports');
const { makeTempDir, harnessFromInstalledPath } = require('./temp-root');
const { exploreOriginHarness } = require('./openspec-yaml');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function collect(input, cwd, verifyReference = verify) {
  const { change_name: name, transfer_dir: dir, draft_references: refs } = input;
  if (typeof name !== 'string' || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) || !Array.isArray(refs)) throw new Error('Expected change_name, transfer_dir, and complete draft_references');
  const prefix = `openspec/changes/${name}/`;
  const files = new Map();
  for (const ref of refs) {
    if (!ref || typeof ref.destination !== 'string' || !ref.destination.startsWith(prefix)) throw new Error('Invalid draft destination');
    const relative = ref.destination.slice(prefix.length);
    if (!['.openspec.yaml', 'proposal.md'].includes(relative) && !/^specs\/[A-Za-z0-9][A-Za-z0-9_-]*\/spec\.md$/.test(relative)) throw new Error('Invalid draft destination');
    if (files.has(ref.destination)) throw new Error('Duplicate draft destination');
    const { bytes } = verifyReference(dir, ref);
    files.set(ref.destination, bytes);
  }
  if (!files.has(`${prefix}.openspec.yaml`) || !files.has(`${prefix}proposal.md`)) throw new Error('Incomplete draft set');
  // A no-specs set declares skip_specs and carries no spec; any other set carries at least one.
  const noSpecs = /^skip_specs:[ \t]*true[ \t]*$/m.test(files.get(`${prefix}.openspec.yaml`).toString('utf8'));
  const specCount = files.size - 2;
  if (noSpecs && specCount > 0) throw Object.assign(new Error('A draft set that declares skip_specs carries no capability spec'), { issue: { destination: `${prefix}.openspec.yaml`, code: 'METADATA_SKIP_SPECS_WITH_SPECS' } });
  if (!noSpecs && specCount === 0) throw new Error('Incomplete draft set');
  // Copy every specification, including untouched capabilities, at its relative path.
  // Only a missing optional root means absent; unreadable or unsafe entries fail.
  function copyInput(relative, optional = false) {
    const source = path.join(cwd, relative);
    let stat;
    try { stat = fs.lstatSync(source); }
    catch (error) { if (optional && error.code === 'ENOENT') return; throw error; }
    if (stat.isSymbolicLink()) throw new Error(`Symbolic input is not supported: ${relative}`);
    if ((relative === 'openspec/specs' || relative === 'openspec/schemas') && !stat.isDirectory()) throw new Error(`Expected directory: ${relative}`);
    if ((relative.endsWith('/spec.md') || relative === 'openspec/config.yaml') && !stat.isFile()) throw new Error(`Expected regular file: ${relative}`);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(source).sort()) copyInput(`${relative}/${child}`);
    } else if (stat.isFile()) files.set(relative, fs.readFileSync(source));
    else throw new Error(`Not a regular input: ${relative}`);
  }
  const openspec = fs.lstatSync(path.join(cwd, 'openspec'));
  if (!openspec.isDirectory() || openspec.isSymbolicLink()) throw new Error('openspec must be a real directory');
  copyInput('openspec/specs', true);
  copyInput('openspec/config.yaml', true);
  copyInput('openspec/schemas', true);
  const entries = [...files].sort(([a], [b]) => a.localeCompare(b));
  const fingerprint = hash(JSON.stringify({ cwd: fs.realpathSync(cwd), name, refs, files: entries.map(([file, bytes]) => [file, hash(bytes)]) }));
  return { files: entries, fingerprint };
}

// The canonical draft forms of backfill/instructions.md § 6a and § 6b.
const PLAIN_BANNER = '> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation. It describes a decision already made, not one being proposed.';
const INTENT_BANNER = '> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.';
const OUT_OF_SCOPE = 'Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill';
const PROPOSAL_HEADINGS = ['## Why', '## What Changes', '## Capabilities', '### New Capabilities', '### Modified Capabilities', '## Impact'];
const METADATA_KEYS = ['schema', 'created', 'backfilled', 'prior_intent', 'backlog_origin', 'explore_origin', 'skip_specs'];
const STRUCTURE_REASON = 'draft-structure-invalid';
const DELTA_REASON = 'delta-headers-invalid';
const DELTA_INCOMPLETE_REASON = 'delta-headers-incomplete';

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function canonicalIssueUrl(value) {
  try {
    const identity = require('./backlog-slice-identity');
    return identity.normalize(value, identity.platformFor(value)) === value;
  } catch { return false; }
}
function validExploreOrigin(value) {
  const match = /^\[([^\]\n]*)\]$/.exec(value);
  if (!match) return false;
  const ids = match[1].split(',').map(part => part.trim());
  return ids.length > 0 && ids.every(id => exploreOriginHarness(id) !== null);
}

/** The `.openspec.yaml` key set and values; returns `{ issues, priorIntent }`. */
function checkMetadata(text, destination) {
  const issues = [];
  const issue = (code, message) => issues.push({ destination, code, message });
  const values = new Map();
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (line.trim() === '') continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*):(?:[ \t]+(.*?))?[ \t]*$/.exec(line);
    if (!match) { issue('METADATA_LINE_INVALID', `Not a flat \`key: value\` line: ${line}`); continue; }
    const [, key, value = ''] = match;
    if (!METADATA_KEYS.includes(key)) { issue('METADATA_KEY_UNKNOWN', `Key ${key} is not part of the canonical backfill form`); continue; }
    if (values.has(key)) { issue('METADATA_KEY_DUPLICATE', `Key ${key} appears more than once`); continue; }
    values.set(key, value);
  }
  for (const key of ['schema', 'created', 'backfilled']) if (!values.has(key)) issue('METADATA_KEY_MISSING', `Required key ${key} is missing`);
  const expect = { schema: 'sai-workflow', backfilled: 'true', prior_intent: 'true', skip_specs: 'true' };
  for (const [key, wanted] of Object.entries(expect)) {
    if (values.has(key) && values.get(key) !== wanted) issue('METADATA_VALUE_INVALID', `${key} must read \`${key}: ${wanted}\``);
  }
  if (values.has('created') && !validDate(values.get('created'))) issue('METADATA_CREATED_INVALID', 'created must be a date only, in YYYY-MM-DD form');
  if (values.has('backlog_origin') && !canonicalIssueUrl(values.get('backlog_origin'))) issue('METADATA_BACKLOG_ORIGIN_INVALID', 'backlog_origin must be a canonical GitHub, GitLab, or Azure DevOps issue URL');
  if (values.has('explore_origin') && !validExploreOrigin(values.get('explore_origin'))) issue('METADATA_EXPLORE_ORIGIN_INVALID', 'explore_origin must read `explore_origin: [<sessionID>, <sessionID>]` with valid session ids');
  return { issues, priorIntent: values.has('prior_intent') };
}

/** The proposal banner, required headings in order, and the closing Out-of-scope line of `## Impact`. */
function checkProposal(text, destination, priorIntent) {
  const issues = [];
  const issue = (code, message) => issues.push({ destination, code, message });
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const banner = priorIntent ? INTENT_BANNER : PLAIN_BANNER;
  const first = lines.find(line => line.trim() !== '');
  if (first !== banner) {
    if ([PLAIN_BANNER, INTENT_BANNER].includes(first)) issue('PROPOSAL_BANNER_MISMATCH', `The POST-HOC RECORD blockquote does not match the ${priorIntent ? 'four-key (prior_intent)' : 'three-key'} metadata form; the first line must read: ${banner}`);
    else issue('PROPOSAL_BANNER_MISSING', `The proposal must open with this exact line: ${banner}`);
  }
  const headings = [];
  let fence = null;
  lines.forEach((line, index) => {
    const marker = /^[ \t]{0,3}(`{3,}|~{3,})/.exec(line);
    if (marker) { if (!fence) fence = marker[1][0]; else if (marker[1][0] === fence) fence = null; return; }
    if (fence) return;
    const heading = /^(#{1,6})[ \t]+(.*?)[ \t]*$/.exec(line);
    if (heading) headings.push({ text: `${heading[1]} ${heading[2]}`, level: heading[1].length, index });
  });
  const positions = [];
  for (const required of PROPOSAL_HEADINGS) {
    const found = headings.filter(heading => heading.text === required);
    if (!found.length) issue('PROPOSAL_HEADING_MISSING', `Required heading \`${required}\` is missing`);
    else if (found.length > 1) issue('PROPOSAL_HEADING_DUPLICATE', `Required heading \`${required}\` appears more than once`);
    else positions.push(found[0].index);
  }
  if (positions.length === PROPOSAL_HEADINGS.length && positions.some((position, i) => i > 0 && position < positions[i - 1])) {
    issue('PROPOSAL_HEADINGS_MISORDERED', `Required headings must appear in this order: ${PROPOSAL_HEADINGS.join(', ')}`);
  }
  const impact = headings.find(heading => heading.text === '## Impact');
  if (impact) {
    const next = headings.find(heading => heading.index > impact.index && heading.level <= 2);
    const body = lines.slice(impact.index + 1, next ? next.index : lines.length).filter(line => line.trim() !== '');
    if (body[body.length - 1] !== OUT_OF_SCOPE) issue('PROPOSAL_OUT_OF_SCOPE_MISSING', `\`## Impact\` must end with this exact line: ${OUT_OF_SCOPE}`);
  }
  return issues;
}

/** The canonical-form checks of the `.openspec.yaml` and `proposal.md` drafts of a collected set. */
function checkStructure(name, files) {
  const map = new Map(files);
  const prefix = `openspec/changes/${name}/`;
  const metadata = checkMetadata(map.get(`${prefix}.openspec.yaml`).toString('utf8'), `${prefix}.openspec.yaml`);
  return [...metadata.issues, ...checkProposal(map.get(`${prefix}proposal.md`).toString('utf8'), `${prefix}proposal.md`, metadata.priorIntent)];
}
const structureFailure = issues => ({ ok: false, reason: STRUCTURE_REASON, issues, error: `The draft set breaks the canonical backfill form: ${[...new Set(issues.map(item => item.code))].join(', ')}` });

// npm's Windows shim needs a shell; every argument passed here is a fixed literal or a validated name.
function openspec(args, options) {
  return spawnSync('openspec', args, { encoding: 'utf8', shell: process.platform === 'win32', env: { ...process.env, OPENSPEC_TELEMETRY: '0' }, ...options });
}

// The requirement-header and MODIFIED scenario-preservation comparison of check-delta-headers.js, run on the
// verified spec drafts copied into the private project against the copied main specs.
function checkDeltaHeaders(project, name) {
  const command = [process.execPath, path.join(__dirname, 'check-delta-headers.js'), name, '--json', '--root', project];
  const result = spawnSync(command[0], command.slice(1), { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const diagnostic = { command: ['node', 'check-delta-headers.js', ...command.slice(2)], exit_code: result.status, stdout: result.stdout || '', stderr: result.stderr || '', error: result.error?.message || null };
  if (result.status === 0) return null;
  let report;
  try { report = JSON.parse(result.stdout); } catch { /* An unreadable report is an incomplete comparison. */ }
  if (result.status === 1 && report && Array.isArray(report.violations)) {
    return { ok: false, reason: DELTA_REASON, project_dir: project, diagnostic, error: 'A spec draft misclassifies a requirement header or loses a MODIFIED scenario; correct the drafts' };
  }
  return { ok: false, reason: DELTA_INCOMPLETE_REASON, project_dir: project, diagnostic, error: 'The delta-header comparison could not complete; a tooling failure, not a draft failure' };
}

function validate(input, { cwd = process.cwd(), harness = harnessFromInstalledPath(__filename) } = {}) {
  let project;
  try {
    // A CLI that cannot launch is checked before the drafts, so the reason wins over any draft problem
    // and no correction attempt is spent on it.
    const probe = openspec(['--version'], { timeout: 30000 });
    if (probe.error || probe.status !== 0) {
      const diagnostic = { command: ['openspec', '--version'], exit_code: probe.status, stdout: probe.stdout || '', stderr: probe.stderr || '', error: probe.error?.message || null };
      return { ok: false, reason: 'openspec-cli-unavailable', diagnostic, error: 'The OpenSpec CLI could not be launched; draft correction cannot help' };
    }
    const snapshot = collect(input, cwd);
    // The canonical-form checks run after the CLI probe, so openspec-cli-unavailable still wins over them.
    const issues = checkStructure(input.change_name, snapshot.files);
    if (issues.length) return structureFailure(issues);
    project = makeTempDir(harness, 'backfill-validation-');
    for (const [relative, bytes] of snapshot.files) {
      const target = path.join(project, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    // A no-specs set carries no spec draft, so it has nothing to compare.
    if (snapshot.files.some(([file]) => file.startsWith(`openspec/changes/${input.change_name}/specs/`))) {
      const delta = checkDeltaHeaders(project, input.change_name);
      if (delta) return delta;
    }
    const args = ['validate', input.change_name, '--type', 'change', '--json', '--no-interactive'];
    const result = openspec(args, { cwd: project, timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
    const diagnostic = { command: ['openspec', ...args], exit_code: result.status, stdout: result.stdout || '', stderr: result.stderr || '', error: result.error?.message || null };
    let report;
    try { report = JSON.parse(result.stdout); } catch { /* Incomplete output cannot authorize writes. */ }
    const items = report?.items;
    if (result.error || result.status !== 0 || !Array.isArray(items) || items.length !== 1 || items[0].id !== input.change_name || items[0].type !== 'change' || items[0].valid !== true || report.root?.path !== project) return { ok: false, project_dir: project, diagnostic, error: 'OpenSpec rejected the draft set or validation did not complete in the temporary project' };
    if (collect(input, cwd).fingerprint !== snapshot.fingerprint) return { ok: false, project_dir: project, diagnostic, error: 'Inputs changed during validation; repeat validation' };
    return { ok: true, fingerprint: snapshot.fingerprint, project_dir: project, diagnostic };
  } catch (error) {
    if (error.issue) return structureFailure([{ ...error.issue, message: error.message }]);
    return { ok: false, ...(project ? { project_dir: project } : {}), error: error.message };
  }
}

// Writes every validated draft, all or nothing up to the first write: the fingerprint check re-verifies every reference,
// then every destination is checked before any byte is written. A failure mid-write names the written and unwritten
// destinations.
function write(input, { cwd = process.cwd(), fingerprint, only = null } = {}) {
  let refs = input.draft_references;
  try {
    const current = collect(input, cwd).fingerprint;
    if (current !== fingerprint) return { ok: false, fingerprint: current, written: [], error: 'Inputs changed; repeat validation before writing' };
    if (only) {
      const unknown = only.filter(destination => !refs.some(ref => ref.destination === destination));
      if (unknown.length || !only.length) throw new Error(`--only names a destination outside the draft set: ${unknown.join(', ')}`);
      refs = refs.filter(ref => only.includes(ref.destination));
    }
    for (const ref of refs) checkDestination(ref.destination, { cwd });
  } catch (error) {
    return { ok: false, written: [], error: error.message };
  }
  const written = [];
  for (const [index, ref] of refs.entries()) {
    try {
      materialize(input.transfer_dir, ref, ref.destination, { cwd });
    } catch (error) {
      return { ok: false, written, unwritten: refs.slice(index).map(item => item.destination), error: error.message };
    }
    written.push(ref.destination);
  }
  return { ok: true, fingerprint, written };
}

const NAME_FORM = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const HEX = /^[a-f0-9]{64}$/;
const referenceKey = ref => JSON.stringify([ref.destination, ref.path, ref.sha256]);
// Compare containment as paths, so a reference written with the other separator still belongs to its transfer directory.
const insideDirectory = (dir, target) => {
  const relative = path.relative(dir, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

// The execute order of the worker route, or the draft section of the archive order of the no-specs route.
// The order names exactly the references the worker (or the compose tool) last prepared, in the accepted set's order.
function order(input, target = 'backfill') {
  const { change_name: name, fingerprint, draft_references: accepted, prepared_references: prepared, transfer_dir: dir } = input;
  if (!['backfill', 'archive'].includes(target)) throw new Error('--target must be backfill or archive');
  if (typeof name !== 'string' || !NAME_FORM.test(name)) throw new Error('Invalid change name');
  if (typeof fingerprint !== 'string' || !HEX.test(fingerprint)) throw new Error('Expected the accepted validation fingerprint');
  if (!Array.isArray(accepted) || !accepted.length) throw new Error('Expected the accepted draft references');
  // The worker route compares with the worker's latest prepared set; the no-specs route has no worker, so its compose output is the set.
  if (target === 'backfill' && !Array.isArray(prepared)) throw new Error('Expected the latest prepared_references of the backfill worker');
  const latest = Array.isArray(prepared) ? prepared : accepted;
  const prefix = `openspec/changes/${name}/`;
  const seen = new Set();
  for (const ref of accepted) {
    if (!ref || typeof ref.path !== 'string' || !path.isAbsolute(ref.path) || typeof ref.sha256 !== 'string' || !HEX.test(ref.sha256) || typeof ref.destination !== 'string' || !ref.destination.startsWith(prefix)) throw new Error('Invalid draft reference');
    const relative = ref.destination.slice(prefix.length);
    const metadataOrProposal = ['.openspec.yaml', 'proposal.md'].includes(relative);
    if (!metadataOrProposal && (target === 'archive' || !/^specs\/[A-Za-z0-9][A-Za-z0-9_-]*\/spec\.md$/.test(relative))) throw new Error('Invalid draft destination');
    if (seen.has(ref.destination)) throw new Error('Duplicate draft destination');
    seen.add(ref.destination);
  }
  if (!seen.has(`${prefix}.openspec.yaml`) || !seen.has(`${prefix}proposal.md`)) throw new Error('Incomplete draft set');
  if (accepted.map(referenceKey).sort().join() !== latest.map(referenceKey).sort().join()) throw new Error('The accepted references do not match the latest prepared set; no order is produced');
  if (target === 'archive' && (typeof dir !== 'string' || !path.isAbsolute(dir) || accepted.some(ref => !insideDirectory(dir, ref.path)))) throw new Error('Expected the absolute transfer directory holding every reference');
  const drafts = ['drafts:', ...accepted.flatMap(ref => [`- path: ${ref.path}`, `  sha256: ${ref.sha256}`, `  destination: ${ref.destination}`])];
  const lines = target === 'archive'
    ? [`transfer_dir: ${dir}`, `fingerprint: ${fingerprint}`, ...drafts]
    : ['--direct-build-execute', `change_name: ${name}`, `fingerprint: ${fingerprint}`, ...drafts];
  return lines.join('\n');
}

const VB = 'node sai/tools/validate-backfill-drafts.js';

const DRAFT_SHA = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const DRAFT_NAME = 'greeting-banner';
const TRANSFER_EXAMPLE_DIR = '/path/to/transfer-dir';
const referenceExample = (relative, sha256) => ({
  path: `${TRANSFER_EXAMPLE_DIR}/${relative}`, sha256, destination: `openspec/changes/${DRAFT_NAME}/${relative}`,
});
const DRAFT_REFERENCES = [referenceExample('proposal.md', DRAFT_SHA), referenceExample('.openspec.yaml', DRAFT_SHA)];
const SPEC_REFERENCES = [...DRAFT_REFERENCES, referenceExample('specs/greeting/spec.md', DRAFT_SHA)];
const DRAFT_SET_EXAMPLE = JSON.stringify({
  change_name: DRAFT_NAME,
  transfer_dir: TRANSFER_EXAMPLE_DIR,
  draft_references: SPEC_REFERENCES,
}, null, 2);
const ORDER_EXAMPLE = JSON.stringify({
  change_name: DRAFT_NAME,
  fingerprint: DRAFT_SHA,
  draft_references: SPEC_REFERENCES,
  prepared_references: SPEC_REFERENCES,
}, null, 2);
const ARCHIVE_ORDER_EXAMPLE = JSON.stringify({
  change_name: DRAFT_NAME,
  fingerprint: DRAFT_SHA,
  transfer_dir: TRANSFER_EXAMPLE_DIR,
  draft_references: DRAFT_REFERENCES,
}, null, 2);
// Canonical drafts the validate checks accept, with example values to replace; the help prints them.
const METADATA_EXAMPLE = [
  'schema: sai-workflow', 'created: 2026-05-21', 'backfilled: true', 'prior_intent: true',
  'backlog_origin: https://github.com/owner/repo/issues/7', 'explore_origin: [ses_example1, 805971e2-a1f0-4587-9672-97ffc6bb9d39]',
].join('\n');
const PROPOSAL_EXAMPLE = [
  INTENT_BANNER, '', '## Why', 'Users cannot see the greeting.', '', '## What Changes', '- Show the greeting in a banner.', '', '## Capabilities',
  '### New Capabilities', '- greeting: the greeting shows in a banner', '### Modified Capabilities', '- None', '', '## Impact',
  '- `src/greeting.js`', OUT_OF_SCOPE,
].join('\n');
const BACKFILL_ORDER = `${VB} order --target backfill --input-file order-input.json`;
const ARCHIVE_ORDER = `${VB} order --target archive --input-file archive-order-input.json`;
const REFERENCE_NOTE = 'Use the actual draft references and SHA-256 values from the prepared draft set.';

const USAGE = {
  subcommands: {
    validate: {
      usage: [`${VB} validate --input-file <path> [--harness <claude|opencode>] [--cwd <root>]`],
      notes: [
        'The input file holds {change_name, transfer_dir, draft_references}; stdout is the JSON evidence. Exit codes: 0 = ok; 1 = validation failed; 2 = usage error.', REFERENCE_NOTE,
        'Order of checks: the CLI probe first (reason `openspec-cli-unavailable` wins over any draft problem), then the references and the set shape,',
        `then the canonical form (reason \`${STRUCTURE_REASON}\`, with \`issues\`: [{destination, code, message}]), then, in a private project,`,
        `the check-delta-headers.js comparison of the spec drafts against the main specs (skipped for a no-specs set): requirement headers by verbatim`,
        `existence and MODIFIED scenario preservation (reason \`${DELTA_REASON}\`, the checker's verbatim JSON report in \`diagnostic.stdout\`; reason`,
        `\`${DELTA_INCOMPLETE_REASON}\` when the comparison cannot complete, a tooling failure rather than a draft failure), then \`openspec validate\`.`,
        '.openspec.yaml: the three-key form (schema: sai-workflow, created: <YYYY-MM-DD> date only, backfilled: true) or the four-key form (plus prior_intent: true);',
        'either may add backlog_origin (a canonical issue URL) and explore_origin ([<sessionID>, ...]); skip_specs: true only on a set with no capability spec; no other key.',
        'proposal.md: opens with the POST-HOC RECORD blockquote of its form as its first line, carries the headings',
        `${PROPOSAL_HEADINGS.join(', ')} once each and in that order, and ends \`## Impact\` with: ${OUT_OF_SCOPE}`,
        `Blockquote of the three-key form: ${PLAIN_BANNER}`,
        `Blockquote of the four-key form: ${INTENT_BANNER}`,
        'Issue codes: METADATA_LINE_INVALID, METADATA_KEY_UNKNOWN, METADATA_KEY_DUPLICATE, METADATA_KEY_MISSING, METADATA_VALUE_INVALID, METADATA_CREATED_INVALID,',
        'METADATA_BACKLOG_ORIGIN_INVALID, METADATA_EXPLORE_ORIGIN_INVALID, METADATA_SKIP_SPECS_WITH_SPECS, PROPOSAL_BANNER_MISSING, PROPOSAL_BANNER_MISMATCH,',
        'PROPOSAL_HEADING_MISSING, PROPOSAL_HEADING_DUPLICATE, PROPOSAL_HEADINGS_MISORDERED, PROPOSAL_OUT_OF_SCOPE_MISSING.',
        `Example .openspec.yaml (four-key form; replace the values with the real ones):\n${METADATA_EXAMPLE}`,
        `Example proposal.md (matching the four-key form; replace the content with the real one):\n${PROPOSAL_EXAMPLE}`,
      ],
      examples: [`${VB} validate --input-file draft-set.json --harness claude --cwd /path/to/project`],
      content: [{ invocation: `${VB} validate --input-file draft-set.json --harness claude --cwd /path/to/project`, text: DRAFT_SET_EXAMPLE }],
      flags: { '--input-file': true, '--harness': ['claude', 'opencode'], '--cwd': true },
    },
    check: {
      usage: [`${VB} check --fingerprint <sha256> --input-file <path> [--cwd <root>]`],
      notes: ['Pass the fingerprint returned by successful validation of this exact draft set.', REFERENCE_NOTE],
      examples: [`${VB} check --fingerprint ${DRAFT_SHA} --input-file draft-set.json --cwd /path/to/project`],
      content: [{ invocation: `${VB} check --fingerprint ${DRAFT_SHA} --input-file draft-set.json --cwd /path/to/project`, text: DRAFT_SET_EXAMPLE }],
      flags: { '--input-file': true, '--cwd': true, '--fingerprint': { pattern: /^[a-f0-9]{64}$/, expect: '64 hex characters' } },
      required: ['--fingerprint'],
    },
    write: {
      usage: [`${VB} write --fingerprint <sha256> --input-file <path> [--only <destination,...>] [--cwd <root>]`],
      notes: [
        'Pass the fingerprint returned by successful validation of this exact draft set. Runs `check`, verifies every reference and checks every destination,',
        'then writes each draft byte-for-byte to its destination under --cwd, creating only the parent directories it needs. stdout: {ok, fingerprint, written}.',
        'A failure before the first write writes nothing (written: []); a failure mid-write lists the written and the unwritten destinations. Exit 1 on any failure.',
        '--only (comma-separated destinations of the set) checks the complete set the same way and writes only those drafts, for a correction of named drafts.',
        REFERENCE_NOTE,
      ],
      examples: [
        `${VB} write --fingerprint ${DRAFT_SHA} --input-file draft-set.json --cwd /path/to/project`,
        `${VB} write --fingerprint ${DRAFT_SHA} --input-file draft-set.json --only openspec/changes/${DRAFT_NAME}/proposal.md --cwd /path/to/project`,
      ],
      content: [{ invocation: `${VB} write --fingerprint ${DRAFT_SHA} --input-file draft-set.json --cwd /path/to/project`, text: DRAFT_SET_EXAMPLE }],
      flags: { '--input-file': true, '--cwd': true, '--only': true, '--fingerprint': { pattern: /^[a-f0-9]{64}$/, expect: '64 hex characters' } },
      required: ['--fingerprint'],
    },
    order: {
      usage: [`${VB} order [--target <backfill|archive>] --input-file <path>`],
      notes: [
        'Input {change_name, fingerprint, draft_references, prepared_references (required for backfill), transfer_dir (archive)}. Prints the closed text of the backfill',
        'worker\'s `--direct-build-execute` order, or, for `archive`, the draft section of the archive worker\'s order.',
      ],
      examples: [BACKFILL_ORDER, ARCHIVE_ORDER],
      content: [
        { invocation: BACKFILL_ORDER, text: ORDER_EXAMPLE },
        { invocation: ARCHIVE_ORDER, text: ARCHIVE_ORDER_EXAMPLE },
      ],
      flags: { '--input-file': true, '--target': ['backfill', 'archive'] },
    },
  },
};

/** The production structured-input parse: the CLI and the help-example test share it. */
function parseInputText(text) {
  return JSON.parse(text);
}

function main(argv) {
  const { subcommand: command, options } = usageKit.parse(USAGE, argv);
  const input = parseInputText(readInput(options['input-file']));
  if (command === 'validate') return validate(input, options);
  if (command === 'order') return { ok: true, order: order(input, options.target) };
  if (command === 'write') return write(input, { cwd: options.cwd || process.cwd(), fingerprint: options.fingerprint, only: options.only === undefined ? null : String(options.only).split(',').filter(Boolean) });
  if (command === 'check' && /^[a-f0-9]{64}$/.test(options.fingerprint || '')) {
    const current = collect(input, options.cwd || process.cwd()).fingerprint;
    return { ok: current === options.fingerprint, fingerprint: current, ...(current === options.fingerprint ? {} : { error: 'Inputs changed; repeat validation before writing' }) };
  }
  throw new Error('Expected validate, order, write, or check --fingerprint <successful validation fingerprint>');
}
// A usage error exits 2; a failed validation (a domain failure) exits 1.
function cli(argv) {
  const guarded = usageKit.handle(USAGE, argv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples, ...(info.content.length ? { content: info.content } : {}) } : { ok: false, error: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }),
  });
  if (guarded !== null) return guarded;
  let result;
  try { result = main(argv); } catch (error) { result = { ok: false, error: error.message }; }
  process.stdout.write(result.ok && typeof result.order === 'string' ? `${result.order}\n` : `${JSON.stringify(result, null, 2)}\n`);
  return result.ok ? 0 : 1;
}
if (require.main === module) process.exitCode = cli(process.argv.slice(2));
module.exports = { collect, validate, write, checkStructure, order, parseInputText, main, USAGE, STRUCTURE_REASON, DELTA_REASON, DELTA_INCOMPLETE_REASON, PLAIN_BANNER, INTENT_BANNER, OUT_OF_SCOPE, METADATA_EXAMPLE, PROPOSAL_EXAMPLE };
