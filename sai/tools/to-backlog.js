'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess, stepLabel } = require('./backlog-process');
const { extractInputFile, readInput } = require('./input-reader');
const { readRequest, normalizeRequestText } = require('./yaml-subset');
const projectSettings = require('./project-settings');
const usageKit = require('./usage');
const OPERATIONS = ['resolve', 'resolve-origin', 'query', 'publish', 'recover', 'read-update', 'query-update', 'update', 'recover-update', 'query-set', 'publish-set', 'recover-set', 'continue-set', 'query-set-update', 'update-set', 'recover-set-update', 'continue-set-update', 'lookup-slice', 'inspect-assignment', 'propose-assignment', 'assign', 'verify-assignment'];

const TB = 'node sai/tools/to-backlog.js';

const USAGE = {
  subcommands: Object.fromEntries(OPERATIONS.map(operation => [operation, {
    usage: [`${TB} ${operation} <registry.json> --input-file <path>`],
    notes: [`The JSON or YAML request of the \`${operation}\` operation is the input file (stdin is also accepted); the JSON result is printed on stdout.`],
    examples: [`${TB} ${operation} providers/registry.json --input-file request.yaml`],
    flags: { '--input-file': { once: true } },
    positionals: { min: 1, max: 1, names: ['registry.json'] },
  }])),
};

async function run(command, args, cwd, input) {
  if (command === 'azure-sdk') return await require('./from-backlog').runAzureSdk(input);
  if (command === 'az') return await require('./from-backlog').run(command, args, input);
  const result = await runProcess(command, args, { step: stepLabel(command, args), cwd, input, encoding: 'utf8', shell: false, maxBuffer: 32 * 1024 * 1024 });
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

async function dispatch(operation, request, registry, io) {
  const entry = registry.providers.find(item => item.id === request.provider);
  if (!entry?.capabilities.includes(operation)) return { status: 'unsupported', provider: request.provider };
  const adapter = loadAdapter(entry);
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
    if (!entry?.capabilities.includes('publish')) return { status: 'unsupported', provider: explicit.provider };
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
    if (!delegated.capabilities.includes('publish')) return { status: 'unsupported', provider };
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
  if (!entry || !entry.capabilities.includes('publish')) return { status: 'unsupported', provider };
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

async function main(rawArgv) {
  const guarded = usageKit.handle(USAGE, rawArgv, {
    json: info => (info.help ? { usage: info.usage, examples: info.examples }
      : { status: 'failure_before_publication', message: info.cause, usage: info.usage, examples: info.examples }),
  });
  if (guarded !== null) return guarded;
  // Settings warnings stay visible when resolution fails after the read.
  let warnings = [];
  try {
    const { argv, inputFile } = extractInputFile(rawArgv);
    const [operation, registryPath] = argv;
    if (!OPERATIONS.includes(operation) || !registryPath || argv.length !== 2) {
      throw new Error(`Usage: node to-backlog.js ${OPERATIONS.join('|')} <registry.json>; JSON or YAML request in --input-file <path> (stdin also accepted); JSON result on stdout`);
    }
    const request = normalizeRequestText(readRequest(readInput(inputFile)));
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const cwd = process.cwd();
    const io = { run: async (command, args, input) => await run(command, args, cwd, input), progress };
    let result;
    if (operation === 'resolve-origin') {
      const candidates = request.provider ? registry.providers.filter(entry => entry.id === request.provider)
        : typeof request.reference === 'string' && request.reference.startsWith('/') && !request.reference.startsWith('//')
          ? registry.providers.filter(entry => entry.originDomainless)
          : detect(request.reference, registry).map(row => registry.providers.find(entry => entry.id === row.provider));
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
    } else {
      result = await dispatch(operation, resolveDocuments(request), registry, withAutoApprove(io, cwd));
    }
    process.stdout.write(JSON.stringify(result) + '\n');
    return ['resolved', 'ready', 'complete', 'no_changes'].includes(result.status) ? 0 : 1;
  } catch (error) {
    process.stdout.write(JSON.stringify(projectSettings.report({ status: 'failure_before_publication', ...(error.reason ? { reason: error.reason } : {}), message: error.message }, { warnings })) + '\n');
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { run, address, detect, resolve, resolveDocuments, dispatch, withAutoApprove, main, USAGE };
