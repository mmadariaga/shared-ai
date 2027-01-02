'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { extractInputFile, readInput } = require('./input-reader');
const { readRequest, normalizeRequestText } = require('./yaml-subset');
const backlog = require('./to-backlog');
const { makeTempDir } = require('./temp-root');
const { receiptPath: backlogReceiptPath } = require('./to-backlog-github');
const { checkPrTitleRules, checkAiAttribution } = require('./lint');
const { fetchEnvironment, FETCH_TIMEOUT_MS } = require('./new-change-branch');
const projectSettings = require('./project-settings');
const usageKit = require('./usage');
const riskSignals = require('./risk-signals');
const riskComments = require('./to-pr-comments');
const planPublication = require('./plan-publication');
const { closingLineOf, parseMetadata } = require('./archive-plan');
const { readBacklog } = projectSettings;
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
// Each publication attempt gets a new private directory and receipt; `io.makeTempDir` replaces the directory maker in tests.
function newReceipt(harness, io) {
  if (!['claude', 'opencode'].includes(harness)) throw new Error('publish requires harness: "claude" or "opencode"');
  return path.join((io.makeTempDir ?? makeTempDir)(harness, 'to-pr-'), 'receipt.json');
}
function receiptPath(file) {
  const canonical = backlogReceiptPath(file);
  // Reject symlinked ancestors as well as symlinked receipt files. The shared
  // backlog safeguard checks repository containment, ownership, mode and links.
  if (canonical !== path.resolve(file)) throw new Error('Receipt path must not pass through symbolic links');
  return canonical;
}
function loadAdapter(entry) {
  if (!/^to-pr-[a-z0-9-]+\.js$/.test(entry.adapter)) throw new Error('Invalid registry adapter');
  if (!/^providers\/[a-z0-9-]+\.md$/.test(entry.instructions)) throw new Error('Invalid provider instruction reference');
  return require(path.join(__dirname, entry.adapter));
}
function adapter(provider, io) {
  // Every operation uses the same registry supplied to the CLI, including recovery.
  const entry = io.registry.providers.find(item => item.id === provider);
  if (!entry?.capabilities.includes('publish')) throw new Error('Unsupported provider');
  return loadAdapter(entry);
}
const LEGACY_CONFIG = '.to-pr.json';
// E1/E2/E12: `pr.*` in the project settings first, then the deprecated `.to-pr.json` in the project root.
function configuration(registry, io) {
  const settings = projectSettings.readPr({ cwd: io.cwd, providerIds: registry.providers.filter(entry => entry.capabilities.includes('publish')).map(entry => entry.id) });
  const warnings = [...settings.warnings], notices = [...(settings.notices || [])];
  let legacy;
  try { legacy = JSON.parse(fs.readFileSync(path.join(settings.root, LEGACY_CONFIG), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const fromSettings = Object.keys(settings.config).length > 0;
  if (legacy !== undefined) warnings.push(`${LEGACY_CONFIG} is deprecated${fromSettings ? ' and ignored because pr.* in .sai/settings.jsonc is set' : ''}; move its keys to pr.* in .sai/settings.jsonc and delete it.`);
  if (fromSettings) return { config: settings.config, settings: true, warnings, notices };
  if (legacy?.type !== undefined) throw new Error('Work-item type is invocation-scoped');
  return { config: legacy || {}, settings: false, warnings, notices };
}
async function resolve(request, registry, io) {
  const explicit = request.explicit || {};
  // An injected `config` stands in for the files; otherwise the working directory's files supply it.
  const read = request.config === undefined && io.cwd ? configuration(registry, io) : { config: request.config || {}, settings: false, warnings: [], notices: [] };
  const config = read.config;
  const finish = result => {
    const addressed = read.settings ? backlog.detect(explicit.repository, registry, loadAdapter) : [];
    const addressProvider = addressed.length === 1 ? addressed[0].provider : undefined;
    const lines = read.settings ? [...projectSettings.notices(config, explicit, result, addressProvider, 'pr'), ...projectSettings.overrides(config, explicit, addressProvider, 'pr')] : [];
    return projectSettings.report(result, { warnings: read.warnings, notices: [...read.notices, ...lines] });
  };
  if (!explicit.provider && !config.provider) {
    const values = explicit.repository ? [explicit.repository] : config.repository ? [config.repository] : request.remotes || [];
    const hosts = registry.providers.flatMap(entry => entry.hosts || []);
    const unknownHosts = [...new Set(values.filter(value => !registry.providers.some(entry => entry.classification === 'provider' && loadAdapter(entry).classify(value) === 'match')).map(backlog.address).filter(Boolean).map(item => item.host).filter(host => !hosts.includes(host)))];
    if (unknownHosts.length) return finish({ status: 'needs_input', reason: 'provider-ambiguous', unknownHosts });
  }
  const result = await backlog.resolve({ ...request, explicit, config }, registry, { ...io, loadAdapter });
  if (result.status === 'resolved') loadAdapter(registry.providers.find(entry => entry.id === result.provider));
  return finish(result);
}
function ref(value) {
  if (typeof value !== 'string' || !value || value.startsWith('-') || /[\s~^:?*\[\\]/.test(value) || value.includes('..') || value.includes('@{')) throw new Error('Invalid branch or remote');
  return value;
}
// The ratings block stored in the change's review.md, checked against the merge-base of HEAD with the request's
// base: `fresh` carries the block to publish as is; `stale` and `absent` (including a block that cannot be
// checked) leave the ratings to be computed.
function inherentRisk(review, base, cwd) {
  try {
    const { state, block } = riskSignals.validate({ parent: base, text: review }, cwd);
    return state === 'fresh' ? { state, block } : { state };
  } catch { return { state: 'absent' }; }
}
// The language the SAI-drafted title subject and description use: the normalized `pr.language`, or English when the key is absent
// or invalid. The settings warnings travel with it, so an invalid value never falls back to English silently.
function draftLanguage(cwd) {
  const { value, warnings } = projectSettings.get('pr.language', { cwd });
  return { language: value ?? 'English', ...(warnings.length ? { warnings } : {}) };
}
// `publication.autoApprove`: the standing grant of the person who runs the command, to publish right after the complete proposal
// is shown. A `true` in either settings file grants it, the local file winning key by key. The tool reads it on every call and
// binds it into the proposals, so the confirmation tokens change when the key does; an unusable value reads as false.
const autoApproved = io => projectSettings.autoApprove({ cwd: io.cwd || process.cwd() });
const approvalField = flag => (flag ? { auto_approve: true } : {});
// `collect` omits the committed diff unless the request asks for it: `diff: true` returns the whole diff, and a list of paths returns
// the diff of those paths only. The default states the diff size so the caller can choose which form to request.
const DIFF_REQUEST = 'Repeat collect with "diff": true for the whole committed diff, or "diff": ["<path>", ...] for the diff of the listed paths.';
function diffRequest(value) {
  if (value === undefined || value === false || value === true) return value ?? false;
  if (Array.isArray(value) && value.length && value.every(item => typeof item === 'string' && item.trim() && !item.startsWith('-'))) return value;
  throw new Error('diff must be true, false, or a non-empty list of paths');
}
async function diffOutput(requested, range, git) {
  // `diffStats` names files from the repository root, so a listed path is read from there and literally: `pages/[id].js` is one file, not a pattern.
  if (Array.isArray(requested)) return { diff: await git(['diff', range, '--', ...requested.map(item => `:(top,literal)${item}`)]) };
  const whole = await git(['diff', range]);
  return requested === true ? { diff: whole } : { diff_omitted: { characters: whole.length, request: DIFF_REQUEST } };
}
// The statistics are what a caller picks the paths from: the wide limit keeps git from shortening a long path to `.../name`, and
// `core.quotePath=false` keeps a non-ASCII path readable.
const DIFF_STATS = ['-c', 'core.quotePath=false', 'diff', '--stat=4096', '--stat-graph-width=20'];
async function refExists(name, io) {
  try { await io.run('git', ['rev-parse', '--verify', '--quiet', `${name}^{commit}`]); return true; } catch { return false; }
}
// The ref every commit range of a pull request starts from (E1-E9). The base is fetched from the destination remote first, so the
// ranges never depend on how recent the last fetch was; a failed fetch falls back to the remote-tracking ref, then to the local base.
// `ref` is a full name (`refs/remotes/...` or `refs/heads/...`), so a tag or a local branch with the same short name never replaces it.
// It is null when none resolves, and `failure` says why the fetch failed. The warnings name each fallback that may be stale.
async function resolveBase(remote, base, io) {
  const tracking = `${remote}/${base}`, trackingRef = `refs/remotes/${tracking}`, localRef = `refs/heads/${base}`;
  let failure = null;
  if (remote) {
    try {
      await io.run('git', ['fetch', '--no-tags', remote, `+refs/heads/${base}:${trackingRef}`], undefined, { env: fetchEnvironment(io.cwd || process.cwd()), timeout: FETCH_TIMEOUT_MS });
      return { ref: trackingRef, warnings: [] };
    } catch (error) {
      // Git reports a failure in several lines; a warning is one line.
      failure = error.message.replace(/\s+/g, ' ').trim();
      if (await refExists(trackingRef, io)) return { ref: trackingRef, warnings: [`Fetching ${base} from ${remote} failed (${failure}), so the remote-tracking ref ${tracking} is used and may be stale.`] };
    }
  }
  if (!(await refExists(localRef, io))) return { ref: null, warnings: [], failure };
  const why = failure ? `Fetching ${base} from ${remote} failed (${failure}) and no remote-tracking ref ${tracking} exists` : `No remote is selected for ${base}`;
  return { ref: localRef, warnings: [`${why}, so the local branch ${base} is used and may be stale.`] };
}
async function collect(request, io) {
  const git = async args => (await io.run('git', args)).trim();
  const requestedDiff = diffRequest(request.diff);
  const source = ref(await git(['symbolic-ref', '--quiet', '--short', 'HEAD']));
  const head = await git(['rev-parse', 'HEAD']);
  const remotes = [];
  for (const name of (await git(['remote'])).split('\n').filter(Boolean)) remotes.push({ name, url: await git(['remote', 'get-url', name]), pushUrl: await git(['remote', 'get-url', '--push', name]) });
  const statusArgs = io.readOnly ? ['--no-optional-locks', 'status', '--porcelain=v1'] : ['status', '--porcelain=v1'];
  const state = { source, head, remotes, pending: await git(statusArgs), ...draftLanguage(io.cwd || process.cwd()) };
  if (!request.base) return state;
  const base = ref(request.base);
  // Without `remote`, the only remote of the repository is fetched; with none or several, the local base is used and a warning says so.
  const remote = request.remote === undefined ? (remotes.length === 1 ? remotes[0].name : null) : ref(request.remote);
  const resolved = await resolveBase(remote, base, io);
  if (!resolved.ref) throw new Error(`No ref resolves for base ${base}: fetch it from its remote or create the local branch${resolved.failure ? ` (fetching it from ${remote} failed: ${resolved.failure})` : ''}`);
  const range = resolved.ref;
  const warnings = [...(state.warnings || []), ...resolved.warnings];
  const context = {};
  if (request.change) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(request.change)) throw new Error('Invalid optional change name');
    for (const name of ['proposal', 'design', 'review', 'security', 'performance', 'accessibility']) {
      const file = path.join(io.cwd || process.cwd(), 'openspec', 'changes', request.change, `${name}.md`);
      try { context[name] = fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
  return { ...state, base, base_ref: range, inherent_risk: inherentRisk(context.review, range, io.cwd || process.cwd()), commits: await git(['log', `${range}..HEAD`, '--format=%H%n%s%n%b']), ...(await diffOutput(requestedDiff, `${range}...HEAD`, git)), diffStats: await git([...DIFF_STATS, `${range}...HEAD`]), context, ...(warnings.length ? { warnings } : {}) };
}
async function destination(request, io, { requireSinglePushUrl = false } = {}) {
  const provider = adapter(request.provider, io);
  const target = await provider.inspect(request.repository, io);
  const state = await collect({}, io);
  const candidates = state.remotes.filter(remote => {
    const same = value => { if (provider.sameRepository) return provider.sameRepository(value, target); const parsed = backlog.address(value); return parsed && parsed.host === target.host.split(':')[0] && parsed.repository === target.repository; };
    return same(remote.url) && same(remote.pushUrl);
  });
  const remote = request.remote ? candidates.find(item => item.name === request.remote) : candidates.length === 1 ? candidates[0] : null;
  const base = ref(request.base || target.defaultBranch);
  const unusable = message => Object.assign(new Error(message), { repository: target.url, base });
  if (!remote) throw unusable('Select an unambiguous remote whose fetch and push URLs match the destination; cross-repository branches require clarification');
  if (base === state.source) throw unusable('Source and target branches must differ');
  if (request.authorized_target !== undefined) {
    const expected = {
      provider: request.provider, host: target.host, repository_id: target.id,
      source: state.source, base, remote: remote.name, push_url: remote.pushUrl,
    };
    const held = request.authorized_target;
    if (!held || Object.keys(held).length !== Object.keys(expected).length ||
        Object.entries(expected).some(([key, value]) => value == null || held[key] !== value)) {
      throw refuse('target-changed', 'The publication destination differs from the authorized target');
    }
  }
  if (request.authorized_target !== undefined || requireSinglePushUrl) {
    let urls;
    try {
      urls = (await io.run('git', ['remote', 'get-url', '--push', '--all', '--', remote.name])).trim().split(/\r?\n/);
    } catch (error) {
      if (request.authorized_target === undefined) throw unusable(error.message);
      throw refuse('target-changed', 'The authorized push URL could not be verified');
    }
    if (urls.length !== 1 || urls[0] !== remote.pushUrl) {
      if (request.authorized_target !== undefined) throw refuse('target-changed', 'The remote no longer has the single authorized push URL');
      throw unusable('Select a remote with a single push URL matching the destination; cross-repository branches require clarification');
    }
  }
  return { target, source: state.source, head: state.head, base, remote: remote.name, pushUrl: remote.pushUrl };
}
async function pushQuery(request, io) {
  const proposal = await destination(request, io);
  const rows = (await io.run('git', ['ls-remote', '--heads', proposal.remote, `refs/heads/${proposal.source}`])).trim();
  const remoteHead = rows ? rows.split(/\s+/)[0] : null;
  const bound = { ...proposal, ...approvalField(autoApproved(io)) };
  return { status: remoteHead === proposal.head ? 'no_changes' : 'ready', proposal: bound, confirmation: digest(bound) };
}
// Unattended mode (`--unattended` on plan-commit, push and publish) is for a SAI coordinator that holds a recorded
// publication answer of `yes`: it replaces the approval and confirmation tokens and keeps every other check. An
// auto-approved publication (`publication.autoApprove` true) keeps the tokens and adds these refusals, because it asks no
// question. A refusal names its cause in `refusal`; the tool never retries one.
const UNATTENDED_OPERATIONS = ['plan-commit', 'push', 'publish'];
const refuse = (refusal, message, extra = {}) => Object.assign(new Error(message), { refusal, ...extra });
async function unattendedGuard(request, io) {
  if (request.force !== undefined && request.force !== false) throw refuse('force-push', 'A publication without an approval question never force pushes');
  let source = '';
  try { source = (await io.run('git', ['symbolic-ref', '--quiet', '--short', 'HEAD'])).trim(); } catch { /* A detached HEAD has no branch name. */ }
  if (!source) throw refuse('detached-head', 'A publication without an approval question refuses a detached HEAD: only a branch is published');
  const proposal = await destination(request, io);
  if (proposal.source === proposal.target.defaultBranch) throw refuse('default-branch', `A publication without an approval question refuses the default branch ${proposal.source}`);
  const provider = adapter(request.provider, io);
  if (typeof provider.closedRequests !== 'function') throw refuse('provider-unsupported', 'The provider cannot report merged and closed requests, so it cannot publish without an approval question');
  // An open request is updated. Without one, a merged or closed request of this branch is never reopened or duplicated.
  if (!(await provider.list(proposal.target, proposal.source, proposal.base, io)).length) {
    const [closed] = await provider.closedRequests(proposal.target, proposal.source, proposal.base, io);
    if (closed) throw refuse(`request-${closed.state}`, `Request ${closed.url} of branch ${proposal.source} was ${closed.state}, so no request is created or updated for it`, { request: closed });
  }
  return proposal;
}
// A push that reached the process bound may still have reached the remote: its outcome is read back, never assumed,
// and the push is never repeated on its own. A surviving git process may still be pushing, so the readback proves nothing final.
async function pushTimedOut(request, ready, io) {
  const { remote, source } = ready.proposal;
  let readback = 'unverified';
  try { readback = (await pushQuery(request, io)).status === 'no_changes' ? 'at-approved-commit' : 'not-at-approved-commit'; } catch { /* The readback is itself bounded and advisory. */ }
  const seen = { 'at-approved-commit': `The remote branch ${source} now holds the approved commit.`, 'not-at-approved-commit': `The remote branch ${source} does not hold the approved commit yet.`, unverified: 'The remote branch could not be read back.' }[readback];
  return { status: 'uncertain', reason: 'push-timeout', remote_state: readback, proposal: ready.proposal,
    message: `The push to ${remote} did not finish within the process limit and was stopped. ${seen} A git process may still be pushing, so the push is not repeated automatically; read the remote again before approving another push.` };
}
async function push(request, io) {
  const unattended = request.unattended === true;
  if (unattended || autoApproved(io)) await unattendedGuard(request, io);
  const ready = await pushQuery(request, io);
  if (!unattended && (request.approved !== true || ready.confirmation !== request.confirmation)) throw new Error('Independent exact remote and branch push approval required');
  if (ready.status === 'no_changes') return ready;
  const endpoint = request.authorized_target ? ['--', ready.proposal.pushUrl] : [ready.proposal.remote];
  try { await io.run('git', ['push', ...endpoint, `${ready.proposal.head}:refs/heads/${ready.proposal.source}`]); }
  catch (error) {
    if (error.reason !== 'process-timeout') throw error;
    return await pushTimedOut(request, ready, io);
  }
  const verified = await pushQuery(request, io);
  if (verified.status !== 'no_changes') throw new Error('Push could not be verified');
  return { status: 'complete' };
}
// Closing references (E1-E6): the tool computes and places the closing block.
const CLOSING_START = '<!-- sai-closing-refs:start -->', CLOSING_END = '<!-- sai-closing-refs:end -->';
const CLOSING_BLOCK = new RegExp(`\\s*${CLOSING_START}[\\s\\S]*?${CLOSING_END}`, 'g');
const CLOSING_KEYWORD = /\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\b:?[ \t]+(?:https?:\/\/([^\s/]+)\/([^\s#]+?)\/(?:-\/)?(?:issues|work_items)\/(\d+)|([\w.-]+(?:\/[\w.-]+)+)#(\d+)|#(\d+))/gi;
const ISSUE_URL = /^https?:\/\/([^/]+)\/(.+?)\/(?:-\/)?(?:issues|work_items)\/(\d+)\/?$/;
const issueKey = ref => `${ref.host}/${ref.repository}#${ref.number}`.toLowerCase();
const writtenIssue = (ref, target) => (ref.host.toLowerCase() === target.host.toLowerCase() && ref.repository.toLowerCase() === target.repository.toLowerCase() ? `#${ref.number}` : `${ref.repository}#${ref.number}`);
// Issues preceded by a closing keyword, qualified against the destination (I1).
function closingReferences(text, target) {
  return [...text.matchAll(CLOSING_KEYWORD)].map(match => match[3]
    ? { host: match[1], repository: match[2], number: Number(match[3]) }
    : { host: target.host, repository: match[4] || target.repository, number: Number(match[5] || match[6]) });
}
function uniqueReferences(refs) {
  const seen = new Set();
  return refs.filter(ref => !seen.has(issueKey(ref)) && seen.add(issueKey(ref)));
}
const CLOSING_LINE = /^Closes\s+(\S+)#(\d+)$/;
// The change's backlog origin (I1-I3): the active `.openspec.yaml` first, then its archived directory.
function originIn(text) {
  if (text === null) return null;
  let origin;
  try { origin = parseMetadata(text).backlog_origin; } catch (error) { return { state: 'unreadable', reason: error.message }; }
  return typeof origin === 'string' && origin ? { state: 'found', origin } : { state: 'none' };
}
function changeOrigin(name, io) {
  const cwd = io.cwd || process.cwd();
  const read = file => { try { return fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
  const active = read(path.join(cwd, 'openspec', 'changes', name, '.openspec.yaml'));
  // An active .openspec.yaml is authoritative once it exists: without an origin it adds nothing, archived or not.
  if (active !== null) return originIn(active);
  const archiveRoot = path.join(cwd, 'openspec', 'changes', 'archive');
  let archived = [];
  try {
    const pattern = new RegExp(`^(?:\\d{4}-\\d{2}-\\d{2}-)?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
    archived = fs.readdirSync(archiveRoot, { withFileTypes: true }).filter(entry => entry.isDirectory() && pattern.test(entry.name)).map(entry => entry.name).sort().reverse();
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  let sawMetadata = false;
  for (const directory of archived) {
    const text = read(path.join(archiveRoot, directory, '.openspec.yaml'));
    if (text === null) continue;
    sawMetadata = true;
    return originIn(text);
  }
  return { state: sawMetadata ? 'none' : 'missing' };
}
// The origin-driven reference of the closing set (I3): the explicit line first, then `closing_change` metadata.
function closingOrigin(request, selected, io, warnings) {
  if (request.closing_line) {
    const match = CLOSING_LINE.exec(request.closing_line.trim());
    if (!match) return {};
    // The explicit line carries no host; when the change metadata is readable, its origin host decides (E4).
    if (request.closing_change) {
      const origin = changeOrigin(request.closing_change, io);
      if (origin.state === 'found') {
        let host = null;
        try { host = new URL(origin.origin).hostname; } catch { /* Not a URL: no host to compare. */ }
        if (host && host.toLowerCase() !== selected.target.host.toLowerCase()) return {};
      }
    }
    return { ref: { host: selected.target.host, repository: match[1], number: Number(match[2]) } };
  }
  if (!request.closing_change) return {};
  const origin = changeOrigin(request.closing_change, io);
  if (origin.state === 'missing') {
    warnings.push(`The change ${request.closing_change} has no .openspec.yaml in its active or archived directory, so no closing reference was added.`);
    return {};
  }
  if (origin.state === 'unreadable') {
    warnings.push(`The .openspec.yaml of ${request.closing_change} cannot be read (${origin.reason}), so no closing reference was added.`);
    return {};
  }
  if (origin.state !== 'found') return {};
  let host = null;
  try { host = new URL(origin.origin).hostname; } catch { /* Not a URL: closingLineOf reports it below. */ }
  // An origin on another host, Azure included, adds no line and no warning.
  if (host && host.toLowerCase() !== selected.target.host.toLowerCase()) return {};
  const closing = closingLineOf(origin.origin);
  if (closing.status === 'unsupported-provider') return {};
  if (closing.warning) {
    warnings.push(`${closing.warning}; ${request.closing_change} gets no closing reference`);
    return {};
  }
  const match = CLOSING_LINE.exec(closing.line || '');
  return match ? { ref: { host: selected.target.host, repository: match[1], number: Number(match[2]) } } : {};
}
// E5: the branch id closes its issue only when it has children and all are covered.
async function branchParent(request, selected, provider, covered, io) {
  const id = /^[^/]+\/([1-9]\d*)_/.exec(selected.source)?.[1];
  if (!id) return {};
  const { config } = readBacklog({ cwd: io.cwd || process.cwd() });
  if (config.provider && config.provider !== request.provider) return {};
  let repository = selected.target.repository;
  if (config.repository) {
    const url = /^https?:\/\//.test(config.repository) ? new URL(config.repository) : null;
    if (url && url.host.toLowerCase() !== selected.target.host.toLowerCase()) return {};
    repository = url ? url.pathname.replace(/^\/|\/$|\.git$/g, '') : config.repository;
  }
  const ref = { host: selected.target.host, repository, number: Number(id) };
  if (covered.has(issueKey(ref))) return {};
  const children = await provider.closing.children(provider.closing.issueUrl(repository, ref.number, selected.target), io);
  if (children.status !== 'complete') return { warning: `Issue ${writtenIssue(ref, selected.target)} from the branch name was not evaluated for closing: ${children.message}` };
  const done = children.children.length && children.children.every(child => {
    const found = ISSUE_URL.exec(child.url);
    return child.state === 'CLOSED' || (found && covered.has(issueKey({ host: found[1], repository: found[2], number: Number(found[3]) })));
  });
  return done ? { ref } : {};
}
// E1-E6: the description with its closing block, plus warnings to show before approval.
async function withClosingBlock(request, selected, io) {
  const provider = adapter(request.provider, io);
  const warnings = [];
  if (!provider.closing) return { description: request.description, warnings };
  // The same base as the description inputs of `collect` (E1, E9): no ref at all leaves the commit references empty.
  const resolved = await resolveBase(selected.remote, selected.base, io);
  warnings.push(...resolved.warnings);
  let log = '';
  if (!resolved.ref) warnings.push(`Commit log unavailable, so no closing references were computed: no ref resolves for base ${selected.base}${resolved.failure ? ` (fetching it from ${selected.remote} failed: ${resolved.failure})` : ''}`);
  else {
    try { log = await io.run('git', ['log', `${resolved.ref}..HEAD`, '--format=%H%n%s%n%b']); }
    catch (error) { warnings.push(`Commit log unavailable, so no closing references were computed: ${error.message}`); }
  }
  const stripped = request.description.replace(CLOSING_BLOCK, '');
  const text = stripped.trimEnd();
  const origin = closingOrigin(request, selected, io, warnings);
  const found = uniqueReferences([...(origin.ref ? [origin.ref] : []), ...closingReferences(log, selected.target)]);
  const manual = closingReferences(text, selected.target);
  const parent = await branchParent(request, selected, provider, new Set([...found, ...manual].map(issueKey)), io);
  if (parent.warning) warnings.push(parent.warning);
  const handWritten = new Set(manual.map(issueKey));
  const closable = [...found, ...(parent.ref ? [parent.ref] : [])].filter(ref => ref.host.toLowerCase() === selected.target.host.toLowerCase());
  for (const ref of found.filter(ref => !closable.includes(ref))) warnings.push(`Issue ${ref.host}/${ref.repository}#${ref.number} is on another host and cannot be closed from this request.`);
  const lines = closable.filter(ref => !handWritten.has(issueKey(ref))).map(ref => `Closes ${writtenIssue(ref, selected.target)}`);
  const block = lines.length ? `${text}${text ? '\n\n' : ''}${CLOSING_START}\n${lines.join('\n')}\n${CLOSING_END}` : stripped === request.description ? request.description : text;
  return { description: block, warnings };
}
const UNSUPPORTED_LABELLING = 'no assignee or labels: the provider does not support them';
// Creation only: the current user and the requested labels bounded to the project's real label list.
// Every read or selection problem is a warning; none of them stops the proposal.
async function labelling(request, selected, provider, io) {
  if (!provider.currentUser || !provider.labels) return { warnings: [UNSUPPORTED_LABELLING] };
  const warnings = [], failedReads = [];
  let assignee, available, userFailed = false, labelsFailed = false;
  try { assignee = await provider.currentUser(selected.target, io); } catch (error) { userFailed = true; failedReads.push(`The current user could not be read, so no assignee is set: ${error.message}`); }
  try { available = await provider.labels(selected.target, io); } catch (error) { labelsFailed = true; failedReads.push(`The project labels could not be read, so no labels are applied: ${error.message}`); }
  const requested = [...new Set(Array.isArray(request.labels) ? request.labels : [])];
  const labels = requested.filter(name => typeof name === 'string' && available?.includes(name));
  const dropped = requested.filter(name => !labels.includes(name));
  // Without the label list every name is dropped, so the warning belongs to the failed read.
  if (dropped.length) (labelsFailed ? failedReads : warnings).push(`Labels not in the project's label list were dropped: ${dropped.map(String).join(', ')}`);
  return { assignee, labels, available, warnings: [...failedReads, ...warnings], failedReads, userFailed, labelsFailed };
}
const baseline = ({ assignees, labels, ...row }) => row;
function validateDescription(provider, description, overflowLimit) {
  const limit = provider === 'azuredevops' ? 4000 : Number.isSafeInteger(overflowLimit) && overflowLimit > 0 ? overflowLimit : undefined;
  if (limit && description.length > limit) {
    const details = { provider, length: description.length, limit, excess: description.length - limit };
    throw Object.assign(new Error(`Description exceeds provider limit: ${JSON.stringify(details)}`), { code: 'description-too-long', ...details });
  }
}
function validateQueryRequest(request) {
  if (typeof request.title !== 'string' || /[\r\n]/.test(request.title) || typeof request.description !== 'string' || !request.description.trim()) throw new Error('Single-line title and nonempty description required');
  // `publish_pr_as_draft` is the one request-state field: absent or true creates a missing request as a draft and keeps the
  // state of an existing one; false creates a missing request ready for review and marks an existing draft ready.
  if (request.draft !== undefined || request.ready !== undefined) throw new Error('The draft and ready request fields are retired; send publish_pr_as_draft');
  if (request.publish_pr_as_draft !== undefined && typeof request.publish_pr_as_draft !== 'boolean') throw new Error('publish_pr_as_draft must be a boolean');
  if (request.closing_change !== undefined && (typeof request.closing_change !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(request.closing_change))) throw new Error('closing_change must be a change name');
  if (request.closing_line !== undefined && (typeof request.closing_line !== 'string' || !CLOSING_LINE.test(request.closing_line.trim()))) throw new Error('closing_line must be a complete Closes owner/repo#N line');
  const violations = checkPrTitleRules(request.provider === 'gitlab' ? request.title.replace(/^Draft:\s*/i, '') : request.title);
  if (violations.length) throw new Error(`Invalid request title: ${JSON.stringify(violations)}`);
}

// `build` rebuilds the proposal around a given assignee and labels, for publish's fallback.
async function prepareQuery(request, io) {
  validateQueryRequest(request);
  const asDraft = request.publish_pr_as_draft !== false;
  const selected = await destination(request, io);
  const provider = adapter(request.provider, io);
  const rows = await provider.list(selected.target, selected.source, selected.base, io);
  if (rows.length > 1) throw new Error('Multiple matching requests; resolve ambiguity before publication');
  const warning = rows[0] && provider.concurrencyWarning;
  const { description, warnings } = await withClosingBlock(request, selected, io);
  validateDescription(request.provider, description, request.risk_placement === 'comment' ? request.description_overflow?.limit : undefined);
  // GitLab's supported draft write is its title prefix; bind the actual wire title.
  if (request.provider === 'gitlab') {
    const draft = rows[0] ? asDraft && rows[0].isDraft === true : asDraft;
    if (/^Draft:\s*/i.test(request.title) && !draft) throw new Error('Draft title requires publish_pr_as_draft: true on a new or draft request');
    if (draft) request = { ...request, title: `Draft: ${request.title.replace(/^Draft:\s*/i, '')}` };
  }
  const inherent_risk = await riskComments.plan(request, description, provider, selected.target, rows[0], io);
  const attribution = request.allow_attribution === true ? [] : checkAiAttribution(description, 'request description');
  if (attribution.length) throw new Error(`Invalid request description: ${JSON.stringify(attribution)}`);
  if (inherent_risk && request.allow_attribution !== true && checkAiAttribution(inherent_risk.body, 'risk comment').length) throw new Error('Invalid risk comment: AI_ATTRIBUTION');
  const applied = rows[0] ? { warnings: [] } : await labelling(request, selected, provider, io);
  // The closing fields enter the proposal, so the approval digest binds them (I1).
  const closing = {
    ...(request.closing_change !== undefined ? { closing_change: request.closing_change } : {}),
    ...(request.closing_line !== undefined ? { closing_line: request.closing_line.trim() } : {}),
  };
  const build = (assignee, labels) => ({ provider: request.provider, ...selected, ...closing, existing: rows[0] ? baseline(rows[0]) : null, title: request.title, description,
    ...(inherent_risk ? { inherent_risk } : {}), publish_pr_as_draft: asDraft,
    ...(assignee ? { assignee } : {}), ...(labels ? { labels } : {}), ...(warning ? { concurrency_warning: warning } : {}), ...approvalField(autoApproved(io)) });
  const proposal = build(applied.assignee, applied.labels);
  const prMatches = rows[0]?.title === request.title && rows[0]?.description === description && (asDraft || rows[0]?.isDraft !== true);
  const matches = prMatches && (!inherent_risk?.required || inherent_risk.existing?.body === inherent_risk.body);
  const all = [...warnings, ...applied.warnings];
  const ready = { status: matches ? 'no_changes' : 'ready', proposal, confirmation: digest(proposal), ...(applied.available ? { available_labels: applied.available } : {}), ...(all.length ? { warnings: all } : {}) };
  return { ready, applied, build, prMatches };
}
async function query(request, io) { return (await prepareQuery(request, io)).ready; }
// E10: a user or label read that fails when publish re-queries never rejects an approved creation. The assignee and
// labels the caller echoes back stand in for the failed read only when the approval digest proves they are exactly the approved ones.
function approvedWithFailedReads({ ready, applied, build }, request) {
  if (request.confirmation === ready.confirmation || !(applied.userFailed || applied.labelsFailed)) return ready;
  const echoed = request.assignee;
  const assignee = applied.userFailed && typeof echoed?.login === 'string' ? { ...(echoed.id !== undefined ? { id: echoed.id } : {}), login: echoed.login } : applied.assignee;
  const labels = applied.labelsFailed && Array.isArray(request.labels) ? [...new Set(request.labels.filter(name => typeof name === 'string'))] : applied.labels;
  const proposal = build(assignee, labels);
  if (digest(proposal) !== request.confirmation) return ready;
  const note = [applied.userFailed && 'the current user', applied.labelsFailed && 'the project labels'].filter(Boolean).join(' and ');
  // The approved values replace the failed reads, so the warnings that say nothing is applied no longer hold.
  const kept = (ready.warnings || []).filter(item => !applied.failedReads.includes(item));
  return { ...ready, proposal, confirmation: digest(proposal), warnings: [...kept, `${note} could not be re-read at publication; the approved assignee and labels are applied unchanged`] };
}
// The outcome with the warnings of its query and of its write, whatever its status. After a complete creation, every difference between
// the approved assignee and labels and the request's actual ones is a warning too.
function labellingOutcome(outcome, proposal, result, notices = []) {
  const warnings = [...notices, ...(result?.warnings || [])];
  if (outcome.status === 'complete' && !proposal.existing && !result?.warnings?.length && proposal.labels) {
    const differences = (expected, actual, label) => {
      const have = Array.isArray(actual) ? actual : [];
      const missing = expected.filter(name => !have.includes(name)), unexpected = have.filter(name => !expected.includes(name));
      if (missing.length) warnings.push(`The request is missing the approved ${label}: ${missing.join(', ')}`);
      if (unexpected.length) warnings.push(`The request carries ${label} that were not approved: ${unexpected.join(', ')}`);
    };
    differences(proposal.assignee ? [proposal.assignee.login] : [], outcome.request?.assignees, 'assignee');
    differences(proposal.labels, outcome.request?.labels, 'labels');
  }
  return warnings.length ? { ...outcome, warnings } : outcome;
}
async function publish(request, io) {
  if (request.receipt !== undefined) throw new Error('publish creates its own receipt: send harness ("claude" or "opencode") instead of receipt');
  const unattended = request.unattended === true;
  if (unattended || autoApproved(io)) await unattendedGuard(request, io);
  const prepared = await prepareQuery(request, io);
  const ready = unattended ? prepared.ready : approvedWithFailedReads(prepared, request);
  // The publication result carries every warning of its query (base fallbacks included), and the re-read note of E10.
  const notices = ready.warnings || [];
  if (!unattended && (request.approved !== true || request.confirmation !== ready.confirmation)) throw new Error('Exact destination, baseline and content approval required; review again');
  if (ready.status === 'no_changes') return ready;
  if ((await pushQuery(request, io)).status !== 'no_changes') {
    if (unattended) throw refuse('not-published', 'Branch is not published at the commit to publish; push it first');
    throw new Error('Branch is not published at the approved commit; obtain independent push approval');
  }
  request = { ...request, receipt: receiptPath(newReceipt(request.harness, io)) };
  const provider = adapter(request.provider, io);
  const receipt = { proposal: ready.proposal, pr: { status: prepared.prMatches ? 'complete' : 'pending' }, comment: { status: ready.proposal.inherent_risk?.required ? 'pending' : 'not_required', attempted: false }, ...(provider.publicationEvidence ? { evidence: await provider.publicationEvidence(ready.proposal, io) } : {}) };
  fs.writeFileSync(request.receipt, JSON.stringify(receipt), { flag: 'wx', mode: 0o600 });
  let submitted = false;
  try {
    const result = prepared.prMatches ? ready.proposal.existing : await provider.mutate(ready.proposal, io);
    submitted = true;
    receipt.pr = { status: 'complete', request: result };
    if (receipt.evidence) {
      receipt.evidence.result = result;
    }
    fs.writeFileSync(request.receipt, JSON.stringify(receipt), { mode: 0o600 });
    const verified = await recover({ receipt: request.receipt }, io);
    if (verified.pr?.status === 'complete' && receipt.comment.status === 'pending') return labellingOutcome(await writeComment(request.receipt, io), ready.proposal, result, notices);
    return labellingOutcome(verified, ready.proposal, result, notices);
  } catch (error) { return { status: !submitted && error.rejected ? 'rejected' : 'uncertain', receipt: request.receipt, message: error.message,
    pr: { status: submitted ? 'verification_pending' : error.rejected ? 'rejected' : 'uncertain' }, comment: receipt.comment, ...(notices.length ? { warnings: notices } : {}) }; }
}
// The request is complete only when its content and the requested publish_pr_as_draft state are both verified, so a risk comment
// (visible to others) is never written on an unverified state.
function requestStatus(result) {
  const status = result.content_status || result.status;
  return status === 'complete' && result.publish_pr_as_draft?.status === 'pending' ? 'pending' : status;
}
async function recover(request, io) {
  request = { ...request, receipt: receiptPath(request.receipt) };
  const receipt = JSON.parse(fs.readFileSync(request.receipt, 'utf8'));
  const { proposal, evidence } = receipt;
  const provider = adapter(proposal.provider, io);
  let result;
  if (provider.recoverPublication) {
    if (!evidence || !Array.isArray(evidence.previous)) throw new Error('Missing private publication evidence');
    result = await provider.recoverPublication(proposal, evidence, io, request);
  } else {
    const target = await provider.inspect(proposal.target.url, io);
    if (target.id !== proposal.target.id || target.host !== proposal.target.host) throw new Error('Recovery destination identity changed');
    const rows = await provider.list(target, proposal.source, proposal.base, io);
    const candidates = rows.filter(row => (!proposal.existing || row.number === proposal.existing.number) && row.title === proposal.title && row.description === proposal.description);
    const asDraft = proposal.publish_pr_as_draft !== false;
    // A draft request keeps the state of an existing request; a ready one needs a request that is not a draft.
    const draftVerified = asDraft ? proposal.existing || candidates[0]?.isDraft === true : candidates[0]?.isDraft !== true;
    const stateField = status => ({ publish_pr_as_draft: { value: asDraft, status } });
    result = candidates.length === 1 && draftVerified ? { status: 'complete', request: candidates[0], ...stateField('complete') } : { status: 'uncertain', candidates: rows, ...stateField('pending'), message: 'Read-only recovery cannot verify the approved content and publish_pr_as_draft state; do not repeat creation' };
  }
  const pr = { status: requestStatus(result), ...(result.request ? { request: result.request } : {}) };
  if (!proposal.inherent_risk?.required) return { ...result, receipt: request.receipt, pr, comment: { status: 'not_required' } };
  receipt.pr = pr;
  if (receipt.pr.status === 'complete') {
    try {
      const row = await riskComments.current(proposal, result.request, provider, io);
      receipt.comment = { ...receipt.comment, status: row?.body === proposal.inherent_risk.body ? 'complete' : receipt.comment?.attempted ? 'uncertain' : 'pending', current: row };
    } catch (error) { receipt.comment = { ...receipt.comment, status: 'uncertain', message: error.message }; }
  }
  fs.writeFileSync(request.receipt, JSON.stringify(receipt), { mode: 0o600 });
  const complete = result.status === 'complete' && receipt.comment.status === 'complete';
  const safe = result.status === 'complete' && receipt.comment.status === 'pending' && !receipt.comment.attempted && digest(receipt.comment.current) === digest(proposal.inherent_risk.existing);
  return { ...result, status: complete ? 'complete' : result.status === 'complete' ? 'partial_failure' : 'uncertain', receipt: request.receipt,
    pr: receipt.pr, comment: receipt.comment, ...(!complete ? { message: 'PR and risk comment have separate outcomes; recover before retrying the pending comment only.' } : {}),
    ...(safe ? { continuation: digest(receipt) } : {}) };
}
async function writeComment(file, io) {
  const receipt = JSON.parse(fs.readFileSync(file, 'utf8')), { proposal } = receipt;
  const provider = adapter(proposal.provider, io), risk = proposal.inherent_risk;
  try {
    if (await provider.commentActor(proposal.target, io) !== risk.actor) throw new Error('Authenticated comment author changed');
    const row = await riskComments.current(proposal, receipt.pr.request, provider, io);
    if (row?.body === risk.body) return await recover({ receipt: file }, io);
    if (receipt.comment.attempted || digest(row) !== digest(risk.existing)) throw new Error('Comment baseline changed or submission remains uncertain; clarify before modification');
    receipt.comment.attempted = true;
    fs.writeFileSync(file, JSON.stringify(receipt), { mode: 0o600 });
    await provider.writeComment(proposal.target, receipt.pr.request, row, risk.body, io);
  } catch (error) {
    if (error.rejected || /\bHTTP(?: status)?\s*[:=]?\s*(?:400|401|403|404|409|412|422)\b/i.test(error.message)) receipt.comment.attempted = false;
    receipt.comment.message = error.message;
    fs.writeFileSync(file, JSON.stringify(receipt), { mode: 0o600 });
  }
  return await recover({ receipt: file }, io);
}
async function resume(request, io) {
  const result = await recover(request, io);
  if (result.status === 'complete') return result;
  if (request.approved !== true || !result.continuation || request.confirmation !== result.continuation) throw new Error('Exact pending-comment approval required after read-only recovery');
  return await writeComment(receiptPath(request.receipt), io);
}
const TP = 'node sai/tools/to-pr.js';
const PR_OPERATIONS = ['collect', 'resolve', 'destination', 'query', 'push-query', 'push', 'publish', 'recover', 'resume', 'plan-query', 'plan-commit'];
const DESTINATION_EXAMPLE = { provider: 'github', repository: 'https://github.com/example-owner/example-repo', base: 'main', remote: 'origin' };
const QUERY_EXAMPLE = { ...DESTINATION_EXAMPLE, title: 'feat: add export', description: 'Describe the outcome.', publish_pr_as_draft: false };
const REQUEST_EXAMPLES = {
  collect: { base: 'main', remote: 'origin', change: 'add-export' },
  resolve: { explicit: { provider: 'github', repository: DESTINATION_EXAMPLE.repository } },
  destination: DESTINATION_EXAMPLE,
  query: QUERY_EXAMPLE,
  'push-query': DESTINATION_EXAMPLE,
  push: {
    ...DESTINATION_EXAMPLE, approved: true, confirmation: 'confirmation-from-push-query',
  },
  publish: {
    ...QUERY_EXAMPLE, harness: 'claude', approved: true, confirmation: 'confirmation-from-query',
  },
  recover: { receipt: '/path/to/receipt.json' },
  resume: {
    receipt: '/path/to/receipt.json', approved: true, confirmation: 'continuation-from-recover',
  },
  'plan-query': { change: 'add-export' },
  'plan-commit': {
    change: 'add-export', harness: 'claude', approved: true, confirmation: 'confirmation-from-plan-query',
  },
};

// The publication target of a working tree, read-only: the branch a push would publish and the remote it would go to.
// A pending branch (not created yet) has no configured remote, so only the single listed remote can be its remote.
function gitRead(cwd, args) {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', windowsHide: true, shell: false });
  if (result.error) throw new Error(`git ${args[0]}: ${result.error.message}`);
  return { status: result.status, stdout: (result.stdout || '').trim(), stderr: (result.stderr || '').trim() };
}
// A relative --cwd resolves against the directory the command runs from; an empty one is rejected.
function resolvedCwd(cwd) {
  if (typeof cwd !== 'string' || cwd.trim() === '') throw new Error('--cwd must be an absolute path or a relative directory path');
  return path.resolve(cwd);
}
function target({ cwd, pendingBranch }) {
  cwd = resolvedCwd(cwd);
  if (pendingBranch !== undefined && (typeof pendingBranch !== 'string' || !pendingBranch.trim())) throw new Error('--pending-branch needs a branch name');
  const listed = gitRead(cwd, ['remote']);
  if (listed.status !== 0) throw new Error(`git remote: ${listed.stderr || `exit ${listed.status}`}`);
  const remotes = listed.stdout.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const onlyRemote = reason => {
    if (remotes.length === 1) return { remote: remotes[0], remote_error: null };
    if (!remotes.length) return { remote: null, remote_error: 'the repository has no remote' };
    return { remote: null, remote_error: `${reason} and the repository has ${remotes.length} remotes (${remotes.join(', ')})` };
  };
  const shape = (branch, { remote, remote_error }) => ({ branch, remote, detached: false, remote_error });
  if (pendingBranch !== undefined) return shape(pendingBranch, onlyRemote('the pending branch has no configured remote'));
  const head = gitRead(cwd, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (head.status === 1) return { branch: null, remote: null, detached: true, remote_error: 'HEAD is detached: there is no branch to publish' };
  if (head.status !== 0 || !head.stdout) throw new Error(`git symbolic-ref: ${head.stderr || `exit ${head.status}`}`);
  const branch = head.stdout;
  const configured = gitRead(cwd, ['config', '--get', `branch.${branch}.remote`]).stdout;
  if (configured && remotes.includes(configured)) return shape(branch, { remote: configured, remote_error: null });
  const reason = configured ? `branch.${branch}.remote names ${configured}, which is not a listed remote,` : `branch ${branch} has no configured remote`;
  return shape(branch, onlyRemote(reason));
}
// The provider registry of the installation this tool belongs to: an installed harness root holds `sai/tools/` beside
// `skills/to-pr/`, a source checkout holds it beside `skills/universal/to-pr/`. Tool and registry come from one installation.
function bundledRegistryPath(toolDirectory = __dirname, exists = fs.existsSync) {
  const candidates = [
    path.join(toolDirectory, '..', '..', 'skills', 'to-pr', 'providers', 'registry.json'),
    path.join(toolDirectory, '..', '..', 'skills', 'universal', 'to-pr', 'providers', 'registry.json'),
  ];
  const found = candidates.find(candidate => exists(candidate));
  if (!found) throw new Error('The to-pr provider registry was not found beside the installed tool; reinstall shared-ai or pass <registry.json>');
  return found;
}
function resolutionReason(result) {
  if (result.status === 'unsupported') return `the provider ${result.provider} is unsupported (${result.reason})`;
  if (result.status === 'needs_input') {
    if (result.message) return result.message;
    if (result.reason === 'provider-ambiguous') {
      return result.unknownHosts?.length
        ? `the provider is ambiguous for unknown hosts ${result.unknownHosts.join(', ')}`
        : 'the provider is ambiguous for the configured remotes';
    }
    if (result.reason === 'repository-ambiguous') return 'the repository is ambiguous; set pr.repository or choose one remote';
    if (result.reason === 'unrecognized-destination') return 'the configured repository is not recognized';
    if (result.reason === 'provider-destination-conflict') return 'the configured provider and repository disagree';
    if (result.reason === 'destination-ambiguous') return 'the destination is ambiguous; configure the organization, project and repository';
    return `destination resolution requires input (${result.reason})`;
  }
  return `destination resolution failed (${result.status})`;
}
// Read-only publication target authorization, separate from sai-state: one CLI call composes branch/remote detection,
// collection, provider resolution, destination selection and the single-push-URL requirement.
async function authorizationTarget(request = {}, io = {}) {
  const cwd = resolvedCwd(request.cwd ?? io.cwd);
  const unavailable = (branch, remote, reason, repository = null, base = null) =>
    ({ branch, remote, reason, repository, base, authorized_target: null });
  let startup;
  try { startup = target({ cwd }); } catch (error) { return unavailable(null, null, error.message); }
  if (!startup.branch || !startup.remote) return unavailable(startup.branch, startup.remote, startup.remote_error);
  try {
    const registry = io.registry ?? JSON.parse(fs.readFileSync(bundledRegistryPath(), 'utf8'));
    const readOnly = { ...io, registry, cwd, readOnly: true };
    const state = await collect({}, readOnly);
    const resolved = await resolve({ explicit: {}, remotes: state.remotes.map(row => row.url) }, registry, readOnly);
    if (resolved.status !== 'resolved') return unavailable(startup.branch, startup.remote, resolutionReason(resolved));
    const selected = await destination(
      { provider: resolved.provider, repository: resolved.repository, remote: startup.remote },
      readOnly, { requireSinglePushUrl: true },
    );
    if (selected.source !== startup.branch) {
      return unavailable(startup.branch, startup.remote, `The active branch changed from ${startup.branch} to ${selected.source}`,
        selected.target.url, selected.base);
    }
    if (selected.target.id == null || !selected.target.url || !selected.target.host) {
      return unavailable(startup.branch, startup.remote, 'Provider did not verify a repository identity', selected.target.url, selected.base);
    }
    return {
      branch: startup.branch,
      remote: startup.remote,
      reason: null,
      repository: selected.target.url,
      base: selected.base,
      authorized_target: {
        provider: resolved.provider,
        host: selected.target.host,
        repository_id: selected.target.id,
        source: selected.source,
        base: selected.base,
        remote: selected.remote,
        push_url: selected.pushUrl,
      },
    };
  } catch (error) {
    return unavailable(startup.branch, startup.remote, error.message, error.repository, error.base);
  }
}

const TARGET_USAGE = {
  usage: [`${TP} target --cwd <root> [--pending-branch <name>]`],
  notes: [
    'Read-only. Prints one JSON object: {"branch": "<name>|null", "remote": "<name>|null", "detached": true|false, "remote_error": "<why remote is null>|null"}.',
    'Without --pending-branch: branch is the current branch (detached HEAD: branch null, detached true, remote null); remote is branch.<branch>.remote when it names a listed remote, else the only remote `git remote` lists, else null with remote_error.',
    'With --pending-branch: branch is that name, detached is false, and remote is the only remote `git remote` lists, else null with remote_error.',
    '--cwd accepts an absolute path or a relative one, resolved against the directory the command runs from; an empty value is rejected.',
  ],
  examples: [`${TP} target --cwd /path/to/repo`, `${TP} target --cwd /path/to/repo --pending-branch feat/add-export`],
  flags: { '--cwd': { once: true }, '--pending-branch': { once: true } },
  required: ['--cwd'],
  positionals: { min: 0, max: 0 },
};
const AUTHORIZATION_TARGET_USAGE = {
  usage: [`${TP} authorization-target --cwd <root>`],
  notes: [
    'Read-only. Prints one JSON object: {"branch": "<name>|null", "remote": "<name>|null", "reason": "<why unavailable>|null", "repository": "<resolved repository URL>|null", "base": "<resolved base branch>|null", "authorized_target": {"provider": "...", "host": "...", "repository_id": ..., "source": "...", "base": "...", "remote": "...", "push_url": "..."}|null}.',
    'Composes the publication target of a working tree in one call: branch and remote detection, collection, provider and destination resolution, and the single matching push URL requirement. branch and remote are the display values; repository and base are present when resolved; authorized_target is the exact authorization object or null.',
    'A detached or unreadable HEAD returns branch and remote null with reason. A missing or ambiguous remote, unresolved destination, changed source or unusable push URL returns authorized_target null with the cause in reason. Never changes state.',
    '--cwd accepts an absolute path or a relative one, resolved against the directory the command runs from; an empty value is rejected.',
  ],
  examples: [`${TP} authorization-target --cwd /path/to/repo`],
  flags: { '--cwd': { once: true } },
  required: ['--cwd'],
  positionals: { min: 0, max: 0 },
};

// The provider registry of the installation this tool belongs to (`bundledRegistryPath`), unless the call names one.
const REGISTRY_NOTE = 'Without `<registry.json>`, the provider registry of this tool\'s own installation is read (`skills/to-pr/providers/registry.json` beside the installed `sai/tools/`, or `skills/universal/to-pr/providers/registry.json` in a source checkout).';
const YAML_NOTE = 'Write this request as YAML in a `.yaml` file: a quoted `title` and `description: |` as a block scalar holding the Markdown, every line indented by the same step under it (a less-indented line is rejected with its line number). JSON is still accepted.';
const CLOSING_NOTE = 'closing_change (a change name whose backlog_origin supplies the closing reference) and closing_line (a complete `Closes owner/repo#N` line that wins over it) enter the proposal; only a canonical GitHub or GitLab origin on the destination host produces a closing line.';
const UNATTENDED_FIELD_NOTE = 'Only the --unattended flag enables the unattended mode: a request field named `unattended` never does.';
const REFUSAL_NOTE = operation => `${operation === 'plan-commit' ? 'With --unattended' : 'With --unattended, or when the proposal reports auto_approve: true'}, a refused call returns status blocked with a \`refusal\`: force-push (a force push was requested), detached-head (HEAD is not a branch), default-branch (the source is the provider's default branch), provider-unsupported (the provider cannot report merged or closed requests), request-merged or request-closed (the branch's last request was merged or closed and none is open; \`request\` names it)${operation === 'publish' ? ', not-published (the remote branch is not at the commit to publish)' : ''}. With authorized_target, a destination that differs from it returns the refusal target-changed. A refusal is never retried.`;
const COLLECT_NOTE = 'The response omits the committed diff by default and states its size in characters as diff_omitted. `"diff": true` adds the whole diff as diff; `"diff": ["<path>", ...]` adds the diff of those paths, each taken literally from the repository root as diffStats names it; list both paths of a rename. A path that matches no committed change adds nothing. Without base, the response is the branch-only state and diff is ignored. With base, the base is fetched from `remote` (the destination remote) before the ranges are computed. Without `remote`, the only remote is used; with none or several, the local base is used and a warning says so. `base_ref` is the full name of the ref the ranges use.';
const RESOLVE_NOTES = [
  'Resolution follows explicit input, then the pr.* keys of .sai/settings.jsonc, then the deprecated .to-pr.json, then the Git remotes; backlog.* never chooses the destination. A configured pr.provider resolves a self-hosted host without asking for the provider.',
  'The result also carries `pending`: the porcelain status of the staged, unstaged and untracked files, which stay out of the request.',
];
const YAML_EXAMPLES = {
  query: 'provider: github\nrepository: https://github.com/example-owner/example-repo\nremote: origin\nbase: main\ntitle: "feat: add export"\ndescription: |\n  ## Summary\n  - Describe the outcome.\npublish_pr_as_draft: false\n',
  publish: 'provider: github\nrepository: https://github.com/example-owner/example-repo\nremote: origin\nbase: main\ntitle: "feat: add export"\ndescription: |\n  ## Summary\n  - Describe the outcome.\npublish_pr_as_draft: false\nharness: claude\napproved: true\nconfirmation: confirmation-from-query\n',
};

const USAGE = {
  subcommands: { ...Object.fromEntries(PR_OPERATIONS.map(operation => {
    const unattended = UNATTENDED_OPERATIONS.includes(operation);
    const yaml = YAML_EXAMPLES[operation];
    const example = `${TP} ${operation} --input-file request.${yaml ? 'yaml' : 'json'}`;
    const request = REQUEST_EXAMPLES[operation];
    const { approved, confirmation, ...withoutApproval } = request;
    const content = [{ invocation: example, text: yaml ?? JSON.stringify(request, null, 2) }];
    if (unattended) content.push({
      invocation: `${TP} ${operation} --input-file request.json --unattended`,
      text: JSON.stringify({ ...DESTINATION_EXAMPLE, ...withoutApproval }, null, 2),
    });
    return [operation, {
      usage: [`${TP} ${operation} [<registry.json>] --input-file <path>${unattended ? ' [--unattended]' : ''}`],
      notes: [
        `The JSON or YAML request of the \`${operation}\` operation is the input file (stdin is also accepted); the JSON result is printed on stdout.`,
        REGISTRY_NOTE,
        ...(operation === 'collect' ? [COLLECT_NOTE] : []),
        ...(operation === 'resolve' ? RESOLVE_NOTES : []),
        ...(yaml ? [YAML_NOTE, CLOSING_NOTE] : []),
        ...(unattended ? ['--unattended is for a SAI coordinator that holds a recorded publication answer of `yes`: it replaces the approval and confirmation tokens and keeps every other check.', UNATTENDED_FIELD_NOTE, REFUSAL_NOTE(operation)] : []),
        ...(['destination', 'plan-commit', 'query', 'push-query', 'push', 'publish'].includes(operation) ? [
          'Plan and Build may restrict this operation with authorized_target: {provider, host, repository_id, source, base, remote, push_url}.',
          'Copy these values from the authorized destination (host and repository_id come from target.host and target.id; push_url comes from pushUrl). The remote must still have only that push URL.',
        ] : []),
        ...(operation === 'publish' ? ['harness ("claude" or "opencode") names the active harness: publish creates a new private temporary directory and receipt for each call and returns its path as `receipt`; a `receipt` field is rejected. Keep the returned receipt for recover and resume.'] : []),
        ...(confirmation ? ['The approval example shows the fields, not an approval to act. Use the exact confirmation from the preceding query or recovery.'] : []),
        ...(request.receipt ? ['Use the receipt path that publish returned for this publication.'] : []),
      ],
      examples: content.map(item => item.invocation),
      content,
      flags: { '--input-file': { once: true }, ...(unattended ? { '--unattended': false } : {}) },
      positionals: { min: 0, max: 1, names: ['registry.json'] },
      messages: { unknown: { '--unattended': `--unattended applies only to ${UNATTENDED_OPERATIONS.join(', ')}` } },
    }];
  })),
  target: TARGET_USAGE, 'authorization-target': AUTHORIZATION_TARGET_USAGE },
};

function parseRequest(text, unattended) {
  const request = normalizeRequestText(readRequest(text));
  // Only the flag enables unattended mode, never a field of the request.
  if (unattended) request.unattended = true; else delete request.unattended;
  return request;
}

async function main(rawArgv) {
  const guarded = usageKit.handle(USAGE, rawArgv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
      : { status: 'blocked', message: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }),
  });
  if (guarded !== null) return guarded;
  let request;
  try {
    const parsed = usageKit.parse(USAGE, rawArgv);
    if (parsed.subcommand === 'target') {
      process.stdout.write(JSON.stringify(target({ cwd: parsed.options.cwd, pendingBranch: parsed.options['pending-branch'] })) + '\n');
      return 0;
    }
    if (parsed.subcommand === 'authorization-target') {
      const cwd = parsed.options.cwd;
      const io = { cwd, run: async (command, args, input, options) => await backlog.run(command, args, cwd, input, options) };
      process.stdout.write(JSON.stringify(await authorizationTarget({ cwd }, io)) + '\n');
      return 0;
    }
    const unattended = rawArgv.includes('--unattended');
    const { argv, inputFile } = extractInputFile(rawArgv.filter(argument => argument !== '--unattended'));
    const [operation, registryPath = bundledRegistryPath()] = argv;
    if (unattended && !UNATTENDED_OPERATIONS.includes(operation)) throw new Error(`--unattended applies only to ${UNATTENDED_OPERATIONS.join(', ')}`);
    const planCommit = async (planRequest, planIo) => {
      if (planRequest.unattended === true) await unattendedGuard(planRequest, planIo);
      return await planPublication.commit(planRequest, planIo);
    };
    const operations = { collect, destination, query, 'push-query': pushQuery, push, publish, recover, resume, 'plan-query': planPublication.query, 'plan-commit': planCommit };
    if (argv.length < 1 || argv.length > 2 || (!operations[operation] && operation !== 'resolve')) throw new Error('Usage: node to-pr.js collect|resolve|destination|query|push-query|push|publish|recover|resume|plan-query|plan-commit [--unattended: plan-commit, push and publish only] [<registry.json>]; JSON or YAML in --input-file <path> (stdin also accepted)');
    request = parseRequest(readInput(inputFile), unattended);
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    // The registry positional is optional, so a stray argument must not pass for a registry.
    if (!Array.isArray(registry?.providers)) throw new Error(`${registryPath} is not a provider registry; omit <registry.json> to use this tool's own`);
    const io = { registry, cwd: process.cwd(), run: async (command, args, input, options) => await backlog.run(command, args, process.cwd(), input, options) };
    let result;
    if (operation === 'resolve') {
      const state = await collect({}, io);
      result = { ...(await resolve({ explicit: request.explicit || {}, remotes: state.remotes.map(row => row.url) }, registry, io)), pending: state.pending };
    } else result = await operations[operation](request, io);
    process.stdout.write(JSON.stringify(result) + '\n');
    return ['ready', 'resolved', 'complete', 'no_changes'].includes(result.status) || ['collect', 'destination'].includes(operation) ? 0 : 1;
  } catch (error) { process.stdout.write(JSON.stringify({ status: 'blocked', message: error.message, ...(error.code === 'description-too-long' ? { code: error.code, provider: error.provider, length: error.length, limit: error.limit, excess: error.excess } : {}), ...(error.refusal ? { refusal: error.refusal, ...(error.request ? { request: error.request } : {}) } : {}), ...(typeof request?.receipt === 'string' ? { receipt: request.receipt } : {}) }) + '\n'); return 2; }
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { bundledRegistryPath, target, authorizationTarget, resolve, collect, closingReferences, destination, query, pushQuery, push, publish, recover, resume, parseRequest, validateDescription, validateQueryRequest, main, USAGE };
