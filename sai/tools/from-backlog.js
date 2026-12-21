'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess, stepLabel } = require('./backlog-process');
const projectSettings = require('./project-settings');
const { extractInputFile, readInput } = require('./input-reader');
const usageKit = require('./usage');

function fault(reason, message) {
  return Object.assign(new Error(message), { reason });
}

function loadAdapter(entry) {
  if (!/^from-backlog-[a-z0-9-]+\.js$/.test(entry.adapter) || !/^providers\/[a-z0-9-]+\.md$/.test(entry.instructions)) throw fault('invalid-registry', 'Invalid provider reference');
  return require(path.join(__dirname, entry.adapter));
}

const BARE_REFERENCE = /^#?([1-9][0-9]*)$/;

// A bare number names no host, so the configured provider supplies the missing context:
// the provider's own context (Azure DevOps) or the repository of the Git remotes.
async function remoteRepositories(entry, registry, io) {
  let output = '';
  try { output = await io.run('git', ['remote', '-v']); } catch { return []; }
  const others = registry.providers.filter(item => item.id !== entry.id).flatMap(item => item.hosts || []);
  const found = new Map();
  for (const line of output.split(/\r?\n/)) {
    const value = line.trim().split(/\s+/)[1];
    const scp = value && !value.includes('://') ? /^(?:[^@/:]+@)?([^/:]+):(.+)$/.exec(value) : null;
    let host, protocol = 'https:', pathname;
    try {
      if (scp) [host, pathname] = [scp[1], scp[2]];
      else if (value) { const url = new URL(value); [host, pathname] = [/^https?:$/.test(url.protocol) ? url.host : url.hostname, url.pathname]; if (/^https?:$/.test(url.protocol)) protocol = url.protocol; }
    } catch { continue; }
    const repository = pathname?.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '');
    const name = host?.toLowerCase().split(':')[0];
    if (!repository || !repository.includes('/') || (entry.hosts ? !entry.hosts.includes(name) : others.includes(name))) continue;
    found.set(`${host.toLowerCase()}/${repository}`, { host, protocol, repository });
  }
  return [...found.values()];
}

async function configuredReference(number, entry, registry, adapter, io) {
  if (entry.classification === 'provider') {
    const { organization, project } = io.configuredDestination || {};
    return organization && project ? `${organization.replace(/\/+$/, '')}/${encodeURIComponent(project)}/_workitems/edit/${number}` : String(number);
  }
  const repositories = await remoteRepositories(entry, registry, io);
  if (repositories.length !== 1) return null;
  const { host, protocol, repository } = repositories[0];
  if (entry.resolution === 'provider') return `${protocol}//${host}/${repository}/-/issues/${number}`;
  return `/${repository}/issues/${number}`;
}

// E6: the configured backlog provider decides a bare `N` or `#N`.
async function resolveBare(number, registry, readable, getAdapter, io) {
  const entry = readable.find(item => item.id === io.configuredProvider);
  if (!entry) throw fault('provider-destination-conflict', `The configured backlog provider ${io.configuredProvider} does not accept this issue reference`);
  const adapter = getAdapter(entry);
  if (entry.classification === 'provider' && adapter.classify(String(number)) !== 'match') throw fault('provider-destination-conflict', `The configured backlog provider ${io.configuredProvider} does not accept this issue reference`);
  const value = await configuredReference(number, entry, registry, adapter, io);
  if (value === null) return { status: 'needs_input', reason: 'context-ambiguous', provider: entry.id, message: 'Supply a complete issue URL; the Git remotes name no single repository for this provider' };
  const resolved = entry.resolution === 'provider' ? await adapter.resolve(value, io) : { status: 'resolved', ...adapter.normalize(value) };
  return { ...resolved, provider: entry.id, instructions: entry.instructions, adapter: entry.adapter, settingApplied: true };
}

async function resolve(reference, registry, io = {}) {
  if (typeof reference !== 'string' || !reference.trim()) throw fault('invalid-reference', 'Supply a complete issue URL or /owner/repo/issues/123');
  const value = reference.trim();
  const bare = BARE_REFERENCE.exec(value);
  let host, url, parseError;
  if (value.startsWith('/') && !value.startsWith('//')) host = null;
  else {
    try { url = new URL(value); host = url.hostname.toLowerCase(); }
    catch { parseError = fault('invalid-reference', 'A complete issue reference is required; search and guessing are not supported'); }
  }
  const readable = registry.providers.filter(entry => entry.capabilities.includes('read'));
  const adapters = new Map();
  const getAdapter = entry => {
    if (!adapters.has(entry)) adapters.set(entry, (io.loadAdapter || loadAdapter)(entry));
    return adapters.get(entry);
  };
  if (bare && io.configuredProvider) return await resolveBare(Number(bare[1]), registry, readable, getAdapter, io);
  const candidates = readable.map(entry => {
    // Classification is pure; only the selected adapter may resolve context.
    if (entry.classification === 'provider') {
      const classification = getAdapter(entry).classify(value);
      if (![null, 'match', 'fallback'].includes(classification)) throw fault('invalid-registry', 'Invalid provider classification');
      return { entry, classification };
    }
    const match = !parseError && (host ? entry.hosts?.includes(host) : entry.domainless);
    return { entry, classification: match ? 'match' : host && entry.resolution === 'provider' ? 'fallback' : null };
  });
  const matched = candidates.filter(candidate => candidate.classification === 'match');
  let entries = (matched.length ? matched : candidates.filter(candidate => candidate.classification === 'fallback')).map(candidate => candidate.entry);
  if (parseError && !entries.length) throw parseError;
  // The configured provider only breaks ties among fallback candidates; a full URL's positive match wins.
  let settingApplied = false;
  if (!matched.length && entries.length && io.configuredProvider) {
    const configured = entries.filter(entry => entry.id === io.configuredProvider);
    if (!configured.length) throw fault('provider-destination-conflict', `The configured backlog provider ${io.configuredProvider} does not accept this issue reference`);
    settingApplied = entries.length > 1;
    entries = configured;
  }
  if (!entries.some(entry => entry.resolution === 'provider') && url && (url.protocol !== 'https:' || url.username || url.password || url.port)) throw fault('invalid-reference', 'Use an HTTPS issue URL without credentials or a custom port');
  if (entries.length !== 1) throw fault('unsupported-provider', readable.some(entry => entry.resolution === 'provider')
    ? 'The issue reference does not select exactly one registered provider; supply a supported, unambiguous reference'
    : 'Only github.com issues and /owner/repo/issues/123 are supported');
  const entry = entries[0];
  const adapter = getAdapter(entry);
  const resolved = entry.resolution === 'provider' ? await adapter.resolve(value, io) : { status: 'resolved', ...adapter.normalize(value) };
  const settingOverridden = Boolean(matched.length && io.configuredProvider && entry.id !== io.configuredProvider);
  return { ...resolved, provider: entry.id, instructions: entry.instructions, adapter: entry.adapter, ...(settingApplied ? { settingApplied } : {}), ...(settingOverridden ? { settingOverridden } : {}) };
}

// Pure and offline: does one complete HTTPS URL have the issue route shape of the provider that `resolve` would
// select for it? Selection mirrors `resolve` (a positive match wins, else the provider-owned fallbacks) and each
// adapter's own `issueRoute` decides the shape; no adapter resolves or reads and no process starts.
function detect(reference, registry, io = {}) {
  if (typeof reference !== 'string' || !reference.trim()) throw fault('invalid-reference', 'Supply a complete issue URL');
  const value = reference.trim();
  const none = { verdict: 'none', provider: null };
  let url;
  try { url = new URL(value); } catch { return none; }
  if (url.protocol !== 'https:' || /\s/.test(value)) return none;
  const host = url.hostname.toLowerCase();
  const candidates = registry.providers.filter(entry => entry.capabilities.includes('read')).map(entry => {
    const adapter = (io.loadAdapter || loadAdapter)(entry);
    if (entry.classification === 'provider') return { entry, adapter, classification: adapter.classify(value) };
    return { entry, adapter, classification: entry.hosts?.includes(host) ? 'match' : entry.resolution === 'provider' ? 'fallback' : null };
  });
  const matched = candidates.filter(candidate => candidate.classification === 'match');
  const tier = matched.length ? matched : candidates.filter(candidate => candidate.classification === 'fallback');
  const issues = tier.filter(candidate => candidate.adapter.issueRoute?.(value));
  return issues.length === 1 ? { verdict: 'issue', provider: issues[0].entry.id } : none;
}

// The Azure CLI runtime and the installed extension do not change during one invocation: resolve each once.
// Only a successful lookup is kept, so a failure is looked up again.
let runtimeMemory = null;
let extensionMemory = null;
function resetAzureMemory() { runtimeMemory = null; extensionMemory = null; }

async function azureRuntime() {
  if (!runtimeMemory) runtimeMemory = await locateAzureRuntime();
  return runtimeMemory;
}

async function locateAzureRuntime() {
  // Invoke the MSI launcher's Python directly, without cmd.exe interpreting
  // project names or continuation tokens as shell syntax.
  if (process.platform === 'win32') {
    const located = await runProcess('where.exe', ['az'], { step: 'locate Azure CLI', encoding: 'utf8', shell: false });
    const launcher = located.stdout?.trim().split(/\r?\n/).find(file => /\.(?:exe|cmd)$/i.test(file));
    if (!launcher) throw fault('tool-unavailable', 'Azure CLI executable not found');
    if (/\.cmd$/i.test(launcher)) {
      const python = path.resolve(path.dirname(launcher), '..', 'python.exe');
      if (!fs.existsSync(python) || !/-IBm azure\.cli/.test(fs.readFileSync(launcher, 'utf8'))) throw fault('tool-unavailable', 'Unsupported Azure CLI launcher; a direct executable or standard Windows MSI installation is required');
      return { command: python, prefix: ['-X', 'utf8', '-IBm', 'azure.cli'], python };
    }
    return { command: launcher, prefix: [] };
  }
  return { command: 'az', prefix: [] };
}

// Azure CLI telemetry is disabled only for the processes this tool starts; the user's Azure CLI configuration stays unchanged.
const azureEnvironment = () => ({ ...process.env, AZURE_EXTENSION_USE_DYNAMIC_INSTALL: 'no', AZURE_CORE_COLLECT_TELEMETRY: 'no' });

async function run(command, args, input) {
  const azure = command === 'az';
  const step = stepLabel(command, args);
  if (azure) {
    const runtime = await azureRuntime();
    command = runtime.command;
    args = [...runtime.prefix, ...args];
  }
  const result = await runProcess(command, args, { step, input, encoding: 'utf8', shell: false, maxBuffer: 64 * 1024 * 1024, ...(azure ? { env: azureEnvironment() } : {}) });
  if (result.error || result.status !== 0) throw fault('retrieval-failed', `${command}: ${result.error?.message || result.stderr || `exit ${result.status}`}. Content was not loaded completely.`);
  return result.stdout;
}

// Execute the installed CLI extension's own authenticated SDK. invoke chooses
// by resource name and cannot distinguish the two WorkItems location IDs or
// reach the repository-scoped pull-request location. `client` is location|wit|git|work.
const SDK_SCRIPT = `import sys, json
from urllib.parse import quote
request = json.loads(sys.stdin.buffer.read().decode('utf-8'))
sys.path.insert(0, request.pop('extension'))
from azext_devops.dev.common.services import get_work_item_tracking_client, get_location_client, get_git_client
if request['client'] == 'work':
    from azext_devops.dev.common.services import get_work_client
    client = get_work_client(request['organization'])
else:
    client = {'location': get_location_client, 'wit': get_work_item_tracking_client, 'git': get_git_client}[request['client']](request['organization'])
routes = {k: quote(str(v), safe='') for k, v in request['route'].items()}
# The SDK's service errors do not carry the HTTP status; record it where the SDK raises them.
seen = []
handle = getattr(client, '_handle_error', None)
if handle:
    def record(request_message, response):
        seen.append(response.status_code)
        return handle(request_message, response)
    client._handle_error = record
try:
    response = client._send(http_method=request['method'], location_id=request['location'], version=request['version'], route_values=routes, query_parameters=request['query'], content=request.get('body'), media_type=request['mediaType'])
    print(json.dumps(response.json()))
except Exception as error:
    status = seen[0] if seen else getattr(error, 'status_code', None)
    print(json.dumps({'sdk_error': str(error), 'status_code': status}))
`;
async function runAzureSdk(input) {
  // Built-in extension show never installs. The installed extension is required
  // even under inherited yes_without_prompt configuration.
  let extension = extensionMemory;
  if (!extension) {
    try {
      extension = JSON.parse(await run('az', ['extension', 'show', '--name', 'azure-devops', '--output', 'json', '--only-show-errors']));
      if (extension.name !== 'azure-devops' || typeof extension.path !== 'string' || !fs.statSync(extension.path).isDirectory()) throw new Error('Installed extension path is unavailable');
      extensionMemory = extension;
    } catch (error) {
      if (['tool-unavailable', 'process-timeout'].includes(error.reason) || /ENOENT/.test(error.message)) throw error;
      throw fault('extension-unavailable', `Installed azure-devops extension required; no installation is attempted. ${error.message}`);
    }
  }
  let python = (await azureRuntime()).python;
  if (!python && process.platform !== 'win32') {
    // Official pip/Homebrew launchers name the CLI's interpreter in a shebang.
    // Other packaging must stop, not guess an unrelated system interpreter.
    const launcher = process.env.PATH.split(path.delimiter).map(dir => path.join(dir, 'az')).find(file => fs.existsSync(file));
    const shebang = launcher && /^#!([^\r\n]+)[\r\n]/.exec(fs.readFileSync(fs.realpathSync(launcher), 'utf8'))?.[1];
    if (shebang && /^\/[^\s]*python[0-9.]*$/.test(shebang) && fs.existsSync(shebang)) python = shebang;
  }
  if (!python) throw fault('tool-unavailable', 'This publication path requires the existing Azure CLI Python launcher (standard Windows MSI or absolute Python shebang); no interpreter is installed or guessed');
  const request = { ...JSON.parse(input), extension: extension.path };
  const result = await runProcess(python, ['-IBc', SDK_SCRIPT], { step: `Azure SDK ${request.client} ${request.method}`, input: JSON.stringify(request), encoding: 'utf8', shell: false, maxBuffer: 64 * 1024 * 1024,
    env: azureEnvironment() });
  if (result.error || result.status !== 0) throw fault('retrieval-failed', result.error?.message || result.stderr || `Azure SDK exit ${result.status}`);
  return result.stdout;
}

const FB = 'node sai/tools/from-backlog.js';

const REFERENCES = 'Accepted references: GitHub https://github.com/owner/repo/issues/123 or /owner/repo/issues/123 (query and fragment ignored; other hosts, GitHub Enterprise, and pull requests rejected); GitLab a complete HTTPS issue URL /<group>/<project>/-/issues/N or /-/work_items/N on the project\'s host, checked through glab; Azure DevOps Services https://dev.azure.com/<organization>/<project>/_workitems/edit/ID or https://<organization>.visualstudio.com/<project>/_workitems/edit/ID (legacy DefaultCollection prefix included), or an isolated positive ID when one organization is known from the Azure CLI defaults or the Azure DevOps Git remotes (Azure DevOps Server unsupported).';
const SETTING = 'backlog.provider in .sai/settings.jsonc decides a bare N or #N (GitHub and GitLab against the single repository of the Git remotes, Azure DevOps against backlog.organization and backlog.project or the existing context) and breaks ties among providers that accept a URL as a fallback; a full URL that matches a provider positively keeps that provider.';
const SETTINGS_OUTPUT = 'warnings and notices arrays report the settings that applied; print them verbatim.';
const REJECTED = 'A rejected reference, a usage error, or a failure before any provider runs prints {status:"error", reason, message} and exits 2.';
const NEEDS_INPUT = 'needs_input (exit 1): reason and a message naming the missing reference components; supply them and run again.';
const VERB_NOTES = {
  resolve: ['Resolves the provider and the issue the reference names.', 'resolved (exit 0): provider, instructions (the provider file, relative to the skill directory), adapter, and the canonical reference fields read uses.', NEEDS_INPUT, REJECTED, SETTINGS_OUTPUT, REFERENCES, SETTING],
  read: ['Resolves the reference, then reads the issue (or the set of issues) it names; resolution outcomes are those of resolve.', 'The result carries provider and instructions (the provider file, relative to the skill directory) once the reference resolves.', 'complete (exit 0): item and comments; a set adds sources (each role: selected, parent-context, child), origin, and children.', 'incomplete (exit 1): the retrieved parts, reason, and message naming what is missing.', 'error from the provider (exit 1): reason and message, with no content.', NEEDS_INPUT, REJECTED, SETTINGS_OUTPUT, REFERENCES, SETTING],
  detect: ['Detects offline whether the reference is one complete issue URL of the provider that resolve would select.', 'Prints {verdict:"issue"|"none", provider} (exit 0); no CLI, settings, or network. An empty reference is rejected with exit 2.'],
};

const USAGE = {
  subcommands: Object.fromEntries(Object.entries(VERB_NOTES).map(([operation, [what, ...notes]]) => [operation, {
    usage: [`${FB} ${operation} <registry.json> --input-file <path>`],
    notes: [`${what} The request JSON {"reference": ...} is the input file (stdin is also accepted); the JSON result is printed on stdout.`, ...notes],
    examples: [`${FB} ${operation} providers/registry.json --input-file request.json`],
    content: [{
      invocation: `${FB} ${operation} providers/registry.json --input-file request.json`,
      text: JSON.stringify({ reference: 'https://github.com/owner/repo/issues/7' }, null, 2),
    }],
    flags: { '--input-file': { once: true } },
    positionals: { min: 1, max: 1, names: ['registry.json'] },
  }])),
};

// Resolves the provider of one reference and, when `read` holds and the reference resolved, reads its issue
// (or set of issues). Returns the JSON result of `main` with the settings warnings and notices attached.
// `withProvider` (the CLI read) keeps the resolved provider and its instructions on the read result.
async function readReference(reference, registry, io = {}, { read = true, withProvider = false } = {}) {
  const runner = io.run || run;
  const settings = projectSettings.readBacklog({ cwd: io.cwd || process.cwd(), providerIds: registry.providers.filter(entry => entry.capabilities.includes('read')).map(entry => entry.id) });
  const { settingApplied, settingOverridden, ...resolved } = await resolve(reference, registry, { run: runner, configuredProvider: settings.config.provider, configuredDestination: settings.config, loadAdapter: io.loadAdapter });
  const adapter = resolved.status === 'resolved' ? require(path.join(__dirname, resolved.adapter)) : null;
  const retrieved = !read || resolved.status !== 'resolved' ? resolved : await (adapter.readSet || adapter.read)(resolved, { run: runner });
  const result = withProvider && retrieved !== resolved ? { ...retrieved, provider: resolved.provider, instructions: resolved.instructions } : retrieved;
  const lines = [...(settings.notices || []), ...(settingApplied ? [projectSettings.notice('provider', settings.config.provider)] : []),
    ...(settingOverridden ? [`${projectSettings.notice('provider', settings.config.provider)} is overridden by the issue URL, which selects ${resolved.provider}`] : [])];
  return projectSettings.report(result, { warnings: settings.warnings, notices: lines });
}

// The production request parse shared by the CLI and the help-example test.
function parseRequest(text) {
  return JSON.parse(text);
}

async function main(rawArgv) {
  const guarded = usageKit.handle(USAGE, rawArgv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
      : { status: 'error', reason: 'usage', message: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }),
  });
  if (guarded !== null) return guarded;
  try {
    const { argv, inputFile } = extractInputFile(rawArgv);
    const [operation, registryPath] = argv;
    if (!['resolve', 'read', 'detect'].includes(operation) || !registryPath || argv.length !== 2) throw fault('usage', 'Usage: node from-backlog.js resolve|read|detect <registry.json>; JSON {reference} in the input file: --input-file <path> (stdin also accepted)');
    const request = parseRequest(readInput(inputFile));
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    if (operation === 'detect') {
      process.stdout.write(JSON.stringify(detect(request.reference, registry)) + '\n');
      return 0;
    }
    const result = await readReference(request.reference, registry, {}, { read: operation === 'read', withProvider: operation === 'read' });
    process.stdout.write(JSON.stringify(result) + '\n');
    return ['resolved', 'complete'].includes(result.status) ? 0 : 1;
  } catch (error) {
    process.stdout.write(JSON.stringify({ status: 'error', reason: error.reason || 'retrieval-failed', message: error.message }) + '\n');
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { resolve, detect, readReference, run, main, runAzureSdk, resetAzureMemory, SDK_SCRIPT, parseRequest, USAGE };
