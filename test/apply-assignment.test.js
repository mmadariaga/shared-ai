'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { bind } = require('../sai/tools/backlog-provider-assignment');
const { validate } = require('../sai/tools/backlog-apply-assignment');
const toBacklog = require('../sai/tools/to-backlog');

const TOOL = path.join(__dirname, '../sai/tools/to-backlog.js');

// One in-memory issue behind the shared provider contract: `writes` counts every assignee mutation.
function provider(platform, { assignees = [], failure = null } = {}) {
  const actor = platform === 'gitlab' ? 7 : 'me';
  const state = { assignees: assignees.slice(), writes: 0, failure, actor };
  const adapter = bind(platform, {
    native: true,
    inspect: () => ({ actor: state.actor, result: { status: 'complete', item: { url: 'https://example.test/child', parent: 'p', assignees: state.assignees.slice() }, sources: [{ role: 'parent-context', item: { url: 'https://example.test/parent' } }] } }),
    assign: (request, proposal) => {
      if (state.failure) {
        const failure = state.failure; state.failure = null;
        if (failure.landed) state.assignees = proposal.target.slice();
        throw Object.assign(new Error(failure.message), failure.rejected ? { rejected: true } : {});
      }
      state.writes += 1; state.assignees = proposal.target.slice();
    },
  });
  return { adapter, state, actor, apply: request => adapter['apply-assignment']({ provider: platform, reference: 'https://example.test/child', ...request }, {}) };
}

for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: a matching assign writes once and returns started and verified`, async () => {
    const p = provider(platform);
    const result = await p.apply({ answer: 'assign', expected_actor: p.actor, expected_assignees: [] });
    assert.equal(result.outcome, 'started'); assert.equal(result.verified, true);
    assert.deepEqual(result.assignees, [p.actor]); assert.equal(p.state.writes, 1);
  });
  test(`${platform}: assign with the actor already the sole assignee is a read-only keep`, async () => {
    const p = provider(platform, { assignees: [platform === 'gitlab' ? 7 : 'me'] });
    const result = await p.apply({ answer: 'assign', expected_actor: p.actor, expected_assignees: [] });
    assert.equal(result.outcome, 'started'); assert.equal(result.verified, true); assert.equal(p.state.writes, 0);
  });
  test(`${platform}: a changed assignee set, a changed actor, or keep of a changed set asks and writes nothing`, async () => {
    const other = platform === 'gitlab' ? 9 : 'other';
    const p = provider(platform, { assignees: [other] });
    for (const request of [
      { answer: 'assign', expected_actor: p.actor, expected_assignees: [] },
      { answer: 'replace', expected_actor: p.actor, expected_assignees: [platform === 'gitlab' ? 11 : 'someone'] },
      { answer: 'keep', expected_assignees: [platform === 'gitlab' ? 11 : 'someone'] },
      { answer: 'replace', expected_actor: platform === 'gitlab' ? 8 : 'not-me', expected_assignees: [other] },
    ]) {
      const result = await p.apply(request);
      assert.equal(result.outcome, 'ask', JSON.stringify(request)); assert.equal(result.verified, false);
      assert.deepEqual(result.assignees, [other]);
    }
    assert.equal(p.state.writes, 0);
  });
  test(`${platform}: a matching replace writes the actor and a matching keep writes nothing`, async () => {
    const other = platform === 'gitlab' ? 9 : 'other';
    const kept = provider(platform, { assignees: [other] });
    assert.equal((await kept.apply({ answer: 'keep', expected_assignees: [other] })).outcome, 'started');
    assert.equal(kept.state.writes, 0);
    const replaced = provider(platform, { assignees: [other] });
    const result = await replaced.apply({ answer: 'replace', expected_actor: replaced.actor, expected_assignees: [other] });
    assert.equal(result.outcome, 'started'); assert.deepEqual(result.assignees, [replaced.actor]); assert.equal(replaced.state.writes, 1);
  });
  test(`${platform}: an intent answer binds the inspected actor`, async () => {
    const p = provider(platform);
    const result = await p.apply({ answer: 'assign', expected_assignees: [] });
    assert.equal(result.outcome, 'started'); assert.equal(result.actor, p.actor);
  });
  test(`${platform}: uncertain is never replayed and verify_only never writes`, async () => {
    const p = provider(platform, { failure: { message: 'timeout', landed: true } });
    const first = await p.apply({ answer: 'assign', expected_actor: p.actor, expected_assignees: [] });
    assert.equal(first.outcome, 'uncertain');
    const writes = p.state.writes;
    const checked = await p.apply({ answer: 'assign', expected_actor: p.actor, expected_assignees: [], verify_only: true });
    assert.equal(checked.outcome, 'started'); assert.equal(checked.verified, true);
    assert.equal(p.state.writes, writes);
    const lost = provider(platform, { failure: { message: 'timeout' } });
    assert.equal((await lost.apply({ answer: 'assign', expected_actor: lost.actor, expected_assignees: [] })).outcome, 'uncertain');
    const unverified = await lost.apply({ answer: 'assign', expected_actor: lost.actor, expected_assignees: [], verify_only: true });
    assert.equal(unverified.outcome, 'uncertain'); assert.equal(unverified.verified, false);
    assert.equal(lost.state.writes, 0); assert.deepEqual(lost.state.assignees, []);
  });
  test(`${platform}: a provider rejection passes through as rejected`, async () => {
    const p = provider(platform, { failure: { message: 'refused', rejected: true } });
    const result = await p.apply({ answer: 'assign', expected_actor: p.actor, expected_assignees: [] });
    assert.equal(result.outcome, 'rejected'); assert.equal(result.verified, false); assert.match(result.reason, /No change was applied/);
  });
  test(`${platform}: a parent issue is rejected with no write`, async () => {
    const p = provider(platform);
    const parent = bind(platform, { native: true, inspect: () => ({ actor: p.actor, result: { status: 'complete', item: { url: 'u', assignees: [], correspondence: { role: 'parent' } }, sources: [] } }), assign: () => { throw new Error('must not write'); } });
    const result = await parent['apply-assignment']({ provider: platform, reference: 'u', answer: 'assign', expected_assignees: [] }, {});
    assert.equal(result.outcome, 'rejected'); assert.match(result.reason, /parent responsibility is preserved/);
  });
}

test('apply-assignment validates its closed request format', () => {
  const base = { provider: 'github', reference: 'https://github.com/owner/repo/issues/7', answer: 'assign', expected_assignees: [] };
  assert.doesNotThrow(() => validate(base));
  for (const [change, pattern] of [
    [{ answer: 'skip' }, /answer must be one of/],
    [{ expected_assignees: ['a'] }, /assign approves an issue without assignees/],
    [{ expected_assignees: undefined }, /expected_assignees must list/],
    [{ verify_only: 'yes' }, /verify_only must be a boolean/],
    [{ extra: 1 }, /Unknown request field: extra/],
    [{ expected_actor: '' }, /expected_actor/],
  ]) assert.throws(() => validate({ ...base, ...change }), pattern, JSON.stringify(change));
});

test('help drift: the apply-assignment example passes the validator and the registry lists the verb', () => {
  const example = JSON.parse(toBacklog.USAGE.subcommands['apply-assignment'].content[0].text);
  assert.doesNotThrow(() => validate(example));
  const registry = require('../skills/universal/to-backlog/providers/registry.json');
  for (const entry of registry.providers) {
    assert.ok(entry.capabilities.includes('apply-assignment'), entry.id);
    assert.equal(typeof require(path.join(__dirname, '../sai/tools', entry.adapter))['apply-assignment'], 'function', entry.id);
  }
});

test('help drift: inspect-assignment-set documents the provider of each row', () => {
  const notes = toBacklog.USAGE.subcommands['inspect-assignment-set'].notes.join('\n');
  assert.match(notes, /"provider": "<registry id>\|null"/);
});

test('apply-assignment rejects an invalid request before any provider call', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-apply-assignment-'));
  try {
    const file = path.join(directory, 'request.json');
    fs.writeFileSync(file, JSON.stringify({ provider: 'github', reference: 'https://github.com/owner/repo/issues/7', answer: 'skip', expected_assignees: [] }));
    const run = spawnSync(process.execPath, [TOOL, 'apply-assignment', '--input-file', file], { cwd: directory, encoding: 'utf8' });
    assert.equal(run.status, 2);
    assert.match(JSON.parse(run.stdout).message, /answer must be one of/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: keep or replace with an empty approved set asks and writes nothing`, async () => {
    const p = provider(platform);
    for (const answer of ['keep', 'replace']) {
      const result = await p.apply({ answer, expected_actor: p.actor, expected_assignees: [] });
      assert.equal(result.outcome, 'ask', answer); assert.equal(result.reason, `nothing-to-${answer}`);
    }
    assert.equal(p.state.writes, 0);
  });
  test(`${platform}: an omit-keep with the round's actor asks when the authenticated user changed`, async () => {
    const p = provider(platform, { assignees: [platform === 'gitlab' ? 7 : 'me'] });
    p.state.actor = platform === 'gitlab' ? 2 : 'someone-else';
    const result = await p.apply({ answer: 'keep', expected_actor: platform === 'gitlab' ? 7 : 'me', expected_assignees: [platform === 'gitlab' ? 7 : 'me'] });
    assert.equal(result.outcome, 'ask'); assert.equal(result.reason, 'actor-changed'); assert.equal(p.state.writes, 0);
  });
}
