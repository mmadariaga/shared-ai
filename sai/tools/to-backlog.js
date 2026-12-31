'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess, stepLabel } = require('./backlog-process');
const { extractInputFile, readInput } = require('./input-reader');
const { readRequest, normalizeRequestText } = require('./yaml-subset');
const projectSettings = require('./project-settings');
const usageKit = require('./usage');
const review = require('./to-backlog-review');
const OPERATIONS = ['resolve', 'resolve-origin', 'query', 'publish', 'recover', 'read-update', 'query-update', 'update', 'recover-update', 'query-set', 'publish-set', 'recover-set', 'continue-set', 'query-set-update', 'update-set', 'recover-set-update', 'continue-set-update', 'lookup-slice', 'inspect-assignment', 'inspect-assignment-set', 'propose-assignment', 'assign', 'verify-assignment', 'apply-assignment'];

const TB = 'node sai/tools/to-backlog.js';

// One table of the input fields the adapters read. Each operation's help is rendered from it, so the help cannot drift from the operations.
const FIELD = {
  explicit: 'object with the optional strings `provider`, `repository`, `project`, and `organization`, the destination the caller names',
  reference: 'URL or reference of one work item or issue',
  provider: 'registered provider id, such as `github`',
  repository: 'resolved destination from `resolve`: GitHub uses `owner/repo`, GitLab uses a project URL, and Azure DevOps uses a project URL',
  title: 'one-line title, given with `description`',
  description: 'Markdown body, given with `title`',
  document: '`{document_file, document_hash}` of a verified change document; replaces `title` and `description`',
  documents: 'list of `{document_file, document_hash}` change documents of one slice set',
  baseline: 'baseline returned by the read or query step of the same item, given instead of `baseline_digest`',
  baseline_digest: 'SHA-256 digest of the baseline `read-update` returned (the digest of that baseline object alone), given instead of `baseline`',
  origin: 'URL of the originating issue or work item of a set',
  origin_baseline: 'baseline that `read-update` returned for the originating issue, given instead of `origin_baseline_digest`',
  origin_baseline_digest: 'SHA-256 digest of the baseline `read-update` returned for the originating issue, given instead of `origin_baseline`',
  change_name: 'lowercase hyphenated change name that identifies the slice set',
  receipt: 'new absolute path of the receipt file in an existing directory; the same path serves continuation and recovery',
  saved_receipt: 'absolute path of the receipt the publication attempt saved',
  confirmation: 'confirmation token of the query step, passed exactly; a continuation passes its continuation token',
  issueUrl: 'URL of the created issue, to choose among recovery candidates',
  automatic_retry: '`true` claims the single automatic retry the receipt allows; read by every provider in `continue-set` and `continue-set-update`, and by GitHub only in `recover`',
  auto_continue: '`true` verifies, then continues verified pending work in the same call with the single automatic retry when the receipt has not consumed it; the result adds `auto_continue`: `continued` (the result is the continuation result), `failed` (the continuation stopped; its message follows the verification), `exhausted` (the retry was already consumed), `needs-approval` (a `fallback` representation), or `not-applicable` (nothing verified to continue). Never combined with `confirmation` or `automatic_retry`',
  identified: 'array of issue URLs, one per item index, chosen during recovery of a set',
  fallback: '`written`: accept the written parent-child and dependency fallback when native relations fail',
  project: 'GitHub Project URL or `none`, or the Azure DevOps project; read by GitHub and Azure DevOps only, rejected by GitLab',
  type: 'Azure DevOps only: the work-item type, which its query needs',
  team: 'Azure DevOps only: the team, needed when `iteration` is `current`',
  iteration: 'Azure DevOps only: native iteration path, or `current`',
  parent: 'Azure DevOps only: parent work-item number or URL',
  assignToMe: 'Azure DevOps only: boolean; `true` assigns the authenticated user',
  description_format: 'Azure DevOps only: `html` keeps an HTML description body',
  approved: 'Azure DevOps only: `true` approves a pending planning continuation',
  choice: 'assignment only: `assign`, `replace`, or `keep`',
  expected_assignees: 'assignment only: the assignee IDs the caller expects; for `apply-assignment`, the assignees shown when the answer was given (`[]` for `assign`)',
  answer: 'assignment only: the held answer, `assign`, `keep`, or `replace`',
  expected_actor: 'assignment only: the authenticated user shown when the answer was given; omitted for an intent answer, which binds the inspected user',
  verify_only: 'assignment only: `true` inspects and checks the answer\'s target state without writing; the retry after `uncertain`',
  expected_parent: 'assignment verification only: the parent URL of the approved proposal, or `null` for a standalone issue; an absent value never verifies',
};

const PUBLISH_CONTENT = ['title', 'description'];
const CONTENT_NOTE = 'Content: either `title` and `description`, or `document`, never both.';
const YAML_NOTE = 'Write a request with model-drafted text as YAML in a `.yaml` file: a quoted `title` and `description: |` as a block scalar holding the Markdown, every line indented consistently under it (a less-indented line is rejected with its line number). JSON is still accepted.';
const BASELINE_NOTE = 'Baseline: give exactly one of `baseline` or `baseline_digest`; a digest stands for the whole baseline object, so a caller can pass it without copying the text.';
const SET_NOTE = 'Without `origin`: `repository` and the parent `title` are required. With `origin`: exactly one of `origin_baseline` or `origin_baseline_digest` is required, the origin keeps its title, and `repository`, when given, must be the origin\'s own.';
const BLOCKED_NOTE = 'With `origin`, `blocked` answers before any write with a `reason`: `origin-already-published` (the origin already carries a `sai-backlog-slices@1` parent marker), `origin-closed`, `origin-unavailable` (unreadable, or not editable by the authenticated user), `origin-destination-mismatch` (another provider or destination than the configured one), or `origin-unsupported` (the provider cannot publish under an originating issue).';
const RECOVERY = ['recover', 'recover-update', 'recover-set', 'recover-set-update'];
// The verb that continues each recovery verb's verified pending work. GitHub alone continues an individual creation
// (a pending Project insertion) through `recover`; Azure DevOps planning continuation always needs an explicit answer.
const AUTO_CONTINUE = { recover: 'recover', 'recover-set': 'continue-set', 'recover-set-update': 'continue-set-update' };
const AUTO_CONTINUE_RECOVER = ['github'];
const PLANNING = ['type', 'team', 'iteration', 'parent', 'assignToMe'];
const GITHUB_BASELINE = { title: 'Add initial export support', description: 'Describe the current behavior.' };
// The digest of GITHUB_BASELINE, the object the example stands for: the same SHA-256 the adapters compute.
const BASELINE_DIGEST_EXAMPLE = require('node:crypto').createHash('sha256').update(JSON.stringify(GITHUB_BASELINE)).digest('hex');
const DOCUMENT_EXAMPLE = {
  document_file: '/absolute/document.md',
  document_hash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
};
// The set inspection derives its references from the documents, so a caller cannot leave one out.
const ASSIGNMENT_SET_NOTE = [
  'Each document\'s `Backlog origin:` line is its linked reference; a document without one is listed in `unlinked`. Each reference, and `origin` when given, is resolved to its provider like `resolve-origin` and inspected with `inspect-assignment`, all in this one call.',
  'Result: {"status": "complete", "form": "concrete|intent|omit-keep", "issues": [{"change_name": "<name>|null", "reference": "<url>", "provider": "<registry id>|null", "status": "complete|failed", "actor": "<id>|null", "assignees": ["<id>"]|null, "parent": "<url>|null", "error": "<message>|null"}], "unlinked": ["<change name>"]}. `change_name` is null for the `origin` entry; `provider` is null when the reference matches no single registered provider.',
  'form: `omit-keep` when every document is linked and each document\'s own issue was inspected completely with its actor as its only assignee (a document linked to a parent fails inspection, so it is never omit-keep); the `origin` entry is inspected and listed but never decides omit-keep, unless a document is linked to it; `intent` when no document is linked and no `origin` is given; `concrete` otherwise.',
];
// One call matches a held answer against the current issue and applies it; a mismatch writes nothing.
const APPLY_NOTE = [
  'Match: the inspected `actor` equals `expected_actor` when given; `assign` matches an issue without assignees, or with the actor as its only assignee (verified read-only, no write); `keep` and `replace` match when the current assignees equal `expected_assignees`. On a match, `keep` (and the actor already alone) is verified read-only and the others are proposed, assigned, and verified in this call.',
  'Result: {"status": "complete", "outcome": "started|ask|uncertain|rejected", "verified": true|false, "reason": "<text>|null", "issue": "<url>|null", "actor": "<id>|null", "assignees": ["<id>"]|null, "parent": "<url>|null"}. `started`: the answer is in place and verified. `ask`: the issue, actor, or assignees changed; nothing was written, and `actor` and `assignees` are the current state to ask about. `uncertain`: the write may have happened, or verification failed; rerun with `verify_only: true`, never without it. `rejected`: nothing changed (a provider refusal, a failed inspection such as a parent issue, or a change between the calls).',
  'With `verify_only: true` nothing is written: `started` when the issue holds the answer\'s target, `uncertain` otherwise.',
  '`keep` or `replace` with an empty `expected_assignees` approves no shown set: `ask`, no write. `status` is `complete` and the exit code 0 whenever an outcome is returned: read `outcome`, never the exit code.',
];
const INPUT = {
  resolve: { required: [], optional: ['explicit'], note: 'Name in `explicit` only what the user supplied. The tool also reads the project\'s `backlog.provider`, `backlog.repository`, `backlog.project`, and `backlog.organization` from `.sai/settings.jsonc` in the working directory, and applies explicit input, then those settings, then the Git remotes; hosting never overrides a backlog choice, and the work-item type has no setting. Print the returned `warnings` and `notices` verbatim, one line each.', example: { explicit: { repository: 'https://github.com/owner/repo' } } },
  'resolve-origin': { required: ['reference'], optional: ['provider'], example: { reference: 'https://github.com/owner/repo/issues/7' } },
  query: { required: ['provider', 'repository'], optional: [...PUBLISH_CONTENT, 'document', 'project', ...PLANNING, 'description_format'], note: [CONTENT_NOTE, YAML_NOTE], example: { provider: 'github', repository: 'owner/repo', title: 'Add export', description: 'Describe the outcome.' } },
  publish: { required: ['provider', 'repository', 'receipt', 'confirmation'], optional: [...PUBLISH_CONTENT, 'document', 'project', ...PLANNING], note: [CONTENT_NOTE, YAML_NOTE], example: { provider: 'github', repository: 'owner/repo', title: 'Add export', description: 'Describe the outcome.', receipt: '/absolute/new/receipt.json', confirmation: 'token-from-query' } },
  recover: { required: ['provider', 'receipt'], optional: ['issueUrl', 'automatic_retry', 'confirmation', 'approved', 'auto_continue'], note: '`auto_continue` continues a GitHub pending Project insertion only; other providers return the verification.', example: { provider: 'github', receipt: '/absolute/existing/receipt.json' } },
  'read-update': { required: ['provider', 'reference'], optional: [], example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7' } },
  'query-update': { required: ['provider', 'reference'], optional: ['baseline', 'baseline_digest', ...PUBLISH_CONTENT, 'document'], note: [BASELINE_NOTE, CONTENT_NOTE, YAML_NOTE, 'A `ready` result also writes `review_file`, the update review beside `--input-file`, and shows it unchanged; without `--input-file` (stdin) the call fails.'], example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', baseline_digest: BASELINE_DIGEST_EXAMPLE, title: 'Add export', description: 'Describe the outcome.' } },
  update: { required: ['provider', 'reference', 'receipt', 'confirmation'], optional: ['baseline', 'baseline_digest', ...PUBLISH_CONTENT, 'document'], note: [BASELINE_NOTE, CONTENT_NOTE, YAML_NOTE], example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', baseline_digest: BASELINE_DIGEST_EXAMPLE, receipt: '/absolute/new/receipt.json', confirmation: 'token-from-query-update', title: 'Add export', description: 'Describe the outcome.' } },
  'recover-update': { required: ['provider', 'receipt'], optional: [], example: { provider: 'github', receipt: '/absolute/existing/receipt.json' } },
  'query-set': { required: ['provider', 'documents', 'description'], optional: ['repository', 'title', 'origin', 'origin_baseline', 'origin_baseline_digest', 'project', ...PLANNING], note: [SET_NOTE, BLOCKED_NOTE, YAML_NOTE], example: { provider: 'github', repository: 'owner/repo', title: 'Add export', description: 'Describe the whole objective.', documents: [DOCUMENT_EXAMPLE] } },
  'publish-set': { required: ['provider', 'documents', 'description', 'receipt', 'confirmation'], optional: ['repository', 'title', 'origin', 'origin_baseline', 'origin_baseline_digest', 'project', ...PLANNING], note: [SET_NOTE, YAML_NOTE], example: { provider: 'github', repository: 'owner/repo', title: 'Add export', description: 'Describe the whole objective.', documents: [DOCUMENT_EXAMPLE], receipt: '/absolute/new/receipt.json', confirmation: 'token-from-query-set' } },
  'recover-set': { required: ['provider', 'receipt'], optional: ['identified', 'fallback', 'auto_continue'], note: 'With `fallback`, `auto_continue` never continues: the changed representation needs an explicit answer.', example: { provider: 'github', receipt: '/absolute/existing/receipt.json' } },
  'continue-set': { required: ['provider', 'receipt', 'confirmation'], optional: ['fallback', 'automatic_retry'], example: { provider: 'github', receipt: '/absolute/existing/receipt.json', confirmation: 'continuation-token' } },
  'query-set-update': { required: ['provider', 'origin', ...PUBLISH_CONTENT, 'documents'], optional: [], note: [YAML_NOTE, 'A `ready` result also writes `review_file`, the set review beside `--input-file`, with one diff per changed item; without `--input-file` (stdin) the call fails.'], example: { provider: 'github', origin: 'https://github.com/owner/repo/issues/7', title: 'Add export', description: 'Describe the whole objective.', documents: [DOCUMENT_EXAMPLE] } },
  'update-set': { required: ['provider', 'origin', ...PUBLISH_CONTENT, 'documents', 'receipt', 'confirmation'], optional: [], note: YAML_NOTE, example: { provider: 'github', origin: 'https://github.com/owner/repo/issues/7', title: 'Add export', description: 'Describe the whole objective.', documents: [DOCUMENT_EXAMPLE], receipt: '/absolute/new/receipt.json', confirmation: 'token-from-query-set-update' } },
  'recover-set-update': { required: ['provider', 'receipt'], optional: ['auto_continue'], example: { provider: 'github', receipt: '/absolute/existing/receipt.json' } },
  'continue-set-update': { required: ['provider', 'receipt', 'confirmation'], optional: ['automatic_retry'], example: { provider: 'github', receipt: '/absolute/existing/receipt.json', confirmation: 'continuation-token' } },
  'lookup-slice': { required: ['provider', 'repository', 'change_name'], optional: ['project', 'type'], example: { provider: 'github', repository: 'owner/repo', change_name: 'add-export' } },
  'inspect-assignment': { required: ['provider', 'reference'], optional: [], example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7' } },
  'inspect-assignment-set': { required: ['documents'], optional: ['origin'], note: ASSIGNMENT_SET_NOTE, example: { documents: [DOCUMENT_EXAMPLE, { ...DOCUMENT_EXAMPLE, document_file: '/absolute/second-document.md' }], origin: 'https://github.com/owner/repo/issues/7' } },
  'propose-assignment': { required: ['provider', 'reference'], optional: ['choice'], example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', choice: 'assign' } },
  assign: { required: ['provider', 'reference', 'confirmation'], optional: ['choice'], note: 'Changes only the assignee of the proposed item. Result: `complete`; `rejected` when the provider\'s refusal proves no change was applied (Azure DevOps writes the authenticated user\'s unique name, not the identity ID, and refuses before the write without one); `uncertain` after any other failure (a transport error, a timeout, a server error): run `verify-assignment`, never replay `assign`.', example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', choice: 'assign', confirmation: 'token-from-propose-assignment' } },
  'verify-assignment': { required: ['provider', 'reference', 'expected_parent'], optional: ['choice', 'expected_assignees', 'confirmation'], example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', expected_parent: null, choice: 'keep', expected_assignees: ['octocat'], confirmation: 'token-from-propose-assignment' } },
  'apply-assignment': { required: ['provider', 'reference', 'answer', 'expected_assignees'], optional: ['expected_actor', 'verify_only'], note: APPLY_NOTE, example: { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', answer: 'replace', expected_actor: 'octocat', expected_assignees: ['hubot'] } },
};

// The provider registry of the installation this tool belongs to: an installed harness root holds `sai/tools/` beside
// `skills/to-backlog/`, a source checkout holds it beside `skills/universal/to-backlog/` (the reverse of the lookup in
// `skills/universal/to-backlog/scripts/prepare-temp.js`). Tool and registry therefore always come from one installation.
const REGISTRY_NOTE = 'Without `<registry.json>`, the provider registry of this tool\'s own installation is read (`skills/to-backlog/providers/registry.json` beside the installed `sai/tools/`, or `skills/universal/to-backlog/providers/registry.json` in a source checkout).';
function defaultRegistry(toolDirectory = __dirname, exists = fs.existsSync) {
  const found = ['../../skills/to-backlog/providers/registry.json', '../../skills/universal/to-backlog/providers/registry.json']
    .map(relative => path.join(toolDirectory, relative))
    .find(candidate => exists(candidate));
  if (!found) throw new Error('Provider registry skills/to-backlog/providers/registry.json not found beside this tool\'s installation; reinstall shared-ai or pass <registry.json>');
  return found;
}

// The help lines of one operation: each input field with its requirement and the providers that read it.
// The example request is the entry's content example, rendered by the shared usage module.
function inputNotes(operation) {
  const spec = INPUT[operation];
  const lines = ['Input fields of the request:'];
  // A recovery verb reads the receipt the attempt saved; every other verb names a new one.
  const describe = name => (name === 'receipt' && RECOVERY.includes(operation) ? FIELD.saved_receipt : FIELD[name]);
  for (const name of spec.required) lines.push(`  required ${name}: ${describe(name)}`);
  for (const name of spec.optional) lines.push(`  optional ${name}: ${describe(name)}`);
  if (!spec.required.length && !spec.optional.length) lines.push('  none');
  if (spec.note) lines.push(...[].concat(spec.note));
  return lines;
}

const USAGE = {
  subcommands: Object.fromEntries(OPERATIONS.map(operation => [operation, {
    usage: [`${TB} ${operation} [<registry.json>] --input-file <path>`],
    notes: [`The JSON or YAML request of the \`${operation}\` operation is the input file (stdin is also accepted); the JSON result is printed on stdout.`, REGISTRY_NOTE, ...inputNotes(operation)],
    examples: [`${TB} ${operation} --input-file request.yaml`],
    content: [{
      invocation: `${TB} ${operation} --input-file request.yaml`,
      text: JSON.stringify(INPUT[operation].example, null, 2),
    }],
    flags: { '--input-file': { once: true } },
    positionals: { min: 0, max: 1, names: ['registry.json'] },
  }])),
};

// `options` takes an optional `env` and `timeout` (ms) for the process; the default timeout applies when `timeout` is absent.
async function run(command, args, cwd, input, options = {}) {
  if (command === 'azure-sdk') return await require('./from-backlog').runAzureSdk(input);
  if (command === 'az') return await require('./from-backlog').run(command, args, input);
  const { env, timeout } = options;
  const result = await runProcess(command, args, { step: stepLabel(command, args), cwd, input, env, timeout, encoding: 'utf8', shell: false, maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${command}: ${result.error?.message || result.stderr || `exit ${result.status}`}`);
  return result.stdout;
}

// Both scp-style SSH and URL remotes are data, never executable text.
function address(value) {
  if (typeof value !== 'string') return null;
  const scp = /^(?:[^@/:]+@)?([^/:]+):([^\s]+)$/.exec(value);
  try {
    const url = scp && !value.includes('://') ? { hostname: scp[1], pathname: scp[2] } : new URL(value);
    return { host: url.hostname.toLowerCase(), repository: url.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '') };
  } catch { return null; }
}

function detect(value, registry, adapterLoader = loadAdapter) {
  const parsed = address(value);
  if (!parsed) return [];
  const classified = registry.providers.filter(entry => entry.classification === 'provider' && adapterLoader(entry).classify(value) === 'match');
  if (classified.length) return classified.map(entry => ({ provider: entry.id, repository: value }));
  const hosted = registry.providers.filter(entry => entry.hosts?.includes(parsed.host));
  const entries = hosted.length ? hosted : registry.providers.filter(entry => entry.resolution === 'provider' && entry.classification !== 'provider');
  return entries.map(entry => ({ provider: entry.id, repository: entry.resolution === 'provider' ? value : parsed.repository }));
}

function loadAdapter(entry) {
  if (!/^to-backlog-[a-z0-9-]+\.js$/.test(entry.adapter)) throw new Error('Invalid registry adapter');
  validateInstructions(entry);
  return require(path.join(__dirname, entry.adapter));
}

function validateInstructions(entry) {
  if (!/^providers\/[a-z0-9-]+\.md$/.test(entry.instructions)) throw new Error('Invalid provider instruction reference');
}

// A caller hands a change document over as a file reference, never as text: the tool verifies the file against its
// hash, and the title line becomes the issue title and the rest the description, so no model rewrites the agreement.
// `document` (one change) fills `title` and `description`; `documents` (a slice set) become the verified texts.
function resolveDocuments(request, documents = require('./change-document')) {
  const load = reference => typeof reference === 'string' ? reference
    : documents.verifyDocumentFile(reference?.document_file, reference?.document_hash);
  const resolved = { ...request };
  if (request.document !== undefined) {
    if (request.title !== undefined || request.description !== undefined) throw new Error('A request names either a document or a title and description, not both');
    const text = load(request.document);
    const checked = documents.checkDocument(text);
    if (!checked.ok) throw new Error(`The document is not a complete change document: ${[...new Set(checked.violations.map(entry => entry.problem))].join(', ')}`);
    Object.assign(resolved, documents.splitDocument(text));
    delete resolved.document;
  }
  if (request.documents !== undefined) {
    if (!Array.isArray(request.documents) || !request.documents.length) throw new Error('documents must list at least one change document reference');
    resolved.documents = request.documents.map(load);
  }
  return resolved;
}

// The registered providers a work-item reference can belong to: the named provider, a domainless path's provider, or the
// providers its address matches. `resolve-origin` and the assignment set share this resolution.
function originCandidates(reference, registry, provider) {
  if (provider) return registry.providers.filter(entry => entry.id === provider);
  if (typeof reference === 'string' && reference.startsWith('/') && !reference.startsWith('//')) return registry.providers.filter(entry => entry.originDomainless);
  return detect(reference, registry).map(row => registry.providers.find(entry => entry.id === row.provider));
}

const DOCUMENT_REFERENCE_KEYS = ['document_file', 'document_hash'];
// The closed request format of `inspect-assignment-set`; the help example passes it.
function validateAssignmentSetRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('The request must be an object');
  const unknown = Object.keys(request).filter(key => !['documents', 'origin'].includes(key));
  if (unknown.length) throw new Error(`Unknown request field: ${unknown.join(', ')}`);
  if (!Array.isArray(request.documents) || !request.documents.length) throw new Error('documents must list at least one change document reference');
  for (const [index, reference] of request.documents.entries()) {
    if (!reference || typeof reference !== 'object' || Array.isArray(reference)) throw new Error(`documents[${index}] must be {document_file, document_hash}`);
    const extra = Object.keys(reference).filter(key => !DOCUMENT_REFERENCE_KEYS.includes(key));
    if (extra.length) throw new Error(`documents[${index}] has unknown field: ${extra.join(', ')}`);
    if (typeof reference.document_file !== 'string' || !path.isAbsolute(reference.document_file)) throw new Error(`documents[${index}].document_file must be an absolute path`);
    if (typeof reference.document_hash !== 'string' || !/^[0-9a-f]{64}$/.test(reference.document_hash)) throw new Error(`documents[${index}].document_hash must be a sha256 hex digest`);
  }
  if (request.origin !== undefined && (typeof request.origin !== 'string' || !request.origin.trim())) throw new Error('origin must be the URL of the originating issue');
  return request;
}

// One inspection per distinct reference; a failure is reported per issue, never thrown, so one bad issue cannot hide the others.
async function inspectReference(reference, registry, io) {
  const candidates = originCandidates(reference, registry);
  if (candidates.length !== 1) return { status: 'failed', provider: null, error: 'origin-provider-ambiguous: the reference matches no single registered provider' };
  const provider = candidates[0].id;
  try {
    const result = await dispatch('inspect-assignment', { provider, reference }, registry, io);
    if (result.status !== 'complete') return { status: 'failed', provider, error: [result.status, result.reason, result.message].filter(Boolean).join(': ') };
    return { status: 'complete', provider, actor: result.actor, assignees: result.assignees, parent: result.parent ?? null };
  } catch (error) {
    return { status: 'failed', provider, error: error.message };
  }
}

// Every linked reference of a set, derived from its verified documents, and the originating issue, inspected in one call.
async function inspectAssignmentSet(request, registry, io = {}, documents = require('./change-document')) {
  validateAssignmentSetRequest(request);
  const linked = [], unlinked = [];
  for (const reference of request.documents) {
    const text = documents.verifyDocumentFile(reference.document_file, reference.document_hash);
    const checked = documents.checkDocument(text);
    if (!checked.name) throw new Error(`${reference.document_file} has no Change name`);
    const invalidOrigin = checked.violations.find(entry => entry.problem === 'INVALID_BACKLOG_ORIGIN');
    if (invalidOrigin) throw new Error(`${checked.name}: ${invalidOrigin.detail}`);
    if (checked.change.backlog_origin) linked.push({ change_name: checked.name, reference: checked.change.backlog_origin });
    else unlinked.push(checked.name);
  }
  const rows = [...linked];
  if (request.origin !== undefined && !linked.some(row => row.reference === request.origin)) rows.push({ change_name: null, reference: request.origin });
  const inspected = new Map();
  for (const row of rows) if (!inspected.has(row.reference)) inspected.set(row.reference, await inspectReference(row.reference, registry, io));
  const issues = rows.map(row => {
    const result = inspected.get(row.reference);
    return result.status === 'complete'
      ? { ...row, provider: result.provider, status: 'complete', actor: result.actor, assignees: result.assignees, parent: result.parent, error: null }
      : { ...row, provider: result.provider, status: 'failed', actor: null, assignees: null, parent: null, error: result.error };
  });
  const soleSelf = issue => issue.status === 'complete' && issue.assignees.length === 1 && issue.assignees[0] === issue.actor;
  let form = 'concrete';
  // The origin entry is listed so the question can name it, but only the documents' own issues decide omit-keep.
  const own = issues.filter(issue => issue.change_name !== null);
  if (!unlinked.length && own.length && own.every(soleSelf)) form = 'omit-keep';
  else if (!linked.length && request.origin === undefined) form = 'intent';
  return { status: 'complete', form, issues, unlinked };
}

// `provider-not-registered` when the registry lacks the provider; `capability-missing` when it lacks the operation.
function unsupportedReason(entry) {
  return entry ? 'capability-missing' : 'provider-not-registered';
}

function retryConsumed(receipt) {
  try { return JSON.parse(fs.readFileSync(receipt, 'utf8')).automatic_retry_consumed === true; } catch { return false; }
}

// `auto_continue` folds the fixed recovery sequence into one call: verify read-only first, then, only for verified
// pending work within the original approval, claim the receipt's single automatic retry through the continuing verb,
// whose `backlog-publication-retry` gate records it. A changed representation (`fallback`) and a consumed allowance
// return the verification unchanged, so the next continuation needs an explicit answer and its fresh token.
async function recoverOperation(operation, request, registry, io) {
  const { auto_continue: auto, ...verify } = request;
  if (auto !== undefined && auto !== true && auto !== false) throw new Error('auto_continue must be a boolean');
  if (auto === true && (verify.confirmation !== undefined || verify.automatic_retry !== undefined)) throw new Error('auto_continue verifies before it continues; pass no confirmation or automatic_retry with it');
  const verified = await dispatch(operation, verify, registry, io);
  if (auto !== true) return verified;
  const pending = verified.status !== 'complete' && typeof verified.continuation === 'string' && !(verified.candidates?.length);
  if (!pending || (operation === 'recover' && !AUTO_CONTINUE_RECOVER.includes(verify.provider))) return { ...verified, auto_continue: 'not-applicable' };
  if (verify.fallback !== undefined) return { ...verified, auto_continue: 'needs-approval' };
  if (retryConsumed(verify.receipt)) return { ...verified, auto_continue: 'exhausted' };
  try {
    const continued = await dispatch(AUTO_CONTINUE[operation], { provider: verify.provider, receipt: verify.receipt, confirmation: verified.continuation, automatic_retry: true }, registry, io);
    return { ...continued, auto_continue: 'continued' };
  } catch (error) {
    return { ...verified, auto_continue: 'failed', message: `Automatic continuation failed: ${error.message}; verify again before any other step` };
  }
}

async function dispatch(operation, request, registry, io) {
  const entry = registry.providers.find(item => item.id === request.provider);
  if (!entry?.capabilities.includes(operation)) return { status: 'unsupported', provider: request.provider, reason: unsupportedReason(entry) };
  const adapter = (io?.loadAdapter || loadAdapter)(entry);
  if (typeof adapter[operation] !== 'function') throw new Error(`Registered provider ${entry.id} does not implement ${operation}`);
  return await adapter[operation](request, io);
}

async function resolve({ explicit = {}, config = {}, remotes = [] }, registry, io = {}) {
  for (const input of [explicit, config]) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Destination must be an object');
    for (const [key, value] of Object.entries(input)) {
      if (!['provider', 'repository', 'project', 'organization'].includes(key) || typeof value !== 'string' || !value.trim()) throw new Error(`Invalid destination field: ${key}`);
    }
  }
  if (explicit.provider) {
    const entry = registry.providers.find(item => item.id === explicit.provider);
    if (!entry?.capabilities.includes('publish')) return { status: 'unsupported', provider: explicit.provider, reason: unsupportedReason(entry) };
  }
  const selected = { ...config, ...explicit };
  const detectAddress = value => detect(value, registry, io.loadAdapter || loadAdapter);
  const explicitAddress = detectAddress(explicit.repository);
  let provider = explicit.provider || (explicitAddress.length === 1 ? explicitAddress[0].provider : config.provider);
  let repository = selected.repository;
  const fromAddress = repository ? detectAddress(repository) : [];
  if (!provider && fromAddress.length === 1) provider = fromAddress[0].provider;
  const delegated = registry.providers.find(entry => entry.id === provider && entry.resolution === 'provider');
  if (delegated) {
    if (!delegated.capabilities.includes('publish')) return { status: 'unsupported', provider, reason: 'capability-missing' };
    validateInstructions(delegated);
    const result = await (io.loadAdapter || loadAdapter)(delegated).resolve({ explicit, config, remotes }, io);
    return { ...result, provider, instructions: delegated.instructions, adapter: delegated.adapter };
  }
  if (address(repository) && !fromAddress.length) return { status: 'needs_input', reason: 'unrecognized-destination', repository };
  if (fromAddress.length === 1) repository = fromAddress[0].repository;
  if (provider && fromAddress.length && !fromAddress.some(item => item.provider === provider)) {
    return { status: 'needs_input', reason: 'provider-destination-conflict' };
  }
  const candidates = [...new Map(remotes.flatMap(detectAddress).map(item => [`${item.provider}:${item.repository}`, item])).values()];
  if (!provider) {
    const unknownHosts = [...new Set(remotes.filter(value => !detectAddress(value).length).map(address).filter(Boolean).map(parsed => parsed.host))];
    if (unknownHosts.length) return { status: 'needs_input', reason: 'provider-ambiguous', candidates, unknownHosts };
    const providers = [...new Set(candidates.map(item => item.provider))];
    if (providers.length !== 1) return { status: 'needs_input', reason: 'provider-ambiguous', candidates };
    provider = providers[0];
  }
  const entry = registry.providers.find(item => item.id === provider);
  if (!entry || !entry.capabilities.includes('publish')) return { status: 'unsupported', provider, reason: unsupportedReason(entry) };
  validateInstructions(entry);
  if (entry.resolution === 'provider') {
    const result = await (io.loadAdapter || loadAdapter)(entry).resolve({ explicit, config, remotes }, io);
    return { ...result, provider, instructions: entry.instructions, adapter: entry.adapter };
  }
  // On GitHub `none` asks for no Project per request; the configured destination never means that.
  // Provider-resolved destinations (GitLab, Azure DevOps) keep their own `project` handling.
  if (provider === 'github' && config.project === 'none') throw new Error('backlog.project does not accept none; request no Project with project: none');
  if (!repository) {
    const repos = candidates.filter(item => item.provider === provider);
    if (repos.length !== 1) return { status: 'needs_input', reason: 'repository-ambiguous', provider, candidates: repos };
    repository = repos[0].repository;
  }
  return { status: 'resolved', provider, repository, project: selected.project, instructions: entry.instructions, adapter: entry.adapter };
}

// `publication.autoApprove` is read once per invocation and travels in `io`: every adapter adds it to the proposal its token binds.
// A `true` in either settings file grants it, the local file winning key by key.
function withAutoApprove(io, cwd) {
  return { ...io, autoApprove: projectSettings.autoApprove({ cwd }) };
}

// One stderr line per remote step: the step, the item index, the work item number and the elapsed time, never content or tokens.
function progress({ step, index, number, ms }) {
  process.stderr.write(`to-backlog: ${step}${index === undefined ? '' : ` item=${index}`}${number === undefined ? '' : ` number=${number}`} elapsed=${ms}ms\n`);
}

// The update operations whose `ready` result is shown as a review file beside the request.
const REVIEWED = ['query-update', 'query-set-update'];
// The review is built from the provider's `## Required note before approval` section, so a provider without it fails here.
function reviewed(result, request, registry, registryFile, inputFile) {
  if (result.status !== 'ready') return result;
  const entry = registry.providers.find(item => item.id === request.provider);
  if (!entry || !/^providers\/[a-z0-9-]+\.md$/.test(entry.updateInstructions || '')) throw new Error('Invalid update instruction reference');
  const note = review.providerNote(path.join(path.dirname(registryFile), '..', entry.updateInstructions));
  return { ...result, review_file: review.write(inputFile, review.render(result, note)) };
}

async function main(rawArgv) {
  const guarded = usageKit.handle(USAGE, rawArgv, {
    json: info => (info.help ? { usage: info.usage, notes: info.notes, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
      : { status: 'failure_before_publication', message: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }),
  });
  if (guarded !== null) return guarded;
  // Settings warnings stay visible when resolution fails after the read.
  let warnings = [];
  try {
    const { argv, inputFile } = extractInputFile(rawArgv);
    const [operation, registryArgument] = argv;
    if (!OPERATIONS.includes(operation) || argv.length > 2) {
      throw new Error(`Usage: node to-backlog.js ${OPERATIONS.join('|')} [<registry.json>]; JSON or YAML request in --input-file <path> (stdin also accepted); JSON result on stdout`);
    }
    const request = normalizeRequestText(readRequest(readInput(inputFile)));
    const registryFile = registryArgument || defaultRegistry();
    const registry = JSON.parse(fs.readFileSync(registryFile, 'utf8'));
    const cwd = process.cwd();
    const io = { run: async (command, args, input) => await run(command, args, cwd, input), progress };
    let result;
    if (operation === 'inspect-assignment-set') {
      result = await inspectAssignmentSet(request, registry, withAutoApprove(io, cwd));
    } else if (operation === 'resolve-origin') {
      const candidates = originCandidates(request.reference, registry, request.provider);
      if (candidates.length !== 1 || !candidates[0].capabilities.includes('read-update')) result = { status: 'needs_input', reason: 'origin-provider-ambiguous' };
      else {
        const entry = candidates[0];
        if (!/^providers\/[a-z0-9-]+\.md$/.test(entry.updateInstructions)) throw new Error('Invalid update instruction reference');
        result = { status: 'resolved', provider: entry.id, instructions: entry.updateInstructions, adapter: entry.adapter };
      }
    } else if (operation === 'resolve') {
      const settings = projectSettings.readBacklog({ cwd, providerIds: registry.providers.map(entry => entry.id) });
      const config = settings.config;
      warnings = settings.warnings;
      result = await resolve({ explicit: request.explicit, config }, registry, io);
      // Unsupported explicit providers and complete destinations need no Git.
      if (result.status === 'needs_input' && ['provider-ambiguous', 'repository-ambiguous', 'destination-ambiguous'].includes(result.reason)) {
        const remotes = (await run('git', ['remote', '-v'], cwd)).split(/\r?\n/).map(line => line.split(/\s+/)[1]).filter(Boolean);
        result = await resolve({ explicit: request.explicit, config, remotes }, registry, io);
      }
      const addressed = detect(request.explicit?.repository, registry);
      const addressProvider = addressed.length === 1 ? addressed[0].provider : undefined;
      result = projectSettings.report(result, { warnings, notices: [...(settings.notices || []), ...projectSettings.notices(config, request.explicit, result, addressProvider)] });
    } else if (AUTO_CONTINUE[operation]) {
      result = await recoverOperation(operation, request, registry, withAutoApprove(io, cwd));
    } else {
      result = await dispatch(operation, resolveDocuments(request), registry, withAutoApprove(io, cwd));
      if (REVIEWED.includes(operation)) result = reviewed(result, request, registry, registryFile, inputFile);
    }
    process.stdout.write(JSON.stringify(result) + '\n');
    return ['resolved', 'ready', 'complete', 'no_changes'].includes(result.status) ? 0 : 1;
  } catch (error) {
    process.stdout.write(JSON.stringify(projectSettings.report({ status: 'failure_before_publication', ...(error.reason ? { reason: error.reason } : {}), message: error.message }, { warnings })) + '\n');
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { reviewed, REVIEWED, run, address, detect, resolve, resolveDocuments, dispatch, defaultRegistry, recoverOperation, originCandidates, validateAssignmentSetRequest, inspectAssignmentSet, withAutoApprove, main, USAGE };
