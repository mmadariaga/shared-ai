'use strict';

// Validates the Docker Sandboxes kits in sandboxes/ without sbx: layout, pins, per-kit agent
// selection, optional credentials, network allow lists, the check script outcomes (run against
// stub binaries and a stub curl), the OpenCode launcher (model, providers, OpenAI sign-in import),
// the Claude Code setup, and the docs.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.join(__dirname, '..');
const SANDBOXES = path.join(REPO_ROOT, 'sandboxes');
const KITS = ['claude', 'opencode', 'both'];
const SHARED_FILES = ['sai-sandbox-check'];
const OPENCODE_KITS = ['opencode', 'both'];
// The kit scripts run inside a Linux sandbox. Windows has no execute bit, its symlinks and PATH do not
// resolve the stubbed POSIX tools, and Git Bash rewrites the paths it passes to jq.
const isWindows = process.platform === 'win32';
const posixOnly = { skip: isWindows && 'the kit scripts run only on POSIX' };

const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const kitFile = (kit, name) => path.join(SANDBOXES, kit, name);
const descriptor = (kit) => read(SANDBOXES, kit, `${kit}.yaml`);
const dockerfile = (kit) => read(SANDBOXES, kit, `${kit}.dockerfile`);

// The `allow:` entries of the runtime network policy, as bare host:port strings.
function runtimeAllow(kit) {
  const text = descriptor(kit);
  const block = text.slice(text.indexOf('runtime:'));
  const hosts = [];
  for (const line of block.split('\n').slice(1)) {
    const match = /^\s+- ([^\s#]+)\s*$/.exec(line);
    if (match) hosts.push(match[1]);
    else if (/^\s{0,4}\S/.test(line) && !/^\s+allow:/.test(line)) break;
  }
  return hosts;
}

// The credential capabilities of a kit, as `{ service, text }` with the text of the entry.
function credentials(kit) {
  return descriptor(kit).split(/^ {2}- type: /m)
    .filter((entry) => entry.startsWith('com.docker.sandbox/credential@1'))
    .map((text) => ({ service: /service: (\S+)/.exec(text)[1], text }));
}

// The script of the install hook that prepares Claude Code.
function claudeSetup(kit) {
  const block = /- command: \|\n((?: {12}.*\n)+)/.exec(descriptor(kit))[1];
  return block.replace(/^ {12}/gm, '');
}

// The API-key providers of OpenCode that sbx has a service for.
const OPENCODE_SERVICES = ['anthropic', 'google', 'groq', 'mistral', 'nebius', 'openai', 'openrouter', 'xai'];

function pinnedArgs(kit) {
  const text = descriptor(kit);
  return [...text.matchAll(/default: "([0-9.]+)"\n\s+pattern:[^\n]*\n\s+buildArg: (\w+)/g)]
    .map((m) => ({ version: m[1], buildArg: m[2] }));
}

test('each kit has its descriptor, Dockerfile, instructions, and check script', () => {
  for (const kit of KITS) {
    for (const name of [`${kit}.yaml`, `${kit}.dockerfile`, 'context.md', ...SHARED_FILES]) {
      assert.ok(fs.existsSync(kitFile(kit, name)), `${kit}/${name} must exist`);
    }
  }
  for (const kit of OPENCODE_KITS) {
    assert.ok(fs.existsSync(kitFile(kit, 'sai-opencode')), `${kit}/sai-opencode must exist`);
  }
  assert.equal(fs.existsSync(kitFile('claude', 'sai-opencode')), false, 'the Claude Code kit has no OpenCode launcher');
});

test('the check script and the OpenCode launcher are identical across the kits that ship them', () => {
  const check = read(kitFile('claude', 'sai-sandbox-check'));
  for (const kit of KITS) assert.equal(read(kitFile(kit, 'sai-sandbox-check')), check, `${kit} check script drifted`);
  const launcher = read(kitFile('opencode', 'sai-opencode'));
  assert.equal(read(kitFile('both', 'sai-opencode')), launcher, 'both launcher drifted');
  assert.equal(claudeSetup('both'), claudeSetup('claude'), 'both Claude Code setup drifted');
});

test('scripts are executable and the descriptors use the v3 workload form', () => {
  for (const kit of KITS) {
    if (!isWindows) {
      const mode = fs.statSync(kitFile(kit, 'sai-sandbox-check')).mode;
      assert.ok(mode & 0o111, `${kit} check script must be executable`);
    }
    const text = descriptor(kit);
    assert.equal(text.split('\n')[0], '# syntax=docker/sandbox-kit:3', `${kit} syntax line`);
    assert.match(text, /^schemaVersion: "3"$/m);
    assert.match(text, /^kind: workload$/m);
    assert.match(text, /type: com\.docker\.sandbox\/sbx@1/, `${kit} declares the sbx launch contract`);
  }
});

test('pins of OpenSpec and CodeGraph are the same in every kit and build args match the Dockerfile', () => {
  const expected = { OPENSPEC_VERSION: '2.4.2', CODEGRAPH_VERSION: '1.6.7' };
  for (const kit of KITS) {
    const pins = pinnedArgs(kit);
    for (const { version, buildArg } of pins) {
      assert.equal(version, expected[buildArg] ?? version, `${kit} ${buildArg}`);
      assert.match(dockerfile(kit), new RegExp(`ARG ${buildArg}\\b`), `${kit} Dockerfile declares ${buildArg}`);
    }
    for (const name of ['OPENSPEC_VERSION', 'CODEGRAPH_VERSION']) {
      assert.ok(pins.some((p) => p.buildArg === name), `${kit} pins ${name}`);
    }
  }
});

test('OpenCode is pinned only in the opencode and both kits', () => {
  const opencodePin = '2.6.7';
  for (const kit of KITS) {
    const pinned = pinnedArgs(kit).some((p) => p.buildArg === 'OPENCODE_VERSION');
    assert.equal(pinned, OPENCODE_KITS.includes(kit), `${kit} OpenCode pin`);
    if (pinned) assert.ok(pinnedArgs(kit).some((p) => p.version === opencodePin));
    if (pinned) assert.match(dockerfile(kit), /@opencode\/cli@\$\{OPENCODE_VERSION\}/);
  }
});

test('base images: Claude Code kits start from the Claude template, OpenCode from its template', () => {
  assert.match(dockerfile('claude'), /^FROM docker\/sandbox-templates:claude-code$/m);
  assert.match(dockerfile('both'), /^FROM docker\/sandbox-templates:claude-code$/m);
  assert.match(dockerfile('opencode'), /^FROM docker\/sandbox-templates:opencode$/m);
  assert.match(dockerfile('opencode'), /npm uninstall -g opencode-ai/, 'opencode replaces the template OpenCode');
});

test('SAI_SANDBOX_AGENTS names the agents each kit includes', () => {
  const agentsOf = (kit) => /^ENV SAI_SANDBOX_AGENTS=("?)([^"\n]+)\1$/m.exec(dockerfile(kit))?.[2];
  assert.equal(agentsOf('claude'), 'claude');
  assert.equal(agentsOf('opencode'), 'opencode');
  assert.equal(agentsOf('both'), 'claude opencode');
});

test('each kit declares the providers of its agents, all optional (E1, E2, E3)', () => {
  const services = (kit) => credentials(kit).map((c) => c.service).sort();
  assert.deepEqual(services('claude'), ['anthropic']);
  assert.deepEqual(services('opencode'), OPENCODE_SERVICES);
  assert.deepEqual(services('both'), OPENCODE_SERVICES);
  for (const kit of KITS) {
    for (const { service, text } of credentials(kit)) {
      assert.match(text, /^ {4}optional: true$/m, `${kit}: ${service} is optional`);
      // proxyManaged sets the variable even with no stored key, so the agent sees a provider that is not configured.
      assert.doesNotMatch(text, /proxyManaged/, `${kit}: ${service} sets no variable without a stored key`);
    }
    assert.doesNotMatch(descriptor(kit), /passthrough/, `${kit} keeps the real tokens on the host (E5)`);
  }
});

test('every credential host is in the allow list of its kit', () => {
  for (const kit of KITS) {
    const allow = runtimeAllow(kit);
    for (const { service, text } of credentials(kit)) {
      const hosts = [...text.matchAll(/(?:domain|host): (\S+)/g)].map((m) => m[1]);
      assert.ok(hosts.length > 0, `${kit}: ${service} names a host`);
      for (const host of hosts) assert.ok(allow.includes(`${host}:443`), `${kit} allows ${host}`);
    }
  }
});

test('the OpenCode kits take the OpenAI sign-in as OAuth placeholders, and Go stays a custom secret (I4)', () => {
  for (const kit of OPENCODE_KITS) {
    const { text } = credentials(kit).find((c) => c.service === 'openai');
    // Without the token endpoint, sbx refuses to create the sandbox when an OAuth sign-in is stored.
    assert.match(text, /oauth:\n\s+tokenEndpoint:\n\s+host: auth\.openai\.com\n\s+path: \/oauth\/token/);
    assert.match(text, /resourceHosts:\n\s+- chatgpt\.com/);
    assert.match(text, /accessToken: \S+proxy-managed\n\s+refreshToken: \S+proxy-managed/);
    assert.match(text, /path: "~\/\.local\/share\/opencode\/auth\.json"/);
    assert.ok(runtimeAllow(kit).includes('chatgpt.com:443'));
    assert.doesNotMatch(descriptor(kit), /OPENCODE_API_KEY/, `${kit} leaves the OpenCode Go key to the custom secret`);
  }
});

test('every opencode launch in the image goes through sai-opencode (I5)', () => {
  for (const kit of OPENCODE_KITS) {
    assert.match(dockerfile(kit), /ln -s \/usr\/local\/bin\/sai-opencode \/usr\/local\/lib\/sai\/bin\/opencode/);
    assert.match(dockerfile(kit), /^ENV PATH="\/usr\/local\/lib\/sai\/bin:\$\{PATH\}"$/m);
  }
});

test('the agent instructions land where each agent reads its user-level file', () => {
  const directory = (kit) => /filename: (\S+)\n\s+directory: (\S+)/.exec(descriptor(kit)).slice(1).join(' ');
  assert.equal(directory('claude'), 'CLAUDE.md /home/agent/.claude');
  assert.equal(directory('opencode'), 'AGENTS.md /home/agent/.config/opencode');
  assert.equal(directory('both'), 'CLAUDE.md /home/agent/.claude');
});

test('network allow lists match each kit\'s agents (E9, I7)', () => {
  const claudeHosts = runtimeAllow('claude');
  const openCodeHosts = runtimeAllow('opencode');
  const bothHosts = runtimeAllow('both');

  assert.ok(claudeHosts.includes('api.anthropic.com:443'));
  assert.ok(!claudeHosts.some((h) => /opencode|openai/.test(h)), 'Claude Code kit has no OpenCode or OpenAI hosts');
  assert.ok(openCodeHosts.includes('models.opencode.ai:443'), 'OpenCode kit allows the model catalog');
  assert.ok(!openCodeHosts.some((h) => /claude/.test(h)), 'OpenCode kit has no Claude Code sign-in hosts');
  for (const hosts of [claudeHosts, bothHosts]) {
    assert.ok(hosts.includes('platform.claude.com:443'), 'Claude Code /login exchanges its token here');
  }
  assert.ok(!claudeHosts.includes('models.opencode.ai:443'), 'the catalog is allowed only in opencode and both');
  assert.ok(bothHosts.includes('models.opencode.ai:443'));
  for (const hosts of [claudeHosts, openCodeHosts, bothHosts]) {
    assert.ok(hosts.includes('registry.npmjs.org:443'), 'the installer reaches the npm registry');
    assert.ok(hosts.includes('github.com:443'), 'the installer reaches GitHub');
    assert.ok(!hosts.some((h) => h === '*' || h.startsWith('*.')), 'no wildcard hosts');
  }
});

test('the workspace is writable and the agent runs without permission prompts (E10)', () => {
  assert.match(dockerfile('claude'), /--dangerously-skip-permissions/);
  assert.match(dockerfile('both'), /--dangerously-skip-permissions/);
  assert.match(read(kitFile('opencode', 'sai-opencode')), /"permission\\":\\"allow\\"/);
  for (const kit of ['claude', 'both']) assert.match(claudeSetup(kit), /defaultMode = "bypassPermissions"/);
});

test('the kit documentation explains the lifecycle and the shared-ai install (E6, E7, E12)', () => {
  const doc = read(REPO_ROOT, 'docs', 'sandboxes.md');
  for (const word of ['sbx secret', 'npx --allow-git=all github:mmadariaga/shared-ai', 'sai-sandbox-check',
    'CachyOS', 'git worktree', '.env', 'sbx rm']) {
    assert.ok(doc.includes(word), `docs/sandboxes.md mentions ${word}`);
  }
  assert.match(read(REPO_ROOT, 'README.md'), /\(docs\/sandboxes\.md\)/, 'README links the sandbox docs');
});

// ---- check script ----------------------------------------------------------------------------

const TOOLS = ['node', 'npm', 'git', 'openspec', 'codegraph', 'claude', 'opencode'];

// Build a PATH of stub binaries. `curl` answers with the status given for its URL in `codes`
// (default 200) and logs every URL it is asked for. A value of '403 refused' makes the stub
// answer like the sbx proxy when no rule allows the host, and '403 denied' when a deny rule refuses it.
function sandboxStubs({ omit = [], codes = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-sandbox-kit-'));
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  for (const tool of TOOLS) {
    if (omit.includes(tool)) continue;
    fs.writeFileSync(path.join(bin, tool), '#!/usr/bin/env bash\nexit 0\n', { mode: 0o755 });
  }
  // Only the utilities the script needs, so a tool omitted from `bin` is missing on the PATH too.
  const links = path.join(root, 'links');
  fs.mkdirSync(links);
  for (const util of ['bash', 'awk', 'rm', 'grep', 'sleep']) {
    const source = ['/usr/bin', '/bin'].map((dir) => path.join(dir, util)).find((file) => fs.existsSync(file));
    fs.symlinkSync(source, path.join(links, util));
  }
  const codesFile = path.join(root, 'codes');
  fs.writeFileSync(codesFile, Object.entries(codes).map(([url, code]) => `${url} ${code}`).join('\n'));
  const logFile = path.join(root, 'curl.log');
  fs.writeFileSync(logFile, '');
  fs.writeFileSync(path.join(bin, 'curl'), [
    '#!/usr/bin/env bash',
    'url="${@: -1}"',
    'echo "$url" >> "$CURL_LOG"',
    'out=/dev/null; prev=""',
    'for arg in "$@"; do if [ "$prev" = "-o" ]; then out="$arg"; fi; prev="$arg"; done',
    'line="$(awk -v u="$url" \'$1==u{ $1=""; sub(/^ /,""); print; exit }\' "$CURL_CODES")"',
    'code="${line%% *}"',
    '[ -n "$code" ] || code=200',
    'host="${url#https://}"; host="${host%%/*}"',
    'case "$line" in *refused*) echo "Approval required for $host:443." > "$out" ;; *denied*) echo "Blocked by local rule for $host:443" > "$out" ;; esac',
    'printf "%s" "$code"',
    '',
  ].join('\n'), { mode: 0o755 });
  return { root, bin, links, codesFile, logFile };
}

function runCheck(kit, { agents, omit, codes, workspace, env = {} } = {}) {
  // The sbx proxy refuses a host outside the policy with HTTP 403, so the default probe is refused.
  const stubs = sandboxStubs({ omit, codes: { 'https://example.com/': '403 refused', ...codes } });
  const result = spawnSync('bash', [kitFile(kit, 'sai-sandbox-check'), workspace ?? stubs.root], {
    encoding: 'utf8',
    env: {
      PATH: `${stubs.bin}:${stubs.links}`,
      CURL_LOG: stubs.logFile,
      CURL_CODES: stubs.codesFile,
      SAI_SANDBOX_AGENTS: agents,
      ...env,
    },
  });
  const probes = fs.readFileSync(stubs.logFile, 'utf8').trim().split('\n').filter(Boolean);
  return { status: result.status, out: result.stdout + result.stderr, probes };
}

test('the check passes for a single-agent kit with every allowed host reachable', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude' });
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /sandbox check passed/);
  assert.ok(!run.probes.some((u) => u.includes('opencode')), 'the Claude Code kit does not probe OpenCode hosts');
});

test('a blocked host that is allowed by the policy fails the check', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude', codes: { 'https://claude.ai/': '403 refused' } });
  assert.equal(run.status, 1);
  assert.match(run.out, /FAIL {2}allowed https:\/\/claude\.ai\/ is blocked by the network policy/);
});

test('an allowed host that a deny rule refuses fails the check', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude', codes: { 'https://claude.ai/': '403 denied' } });
  assert.equal(run.status, 1);
  assert.match(run.out, /FAIL {2}allowed https:\/\/claude\.ai\/ is blocked by the network policy/);
});

test('an upstream 403 without the proxy refusal is reachable, not blocked', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude', codes: { 'https://claude.ai/': '403' } });
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /ok {4}allowed https:\/\/claude\.ai\/ \(HTTP 403\)/);
});

test('a reachable host that must be blocked fails the check (default deny)', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude', codes: { 'https://example.com/': '200' } });
  assert.equal(run.status, 1);
  assert.match(run.out, /default-deny policy is not in effect/);
});

test('a missing required tool fails the check, even for a single-agent kit', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude', omit: ['openspec'] });
  assert.equal(run.status, 1);
  assert.match(run.out, /tool openspec is missing/);
});

test('a missing agent fails the check only when the kit includes it', posixOnly, () => {
  const included = runCheck('both', { agents: 'claude opencode', omit: ['opencode'] });
  assert.equal(included.status, 1);
  assert.match(included.out, /agent opencode is missing/);

  const excluded = runCheck('claude', { agents: 'claude', omit: ['opencode'] });
  assert.equal(excluded.status, 0, excluded.out);
});

test('an unwritable workspace fails the check', posixOnly, () => {
  const run = runCheck('claude', { agents: 'claude', workspace: '/nonexistent/sai-kit-workspace' });
  assert.equal(run.status, 1);
  assert.match(run.out, /workspace is not writable/);
});

test('provider probes run only for configured providers', posixOnly, () => {
  const unset = runCheck('claude', { agents: 'claude', env: { SBX_CRED_ANTHROPIC_MODE: 'none' } });
  assert.equal(unset.status, 0, unset.out);
  assert.ok(!unset.probes.includes('https://api.anthropic.com/'));
  assert.match(unset.out, /skip ANTHROPIC \(not configured\)/);

  const set = runCheck('claude', { agents: 'claude', env: { SBX_CRED_ANTHROPIC_MODE: 'apikey' } });
  assert.ok(set.probes.includes('https://api.anthropic.com/'));
});

test('an OpenCode-only sandbox probes the catalog and the configured providers only', posixOnly, () => {
  const none = runCheck('opencode', { agents: 'opencode' });
  assert.equal(none.status, 0, none.out);
  assert.deepEqual(none.probes.slice(3), ['https://models.opencode.ai/']);

  const run = runCheck('opencode', {
    agents: 'opencode',
    env: { OPENCODE_API_KEY: 'placeholder', SBX_CRED_OPENAI_MODE: 'oauth', SBX_CRED_GROQ_MODE: 'apikey' },
  });
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(run.probes.slice(3), ['https://models.opencode.ai/', 'https://chatgpt.com/', 'https://api.groq.com/', 'https://opencode.ai/']);

  const key = runCheck('opencode', { agents: 'opencode', env: { SBX_CRED_OPENAI_MODE: 'apikey' } });
  assert.ok(key.probes.includes('https://api.openai.com/'));
  assert.ok(!key.probes.includes('https://chatgpt.com/'));
});

// ---- OpenCode launcher -----------------------------------------------------------------------

const PLACEHOLDERS = { access: 'oai-oat01-proxy-managed', refresh: 'oai-ort01-proxy-managed', expires: 1798908811158, type: 'oauth' };

// Run the launcher as the image does, through an `opencode` link ahead of the real binary. The stub
// binary logs each call with the environment it gets, and keeps an imported credential in a file.
function runLauncher(env = {}, { args = [], auth, authDelay = 0, stored } = {}) {
  const stubs = sandboxStubs();
  const front = path.join(stubs.root, 'front');
  const home = path.join(stubs.root, 'home');
  const data = path.join(home, '.local', 'share', 'opencode');
  fs.mkdirSync(front);
  fs.mkdirSync(data, { recursive: true });
  fs.symlinkSync(kitFile('opencode', 'sai-opencode'), path.join(front, 'opencode'));
  fs.rmSync(path.join(stubs.bin, 'node'));
  fs.symlinkSync(process.execPath, path.join(stubs.bin, 'node'));
  const database = path.join(stubs.root, 'database');
  if (stored) fs.writeFileSync(database, stored);
  const calls = path.join(stubs.root, 'calls');
  fs.writeFileSync(path.join(stubs.bin, 'opencode'), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const { DATABASE, CALLS, ...env } = process.env;
fs.appendFileSync(CALLS, JSON.stringify({ args, env }) + '\\n');
const stored = fs.existsSync(DATABASE) ? fs.readFileSync(DATABASE, 'utf8') : '[]';
if (args.join(' ') === 'auth export') console.log(JSON.stringify(JSON.parse(stored), null, 2));
if (args.join(' ') === 'auth import') fs.writeFileSync(DATABASE, fs.readFileSync(0));
`, { mode: 0o755 });
  const authFile = path.join(data, 'auth.json');
  const write = auth ? `(sleep ${authDelay}; printf '%s' '${JSON.stringify({ openai: auth })}' > '${authFile}') & ` : '';
  const result = spawnSync('bash', ['-c', `${write}opencode "$@"`, 'launch', ...args], {
    encoding: 'utf8',
    env: { PATH: `${front}:${stubs.bin}:${stubs.links}`, HOME: home, DATABASE: database, CALLS: calls, SAI_OPENCODE_AUTH_TIMEOUT: '5', ...env },
  });
  const log = fs.readFileSync(calls, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  return {
    status: result.status,
    err: result.stderr,
    calls: log.map((call) => call.args.join(' ')),
    envs: log.map((call) => call.env),
    config: JSON.parse(log.at(-1).env.OPENCODE_CONFIG_CONTENT ?? 'null'),
    imported: fs.existsSync(database) ? JSON.parse(fs.readFileSync(database, 'utf8')) : [],
  };
}

test('the launcher prefers OpenCode Go, then OpenAI, and sets no model with neither (I6)', posixOnly, () => {
  const both = runLauncher({ OPENCODE_API_KEY: 'x', SBX_CRED_OPENAI_MODE: 'oauth' }, { auth: PLACEHOLDERS });
  assert.equal(both.status, 0, both.err);
  assert.equal(both.config.model, 'opencode-go/deepseek-v4.1-flash');
  assert.equal(both.imported.length, 1, 'OpenAI stays available when Go is the default');

  assert.equal(runLauncher({ OPENCODE_API_KEY: 'x' }).config.model, 'opencode-go/deepseek-v4.1-flash');
  assert.equal(runLauncher({ SBX_CRED_OPENAI_MODE: 'oauth' }, { auth: PLACEHOLDERS }).config.model, 'openai/gpt-5.6-luna');
  assert.equal(runLauncher({ SBX_CRED_OPENAI_MODE: 'apikey' }).config.model, 'openai/gpt-5.6-luna');

  const neither = runLauncher({ SBX_CRED_OPENAI_MODE: 'none' }, { args: ['run', 'hello world'] });
  assert.deepEqual(neither.config, { permission: 'allow' });
  assert.deepEqual(neither.calls, ['run hello world'], 'no wait and no import without OpenAI');
});

test('the launcher sets a placeholder only for the providers with a stored API key (E3)', posixOnly, () => {
  const [env] = runLauncher({ SBX_CRED_GROQ_MODE: 'apikey', SBX_CRED_XAI_MODE: 'none' }).envs;
  assert.equal(env.GROQ_API_KEY, 'proxy-managed');
  assert.equal(env.XAI_API_KEY, undefined);
  assert.equal(env.OPENAI_API_KEY, undefined);
});

test('the launcher waits for the OpenAI file and imports its placeholders with the full environment (I5)', posixOnly, () => {
  const run = runLauncher(
    { OPENCODE_API_KEY: 'x', SBX_CRED_OPENAI_MODE: 'oauth', SBX_CRED_GROQ_MODE: 'apikey' },
    { auth: PLACEHOLDERS, authDelay: 0.5, args: ['debug', 'agents'] },
  );
  assert.equal(run.status, 0, run.err);
  assert.deepEqual(run.calls, ['auth export', 'auth import', 'debug agents']);
  const { access, refresh, expires } = PLACEHOLDERS;
  assert.deepEqual(run.imported.map((c) => [c.id, c.integrationID, c.value]),
    [['cred_sbx_openai', 'openai', { type: 'oauth', methodID: 'chatgpt-browser', access, refresh, expires }]]);
  for (const env of run.envs) {
    assert.equal(env.OPENCODE_API_KEY, 'x');
    assert.equal(env.GROQ_API_KEY, 'proxy-managed');
    assert.match(env.OPENCODE_CONFIG_CONTENT, /deepseek/);
  }
});

test('the launcher does not import OpenAI twice, or a token that is not a placeholder (E5, I5)', posixOnly, () => {
  const again = runLauncher({ SBX_CRED_OPENAI_MODE: 'oauth' }, { auth: PLACEHOLDERS, stored: '[{"integrationID":"openai"}]' });
  assert.deepEqual(again.calls, ['auth export', '']);

  const real = runLauncher({ SBX_CRED_OPENAI_MODE: 'oauth' }, { auth: { ...PLACEHOLDERS, access: 'real-token' } });
  assert.equal(real.status, 0);
  assert.deepEqual(real.imported, []);
  assert.match(real.err, /was not imported/);
});

test('the launcher starts without the OpenAI sign-in when sbx writes no file, and says so', posixOnly, () => {
  const run = runLauncher({ SBX_CRED_OPENAI_MODE: 'oauth', SAI_OPENCODE_AUTH_TIMEOUT: '1' });
  assert.equal(run.status, 0);
  assert.match(run.err, /starting without the OpenAI sign-in/);
  assert.deepEqual(run.calls, ['']);
});

test('the launcher answers --version without preparing anything', posixOnly, () => {
  const run = runLauncher({ SBX_CRED_OPENAI_MODE: 'oauth' }, { args: ['--version'] });
  assert.deepEqual(run.calls, ['--version']);
});

test('the launcher keeps a configuration that the environment already sets', posixOnly, () => {
  const run = runLauncher({ OPENCODE_API_KEY: 'x', OPENCODE_CONFIG_CONTENT: '{"model":"custom/model"}' });
  assert.deepEqual(run.config, { model: 'custom/model' });
});

test('the launcher fails when only the link to itself is on the PATH', posixOnly, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-sandbox-kit-'));
  fs.symlinkSync(kitFile('opencode', 'sai-opencode'), path.join(root, 'opencode'));
  const run = spawnSync('bash', [kitFile('opencode', 'sai-opencode')], {
    encoding: 'utf8', env: { PATH: `${root}:${sandboxStubs({ omit: ['opencode'] }).links}` },
  });
  assert.equal(run.status, 127, run.stderr);
});

// ---- Claude Code setup -----------------------------------------------------------------------

const hasJq = spawnSync('jq', ['--version']).status === 0;

test('the Claude Code setup keeps the settings and adds the key helper only with a stored key (E3, E10)', { skip: posixOnly.skip || (!hasJq && 'jq is not installed') }, () => {
  for (const mode of ['none', 'apikey']) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-sandbox-kit-'));
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'settings.json'), '{"model":"kept"}');
    const run = spawnSync('sh', ['-c', claudeSetup('claude')], {
      encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, SBX_CRED_ANTHROPIC_MODE: mode, WORKSPACE_DIR: '/w/it"s' },
    });
    assert.equal(run.status, 0, run.stderr);
    const settings = JSON.parse(read(home, '.claude', 'settings.json'));
    assert.equal(settings.model, 'kept');
    assert.equal(settings.permissions.defaultMode, 'bypassPermissions');
    assert.equal(settings.apiKeyHelper, mode === 'apikey' ? 'echo proxy-managed' : undefined);
    assert.equal(JSON.parse(read(home, '.claude.json')).projects['/w/it"s'].hasTrustDialogAccepted, true);
  }
});
