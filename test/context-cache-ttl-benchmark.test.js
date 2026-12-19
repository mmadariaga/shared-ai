'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { parameters, validateIdentity, conclusion, measure, renderSummary } = require('../skills/universal/sai-context-cache-ttl-benchmark/engine');
const { OpenCodeAdapter, opencodeUsage, claudeUsage, claudeLimitations } = require('../skills/universal/sai-context-cache-ttl-benchmark/adapters');
const { parseArgs } = require('../skills/universal/sai-context-cache-ttl-benchmark/cache_ttl');
const { expandInstallManifest } = require('../bin/install-manifest');

const model = { providerID: 'fixture-provider', id: 'fixture-model', variant: 'high' };
function identity(tool = 'opencode', mode = 'main') {
  return { tool, mode, session: mode === 'main' ? 'ses_parent' : 'ses_child', invoking_session: 'ses_parent', parent_session: mode === 'main' ? null : 'ses_parent', model, parent_model: model };
}
function simulation(options = {}) {
  let time = 100000, anchor = time, calls = 0;
  const gaps = [];
  const clock = { now: () => time, sleep: async ms => { time += ms; options.onSleep?.(); } };
  const adapter = {
    identify: async () => options.identity ?? identity(),
    snapshot: async () => ({ anchor_ms: anchor }),
    assertUnchanged: async () => { if (options.disturbed) throw new Error(options.disturbed); },
    probe: async (text, { before }) => {
      calls++; gaps.push((time - before.anchor_ms) / 1000);
      const created = time, elapsed = (time - before.anchor_ms) / 1000;
      time += 100; anchor = time;
      const read = options.read ? options.read(elapsed, calls) : elapsed < (options.ttl ?? 400) ? 3000 : 0;
      const row = options.identity?.tool === 'claude'
        ? claudeUsage({ type: 'assistant', message: { model: model.id, usage: { cache_read_input_tokens: read, input_tokens: 10 } } })
        : opencodeUsage({ id: `a${calls}`, type: 'assistant', model, tokens: { input: 10, cache: { read } }, time: { created, completed: time } });
      return { ...row, model: options.changedModel ?? model, id: `a${calls}`, created_ms: created, snapshot: { anchor_ms: anchor }, limitations: options.limitations ?? [] };
    },
  };
  return { adapter, clock, gaps, calls: () => calls };
}

test('preserves source parameters, validates values, and scales runtime to full ladder', () => {
  const p = parameters();
  assert.equal(p.base, 4); assert.equal(p.step, 5); assert.equal(p.cap, 90);
  assert.equal(p.gran, 30); assert.equal(p.warm, 3); assert.equal(p.repeats, 3);
  assert.equal(p['max-probes'], 90);
  assert.equal(p['max-runtime-min'], 4173);
  for (const bad of [{ step: 0 }, { cap: -1 }, { repeats: 1.5 }, { 'max-probes': 1.5 }, { 'miss-max': 2000 }, { 'time-prefix': 'false' }]) assert.throws(() => parameters(bad));
  assert.throws(() => parseArgs(['--tool', 'opencode', '--wat']), /Unknown|needs a value/);
});

for (const tool of ['opencode', 'claude']) for (const mode of ['main', 'subagent']) {
  test(`offline common algorithm and prepared usage: ${tool}/${mode} (not live hosting validation)`, async () => {
    const s = simulation({ identity: identity(tool, mode) });
    const r = await measure(s.adapter, { repeats: 2 }, { clock: s.clock });
    assert.equal(r.status, 'completed');
    assert.equal(r.tool, tool); assert.equal(r.mode, mode);
    assert.deepEqual(r.model, model);
    assert.equal(r.repetitions.length, 2);
    assert.ok(r.repetitions.every(rep => rep.ttl_bracket_targets_s[1] - rep.ttl_bracket_targets_s[0] <= 60));
    assert.ok(r.samples.some(s => s.phase === 'B-warm'));
    assert.ok(r.samples.some(s => s.phase === 'sanity'));
    assert.equal(r.probes, s.calls());
    assert.ok(r.samples.every(s => s.actual_gap_s >= s.target_gap_s));
    assert.match(renderSummary(r), /fixture-provider\/fixture-model; variant: high/);
  });
}

test('cap rung is actually probed, all-HIT is a lower bound, and repetition carry avoids the full ladder', async () => {
  const s = simulation({ ttl: Infinity });
  const r = await measure(s.adapter, { repeats: 2, cap: 20 }, { clock: s.clock });
  assert.deepEqual(r.samples.filter(s => s.rep === 1).map(s => s.target_gap_s), [240, 540, 840, 1140, 1200]);
  assert.equal(r.repetitions[1].start_from_s, 900);
  assert.equal(r.observation.kind, 'lower-bound');
  assert.equal(r.observation.lower_s, 1200);
  assert.deepEqual(r.ttl_estimates_s, []);
});

test('initial MISS descent, all-MISS and contradictory observations never invent an exact lifetime', async () => {
  const s = simulation({ ttl: 0 });
  const r = await measure(s.adapter, { repeats: 1 }, { clock: s.clock });
  assert.deepEqual(s.gaps, [240, 60, 30, 15]);
  assert.equal(r.observation.kind, 'upper-bound'); assert.equal(r.observation.upper_s, 15);
  assert.deepEqual(r.ttl_estimates_s, []);
  assert.equal(conclusion([{ phase: 'A', valid: true, hit: true, actual_gap_s: 90 }, { phase: 'A', valid: true, hit: false, actual_gap_s: 60 }]).kind, 'contradictory');
  assert.equal(conclusion([]).kind, 'uncertain');
});

test('gray-zone retry is bounded and warm requests count toward probe limits', async () => {
  const s = simulation({ read: () => 1000 });
  const r = await measure(s.adapter, { repeats: 1 }, { clock: s.clock });
  assert.equal(s.calls(), 2); assert.equal(r.stop_reason, 'ambiguous-usage');
  const b = simulation();
  const limited = await measure(b.adapter, { repeats: 1, 'max-probes': 3 }, { clock: b.clock });
  assert.equal(b.calls(), 3); assert.equal(limited.status, 'incomplete');
  assert.equal(limited.samples.at(-1).phase, 'B-warm');
});

test('E1/E2 reject ambiguous sessions, wrong parent, model and variant without requests', async () => {
  for (const id of [{ ...identity(), session: 'another' }, { ...identity('opencode', 'subagent'), parent_session: 'other' }, { ...identity('opencode', 'subagent'), parent_model: { ...model, variant: 'low' } }, { ...identity(), model: null }]) {
    assert.throws(() => validateIdentity(id));
    const s = simulation({ identity: id });
    await assert.rejects(measure(s.adapter, {}, { clock: s.clock }));
    assert.equal(s.calls(), 0);
  }
  assert.throws(() => new OpenCodeAdapter({ session: '', invokingSession: '', mode: 'main' }), /Explicit/);
});

test('E3 missing usage is not a cache MISS, on either tool', () => {
  assert.throws(() => opencodeUsage({ type: 'assistant', time: { completed: 1 } }), /unavailable/);
  assert.throws(() => claudeUsage({ type: 'assistant', message: { model: 'x', usage: {} } }), /unavailable/);
  assert.equal(claudeUsage({ type: 'assistant', message: { id: 'm', model: 'x', usage: { input_tokens: 4, cache_read_input_tokens: 9, cache_creation: { ephemeral_1h_input_tokens: 7, ephemeral_5m_input_tokens: 0 } } } }).cache_1h, 7);
  for (const mode of ['main', 'subagent']) assert.ok(claudeLimitations(mode).every(text => !/unavailable in this runner/.test(text)));
  assert.ok(claudeLimitations('subagent').some(text => /effort/.test(text)) && !claudeLimitations('main').some(text => /effort/.test(text)));
});

test('E4/E7 disturbance, model change and hidden-warming evidence invalidate affected samples', async () => {
  for (const disturbed of ['Additional interaction', 'Compaction', 'Cache-warming interference']) {
    const s = simulation({ disturbed });
    const r = await measure(s.adapter, { repeats: 1 }, { clock: s.clock });
    assert.equal(r.status, 'incomplete'); assert.equal(r.samples[0].valid, false);
    assert.equal(s.calls(), 0);
  }
  const changed = simulation({ changedModel: { ...model, variant: 'low' } });
  const r = await measure(changed.adapter, { repeats: 1 }, { clock: changed.clock });
  assert.equal(r.samples[0].valid, false); assert.equal(r.stop_reason, 'adapter-error');
});

test('E6 cancellation and duration limits stop submissions and retain partial evidence', async () => {
  const controller = new AbortController();
  const s = simulation({ onSleep: () => controller.abort() });
  const r = await measure(s.adapter, {}, { clock: s.clock, signal: controller.signal });
  assert.equal(r.stop_reason, 'cancelled'); assert.equal(s.calls(), 0);
  const d = simulation({ ttl: Infinity });
  const limited = await measure(d.adapter, { repeats: 1, 'max-runtime-min': 5 }, { clock: d.clock });
  assert.equal(limited.stop_reason, 'duration-limit');
  assert.equal(d.calls(), 1); assert.equal(limited.samples.length, 1);
  assert.equal(limited.status, 'incomplete');
});

function apiFixture(mode = 'main', disturbance = null) {
  let now = 1000, posted = false, text;
  const base = { id: 'msg_seed', type: 'assistant', model, finish: 'stop', content: [{ type: 'text', text: 'OK' }], tokens: { input: 10, cache: { read: 3000 } }, time: { created: 0, completed: 1000 } };
  const routes = [];
  const io = {
    now: () => now, sleep: async ms => { now += ms; }, readLog: () => posted && disturbance === 'warming' ? 'warming session ses_child ses_parent\n' : '',
    api: async (method, route, body) => {
      routes.push([method, route]);
      const target = identity('opencode', mode);
      if (method === 'post') { posted = true; text = body.text; return { data: { id: 'msg_probe', sessionID: target.session } }; }
      if (route.includes('/message?')) {
        const rows = [base];
        if (posted) rows.push({ id: 'msg_probe', type: 'user', text, time: { created: now } }, { ...base, id: 'msg_reply', time: { created: now, completed: now + 20 } });
        if (posted && disturbance === 'user') rows.push({ id: 'msg_foreign', type: 'user', text: 'hello', time: { created: now + 10 } });
        if (posted && disturbance === 'compaction') rows.push({ id: 'msg_compaction', type: 'compaction', time: { created: now - 1 } });
        return { data: rows, cursor: {} };
      }
      return { data: { id: route.endsWith('ses_child') ? 'ses_child' : 'ses_parent', ...(route.endsWith('ses_child') ? { parentID: 'ses_parent' } : {}), model: disturbance === 'variant' ? { ...model, variant: 'low' } : model } };
    },
  };
  return { adapter: new OpenCodeAdapter({ session: identity('opencode', mode).session, invokingSession: 'ses_parent', mode }, io), routes, setTime: t => { now = t; } };
}

for (const mode of ['main', 'subagent']) test(`opencode/${mode} concrete API fixture preserves session, category and correlates probe usage`, async () => {
  const f = apiFixture(mode), id = await f.adapter.identify(), before = await f.adapter.snapshot();
  await f.adapter.assertUnchanged(before, id);
  f.setTime(241000);
  const r = await f.adapter.probe('Respond exactly: OK.', { before, identity: id, deadline: 999999 });
  assert.equal(r.cache_read, 3000); assert.equal(r.id, 'msg_reply');
  const posts = f.routes.filter(r => r[0] === 'post');
  assert.deepEqual(posts, [['post', `/api/session/${id.session}/prompt`]]);
});

test('API fixture rejects warming, foreign input, compaction, variant switches, and absent monitoring', async () => {
  for (const disturbance of ['warming', 'user', 'compaction', 'variant']) {
    const f = apiFixture('main', disturbance);
    const id = identity(), before = await f.adapter.snapshot();
    await assert.rejects(f.adapter.probe('Respond exactly: OK.', { before, identity: id, deadline: 999999 }));
    assert.equal(f.routes.filter(r => r[0] === 'post').length, 1);
  }
  const f = apiFixture();
  f.adapter.readLog = () => { throw new Error('Log access denied'); };
  await assert.rejects(f.adapter.identify(), /Log access denied/);
  assert.equal(f.routes.filter(r => r[0] === 'post').length, 0);
});

test('warming between the completion anchor and first snapshot cannot be hidden in the log baseline', async () => {
  const f = apiFixture();
  f.adapter.readLog = () => 'timestamp=1970-01-01T00:00:02.000 warming session ses_parent';
  await assert.rejects(f.adapter.snapshot(), /since the completion anchor/);
  assert.equal(f.routes.filter(r => r[0] === 'post').length, 0);
  f.adapter.readLog = () => 'timestamp=1970-01-01T00:00:00.000 warming session ses_parent';
  assert.equal((await f.adapter.snapshot()).anchor_ms, 1000);
  f.adapter.readLog = () => 'warming session ses_parent';
  await assert.rejects(f.adapter.snapshot(), /no interpretable timestamp/);
});

test('CLI dry runs are offline and consent is required before live output', () => {
  const runner = path.resolve(__dirname, '../skills/universal/sai-context-cache-ttl-benchmark/cache_ttl.js');
  const args = ['--tool', 'opencode', '--mode', 'main', '--session', 'ses_exact', '--invoking-session', 'ses_exact', '--out', '/not-created'];
  const result = JSON.parse(execFileSync(process.execPath, [runner, ...args, '--dry-run'], { encoding: 'utf8' }));
  assert.equal(result.dry_run, true);
  assert.throws(() => execFileSync(process.execPath, [runner, ...args], { stdio: 'pipe' }), error => error.status === 2 && /consent/.test(error.stderr.toString()));
  assert.equal(parseArgs(args.filter((value, index) => index !== 2 && index !== 3).concat('--subagent')).mode, 'subagent');
  assert.throws(() => parseArgs([...args, '--mode', 'main', '--subagent']), /not both/);
});

test('Claude CLI reports unavailable with the reason when the invoking transcript is missing, and sends no request', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-benchmark-offline-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'projects', 'C--elsewhere'), { recursive: true });
  const runner = path.resolve(__dirname, '../skills/universal/sai-context-cache-ttl-benchmark/cache_ttl.js');
  for (const mode of ['main', 'subagent']) {
    const out = path.join(root, mode);
    const args = ['--tool', 'claude', '--mode', mode, '--session', mode === 'main' ? 'parent' : 'child', '--invoking-session', 'parent', '--projects', path.join(root, 'projects'), '--out', out, '--acknowledge-consumption'];
    assert.throws(() => execFileSync(process.execPath, [runner, ...args], { stdio: 'pipe' }), error => error.status === 1);
    const report = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
    assert.equal(report.status, 'unavailable'); assert.equal(report.probes, 0);
    assert.equal(report.mode, mode); assert.equal(report.model, null);
    assert.equal(report.results_valid, false);
    assert.match(report.limitations[0], /No transcript names the invoking Claude Code session/);
    assert.match(fs.readFileSync(path.join(out, 'summary.md'), 'utf8'), /unavailable/);
    assert.throws(() => execFileSync(process.execPath, [runner, ...args], { stdio: 'pipe' }), error => error.status === 2);
  }
});

test('both harnesses install all auxiliary resources, context-preserving wrappers and permissions', () => {
  const repoRoot = path.resolve(__dirname, '..'), manifest = require('../sai/install-manifest.json');
  for (const harness of ['claude', 'opencode']) {
    const base = path.join(os.tmpdir(), 'cache-benchmark-projection', harness);
    const destinationRoot = Object.fromEntries(['agents', 'commands', 'config', 'sai', 'skills', 'root'].map(k => [k, path.join(base, k)]));
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot, projectScope: true });
    for (const resource of ['SKILL.md', 'cache_ttl.js', 'engine.js', 'adapters.js', 'warming_override.js']) assert.ok(projections.some(p => p.destinationPath === path.join(base, 'skills/sai-context-cache-ttl-benchmark', resource)), `${harness}/${resource}`);
    assert.ok(!projections.some(p => p.destinationPath === path.join(base, 'skills/sai-context-cache-ttl-benchmark', 'measurement.md')), `${harness}/measurement.md is retired`);
    const command = projections.find(p => p.destinationPath === path.join(base, 'commands/sai-context-cache-ttl-benchmark.md'));
    const text = command.sourceText ?? fs.readFileSync(command.sourcePath, 'utf8');
    assert.match(text, /retaining its context and model/);
    assert.doesNotMatch(text, /boot\.md|command-runner|^model:/m);
    if (harness === 'claude') assert.match(text, /cache_ttl\.js/);
  }
});

// The warming override cycle (E16-E20): the benchmark turns warming off in `.sai/settings.local.jsonc` and puts the file back.
const warmingOverride = require('../skills/universal/sai-context-cache-ttl-benchmark/warming_override');
const toolsDir = path.resolve(__dirname, '../sai/tools');
const settingsTools = require('../sai/tools/project-settings');

function warmingFixture(t, { base = '{ "warming": { "defaults": { "agent": { "interval": 4, "max": 30 }, "subagent": { "interval": 4, "max": 20 } } } }\n', local } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warming-override-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const project = path.join(dir, 'project'), saiRoot = path.join(dir, 'sai');
  fs.mkdirSync(path.join(project, '.sai'), { recursive: true });
  fs.mkdirSync(saiRoot);
  if (base !== null) fs.writeFileSync(path.join(project, '.sai', 'settings.jsonc'), base);
  const localFile = path.join(project, '.sai', 'settings.local.jsonc');
  if (local !== undefined) fs.writeFileSync(localFile, local);
  return { project, saiRoot, localFile, args: { tools: settingsTools, project, saiRoot, harness: 'claude' } };
}

const resolveRole = (project, role, harness = 'claude') => settingsTools.warming({ provider: 'anthropic', model: 'haiku', role, harness }, { cwd: project, locate: false }).warming;

test('E16 the skill asks for permission before writing the override and stops when the user declines', () => {
  const skill = fs.readFileSync(path.resolve(__dirname, '../skills/universal/sai-context-cache-ttl-benchmark/SKILL.md'), 'utf8');
  assert.match(skill, /warming override/i);
  assert.match(skill, /Ask the user for permission[\s\S]{0,800}only after the user\s+grants permission/);
  assert.match(skill, /user declines, stop without measuring/);
  assert.ok(skill.indexOf('warming_override.js') < skill.indexOf('## Start'), 'the override is settled before the plan consent');
});

test('E17 apply records the prior bytes, writes warming off for both roles, and keeps the other local keys', t => {
  const original = '{\n  // personal\n  "explore": { "chatPublicLanguage": "Español" },\n}\n';
  const f = warmingFixture(t, { local: original });
  assert.deepEqual(resolveRole(f.project, 'agent'), { interval: 4, max: 30 });
  const applied = warmingOverride.apply(f.args);
  assert.equal(applied.ok, true); assert.equal(applied.created, false);
  const written = fs.readFileSync(f.localFile, 'utf8');
  assert.deepEqual(settingsTools.parseJsonc(written), { explore: { chatPublicLanguage: 'Español' }, warming: warmingOverride.WARMING_OFF });
  assert.equal(resolveRole(f.project, 'agent'), 'off');
  assert.equal(resolveRole(f.project, 'subagent'), 'off');
  assert.deepEqual(warmingOverride.verify(f.args), { ok: true, status: 'verified', roles: { agent: 'off', subagent: 'off' } });
  assert.equal(warmingOverride.status(f.args).status, 'record-found');
  assert.equal(warmingOverride.apply(f.args).status, 'record-found', 'a waiting record is never overwritten');
  assert.equal(fs.readFileSync(f.localFile, 'utf8'), written);
});

test('E17 apply creates the file when it is absent, and refuses a local file it cannot read', t => {
  const f = warmingFixture(t);
  const applied = warmingOverride.apply(f.args);
  assert.equal(applied.ok, true); assert.equal(applied.created, true);
  assert.equal(resolveRole(f.project, 'agent'), 'off');
  const broken = warmingFixture(t, { local: '{ "explore": ' });
  const refused = warmingOverride.apply(broken.args);
  assert.equal(refused.status, 'unreadable');
  assert.equal(fs.readFileSync(broken.localFile, 'utf8'), '{ "explore": ');
  assert.equal(warmingOverride.status(broken.args).status, 'no-record');
});

test('E18 restore returns the original bytes, comments included, and removes the record', t => {
  const original = '{\r\n  // personal\r\n  "warming": { "defaults": { "agent": { "interval": 5, "max": 10 } }, },\r\n}';
  const f = warmingFixture(t, { local: original });
  warmingOverride.apply(f.args);
  assert.equal(warmingOverride.restore(f.args).status, 'restored');
  assert.equal(fs.readFileSync(f.localFile, 'utf8'), original);
  assert.deepEqual(resolveRole(f.project, 'agent'), { interval: 5, max: 10 }, 'the restored local entry wins over the base again');
  assert.equal(resolveRole(f.project, 'subagent'), 'off');
  assert.equal(warmingOverride.status(f.args).status, 'no-record');
  assert.equal(warmingOverride.restore(f.args).status, 'no-record');
});

test('E18 restore deletes a file that the benchmark created', t => {
  const f = warmingFixture(t);
  warmingOverride.apply(f.args);
  const restored = warmingOverride.restore(f.args);
  assert.equal(restored.status, 'restored'); assert.equal(restored.removed, true);
  assert.equal(fs.existsSync(f.localFile), false);
  assert.deepEqual(resolveRole(f.project, 'agent'), { interval: 4, max: 30 });
});

test('E19 a record left by an interrupted run is found and restored before the next permission question', t => {
  const original = '{ "explore": { "chatPublicLanguage": "English" } }\n';
  const f = warmingFixture(t, { local: original });
  warmingOverride.apply(f.args);
  // The run is interrupted here: nothing restores the file. A later run starts with `status`.
  assert.equal(warmingOverride.status(f.args).status, 'record-found');
  assert.equal(warmingOverride.restore(f.args).status, 'restored');
  assert.equal(fs.readFileSync(f.localFile, 'utf8'), original);
  assert.equal(warmingOverride.apply(f.args).status, 'applied', 'permission can be asked again and the override written anew');
});

test('I13 a local file that changed after the override stays in place with a warning', t => {
  const original = '{ "explore": { "chatPublicLanguage": "English" } }\n';
  const f = warmingFixture(t, { local: original });
  warmingOverride.apply(f.args);
  const edited = `${fs.readFileSync(f.localFile, 'utf8')}// edited by the user\n`;
  fs.writeFileSync(f.localFile, edited);
  const result = warmingOverride.restore(f.args);
  assert.equal(result.status, 'changed');
  assert.match(result.warning, /up to you/);
  assert.equal(fs.readFileSync(f.localFile, 'utf8'), edited);
  assert.equal(warmingOverride.status(f.args).status, 'no-record');
  const stale = JSON.parse(fs.readFileSync(result.stale_record, 'utf8'));
  assert.equal(Buffer.from(stale.original_base64, 'base64').toString('utf8'), original);
});

test('the override tool runs from the CLI with an explicit tools folder and SAI root', t => {
  const f = warmingFixture(t, { local: '{}\n' });
  const run = action => JSON.parse(execFileSync(process.execPath, [path.resolve(__dirname, '../skills/universal/sai-context-cache-ttl-benchmark/warming_override.js'), action, '--project', f.project, '--sai-root', f.saiRoot, '--tools-dir', toolsDir], { encoding: 'utf8' }));
  assert.equal(run('apply').status, 'applied');
  assert.equal(run('verify').ok, true);
  assert.equal(run('restore').status, 'restored');
  assert.equal(fs.readFileSync(f.localFile, 'utf8'), '{}\n');
});

test('both harnesses install the override tool and grant the benchmark command its shell pattern', () => {
  const repoRoot = path.resolve(__dirname, '..'), manifest = require('../sai/install-manifest.json');
  assert.ok(manifest.capabilities.profiles['context-cache-benchmark-command'].shell.includes('node {skills}/sai-context-cache-ttl-benchmark/warming_override.js *'));
  for (const harness of ['claude', 'opencode']) {
    const base = path.join(os.tmpdir(), 'cache-benchmark-warming-projection', harness);
    const destinationRoot = Object.fromEntries(['agents', 'commands', 'config', 'sai', 'skills', 'root'].map(k => [k, path.join(base, k)]));
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    assert.ok(projections.some(p => p.destinationPath === path.join(base, 'skills/sai-context-cache-ttl-benchmark/warming_override.js')), harness);
  }
});

test('E3 apply and restore each write a cutoff mark that only moves forward', t => {
  const f = warmingFixture(t, { local: '{}\n' });
  const markFile = path.join(f.saiRoot, warmingOverride.CUTOFF_FILE);
  const read = () => JSON.parse(fs.readFileSync(markFile, 'utf8')).cutoff_ms;
  assert.equal(fs.existsSync(markFile), false);
  const beforeApply = Date.now();
  warmingOverride.apply(f.args);
  const applied = read();
  assert.ok(applied >= beforeApply);
  fs.writeFileSync(markFile, JSON.stringify({ cutoff_ms: applied + 5000 }));
  warmingOverride.restore(f.args);
  assert.equal(read(), applied + 5000, 'a mark never moves back');
  fs.rmSync(markFile);
  warmingOverride.apply(f.args);
  const second = read();
  warmingOverride.restore(f.args);
  assert.ok(read() >= second);
});

test('I2 restore removes .sai/ only when the override created it and it is empty', t => {
  const created = warmingFixture(t, { base: null });
  fs.rmSync(path.join(created.project, '.sai'), { recursive: true });
  assert.equal(warmingOverride.apply(created.args).created, true);
  assert.equal(warmingOverride.restore(created.args).status, 'restored');
  assert.equal(fs.existsSync(path.join(created.project, '.sai')), false);

  const kept = warmingFixture(t, { base: null });
  assert.equal(warmingOverride.apply(kept.args).ok, true);
  assert.equal(warmingOverride.restore(kept.args).status, 'restored');
  assert.equal(fs.existsSync(path.join(kept.project, '.sai')), true, 'a .sai/ that existed before stays');

  const shared = warmingFixture(t, { base: null });
  fs.rmSync(path.join(shared.project, '.sai'), { recursive: true });
  warmingOverride.apply(shared.args);
  fs.writeFileSync(path.join(shared.project, '.sai', 'settings.jsonc'), '{}\n');
  assert.equal(warmingOverride.restore(shared.args).status, 'restored');
  assert.equal(fs.existsSync(path.join(shared.project, '.sai', 'settings.jsonc')), true, 'a .sai/ that gained a file stays');
});

// The runner's and the override helper's contracts live in their `--help` (CB.1, CB.2).
const BENCHMARK = path.resolve(__dirname, '../skills/universal/sai-context-cache-ttl-benchmark');

test('the retired measurement reference is recognized for removal on both harnesses', () => {
  const manifest = require('../sai/install-manifest.json');
  const retirement = manifest.retirements.find(r => r.id === 'retired-context-cache-benchmark-measurement');
  assert.deepEqual(retirement.destination, { class: 'skills', path: 'sai-context-cache-ttl-benchmark/measurement.md' });
  assert.deepEqual(retirement.harnesses, ['claude', 'opencode']);
  // The managed hashes are those of every committed version of the retired file.
  const crypto = require('node:crypto');
  const repoRoot = path.resolve(__dirname, '..'), file = 'skills/universal/sai-context-cache-ttl-benchmark/measurement.md';
  const commits = execFileSync('git', ['log', '--format=%H', '--', file], { cwd: repoRoot, encoding: 'utf8' }).split('\n').filter(Boolean);
  if (commits.length) {
    const hashes = new Set();
    for (const commit of commits) {
      try { hashes.add(crypto.createHash('sha256').update(execFileSync('git', ['show', `${commit}:${file}`], { cwd: repoRoot })).digest('hex')); } catch { /* the commit that deleted it */ }
    }
    assert.deepEqual([...hashes].sort(), [...retirement.managedHashes].sort());
  }
  assert.equal(fs.existsSync(path.join(BENCHMARK, 'measurement.md')), false);
});

test('cache_ttl.js --help prints its contract before any parsing, and a subcommand help prints that subcommand only', () => {
  const runner = path.join(BENCHMARK, 'cache_ttl.js');
  const { HELP, STEP_HELP } = require('../skills/universal/sai-context-cache-ttl-benchmark/cache_ttl');
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-ttl-help-'));
  try {
    for (const args of [['--help'], ['-h'], ['--tool', 'nope', '--help'], ['--out', path.join(cwd, 'never'), '-h']]) {
      assert.deepEqual(JSON.parse(execFileSync(process.execPath, [runner, ...args], { cwd, encoding: 'utf8' })), HELP, args.join(' '));
    }
    for (const command of Object.keys(STEP_HELP)) {
      for (const args of [[command, '--help'], [command, '--out', path.join(cwd, 'never'), '-h']]) {
        assert.deepEqual(JSON.parse(execFileSync(process.execPath, [runner, ...args], { cwd, encoding: 'utf8' })), STEP_HELP[command], args.join(' '));
      }
    }
    assert.deepEqual(fs.readdirSync(cwd), [], 'no file or directory is created');
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('cache_ttl.js --help names every accepted flag and no other, renders the engine defaults, and its inspect example parses', () => {
  const { DEFAULTS } = require('../skills/universal/sai-context-cache-ttl-benchmark/engine');
  const { HELP, STEP_HELP, STEP_DEFAULTS, runDefaults } = require('../skills/universal/sai-context-cache-ttl-benchmark/cache_ttl');
  const text = [HELP.usage, ...HELP.notes, ...Object.values(STEP_HELP).flatMap(h => [h.usage, ...h.notes])].join('\n');
  const named = new Set(text.match(/--[a-z][a-z-]*/g));
  const accepted = new Set([...Object.keys(runDefaults()), ...Object.keys(STEP_DEFAULTS), 'subagent', 'help'].map(key => `--${key}`));
  assert.deepEqual([...named].sort(), [...accepted].sort());
  const parameters = HELP.notes.find(note => note.startsWith('Parameters'));
  for (const [key, value] of Object.entries(DEFAULTS)) {
    if (value === null) continue;
    assert.ok(parameters.includes(key === 'probe-text' ? `--${key} "${value}"` : `--${key} ${value}`), key);
  }
  for (const key of Object.keys(DEFAULTS).filter(key => DEFAULTS[key] === null)) assert.match(parameters, new RegExp(`--${key} [a-z0-9(]`), key);
  const inspect = HELP.examples.find(example => example.includes('--inspect'));
  const args = parseArgs(inspect.split(' ').slice(2));
  assert.equal(args.inspect, true);
});

test('warming_override.js --help names every status the actions return, and exits 0 without touching the project', t => {
  const helper = path.join(BENCHMARK, 'warming_override.js');
  const f = warmingFixture(t, { local: '{ "keep": 1 }\n' });
  const before = fs.readFileSync(f.localFile, 'utf8');
  for (const args of [['--help'], ['-h'], ['apply', '--project', f.project, '--sai-root', f.saiRoot, '--help'], ['restore', '-h', '--project', f.project]]) {
    const cli = spawnSync(process.execPath, [helper, ...args], { encoding: 'utf8' });
    assert.equal(cli.status, 0, args.join(' '));
    assert.deepEqual(JSON.parse(cli.stdout), warmingOverride.HELP);
  }
  assert.equal(fs.readFileSync(f.localFile, 'utf8'), before);
  assert.deepEqual(fs.readdirSync(f.saiRoot), []);

  const statuses = new Set();
  const run = action => { const result = warmingOverride[action](f.args); statuses.add(result.status); return result; };
  run('status'); run('restore'); run('apply'); run('status'); run('apply'); run('verify'); run('restore');
  run('apply'); fs.writeFileSync(f.localFile, '{ "edited": true }\n'); run('restore');
  fs.writeFileSync(f.localFile, '{ not json'); run('apply');
  const usage = spawnSync(process.execPath, [helper, 'bogus'], { encoding: 'utf8' });
  assert.equal(usage.status, 1);
  statuses.add(JSON.parse(usage.stdout).status);
  // A failed write cannot be produced portably in a fixture; the help must still name it.
  statuses.add('write-failed');
  assert.deepEqual([...statuses].sort(), ['applied', 'changed', 'error', 'no-record', 'record-found', 'restored', 'unreadable', 'verified', 'write-failed']);
  const help = [warmingOverride.HELP.usage, ...warmingOverride.HELP.notes].join('\n');
  for (const status of statuses) assert.ok(help.includes(`"${status}"`), status);
  for (const field of ['created', 'override_sha256', 'removed', 'stale_record', 'warning', 'roles', 'message']) assert.ok(help.includes(`"${field}"`), field);
});
