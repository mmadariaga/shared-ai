'use strict';

// `sai-state --help <machineId>` renders the `HELP` descriptor each machine module
// exports beside its code. These tests keep that descriptor from drifting away
// from the transitions it describes: every rejection or warning literal the
// machine (or its family factory) can return, and every intent or event kind it
// accepts, must appear in its help.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const registry = require('../sai-state/registry.js');
const { render } = require('../sai-state/help.js');

const CLI = path.join(root, 'bin', 'sai-state.js');
const machineFile = (id) => path.join(root, 'sai-state', 'machines', `${id.slice(0, id.lastIndexOf('@'))}.js`);
const read = (file) => fs.readFileSync(file, 'utf8');

// The family factory whose vocabulary a machine shares.
function factoryOf(mod) {
  if (Array.isArray(mod.STEPS) && mod.DONE_STAGE) return path.join(root, 'sai-state', 'machines', 'linear-steps.js');
  if (mod.ATTEMPT_BUDGET !== undefined) return path.join(root, 'sai-state', 'machines', 'run-core.js');
  return null;
}

// The machine's own source, then its factory's, without what the factory offers
// only on request: the worker registration (and its warning) to a machine that
// passes `workerHandleRecord`, and the `publication` event to one that declares it.
function sources(id) {
  const mod = registry.get(id);
  const own = read(machineFile(id));
  const factory = factoryOf(mod);
  if (!factory) return [own];
  let shared = read(factory);
  if (!own.includes('workerHandleRecord')) shared = shared.replace(/'WORKER_HANDLE_CHANGED'/g, '');
  if (!/publication: true/.test(own)) shared = shared.replace(/case 'publication'/g, '');
  return [own, shared];
}

const literals = (text, pattern) => Array.from(text.matchAll(pattern), (match) => match[1]);

// The machine the CLI applies a reason, a rejection, or an error of its own to: the codes
// `bin/sai-state.js` itself answers must be named by that machine's help or by the usage.
const CLI_CODE = /\b(?:rejected|reason|error): '([A-Z][A-Z0-9_]{3,})'/g;

test('every registered machine exports a help descriptor that the CLI renders', () => {
  const machines = registry.machines();
  assert.ok(machines.length >= 14, `expected the registered machines, found ${machines.length}`);
  for (const id of machines) {
    const help = registry.get(id).HELP;
    assert.ok(help && typeof help.summary === 'string' && help.summary.length > 0, `${id} exports no HELP summary`);
    const run = spawnSync(process.execPath, [CLI, '--help', id], { encoding: 'utf8' });
    assert.equal(run.status, 0, `${id}: --help exited ${run.status}: ${run.stderr}`);
    assert.equal(run.stdout, `${render(id, help)}\n`, `${id}: --help does not print its HELP`);
    assert.ok(run.stdout.startsWith(`${id} — `), `${id}: help does not start with its id`);
  }
});

test('every rejection or warning literal a machine can return is in its help', () => {
  const failures = [];
  for (const id of registry.machines()) {
    const help = registry.get(id).HELP;
    const documented = new Set(Object.keys(help.rejections || {}).concat(Object.keys(help.warnings || {})));
    for (const text of sources(id)) {
      // Upper-case codes anywhere, and a one-word reason passed to `reject` (such as `exhaustion`).
      const found = literals(text, /'([A-Z][A-Z0-9_]{3,})'/g).concat(literals(text, /\breject\('([a-z_]+)'/g));
      for (const literal of found) {
        if (!documented.has(literal)) failures.push(`${id}: ${literal} is not in its help`);
      }
    }
  }
  assert.deepEqual([...new Set(failures)], []);
});

test('every intent or event kind a machine accepts is in its help', () => {
  const failures = [];
  for (const id of registry.machines()) {
    // Only the left column of the intent and event rows counts, never notes or descriptions.
    const help = registry.get(id).HELP;
    const text = (help.intents || []).concat(help.events || []).map(([left]) => left).join('\n');
    const accepted = new Set();
    for (const source of sources(id)) {
      for (const kind of literals(source, /case '([a-z][a-z0-9_-]*)'/g)) accepted.add(kind);
      for (const intent of literals(source, /_INTENT = '([a-z][a-z-]*)'/g)) accepted.add(intent);
      for (const intent of literals(source, /\bintent === '([a-z][a-z-]*)'/g)) if (intent !== 'string') accepted.add(intent);
    }
    // Intents the explore machines accept through a lookup table rather than a comparison.
    if (id === 'explore-idea@1') ['poc-lane', 'poc-lane-late', 'next-step'].forEach((intent) => accepted.add(intent));
    if (id === 'explore-slice@1') accepted.add('direct-build');
    for (const name of accepted) {
      if (!new RegExp(`(^|[\\s|])${name.replace(/[-]/g, '\\-')}([\\s{]|$)`, 'm').test(text)) failures.push(`${id}: ${name} is not in its help`);
    }
  }
  assert.deepEqual(failures, []);
});

test('every code the CLI answers itself is named by a machine help or by the usage', () => {
  const cli = read(CLI);
  const usage = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' }).stdout
    + ['emit', 'block'].map((verb) => spawnSync(process.execPath, [CLI, verb, '--help'], { encoding: 'utf8' }).stdout).join('\n');
  const helps = registry.machines().map((id) => render(id, registry.get(id).HELP)).join('\n');
  const missing = [...new Set(literals(cli, CLI_CODE))].filter((code) => !usage.includes(code) && !helps.includes(code));
  assert.deepEqual(missing, []);
});
