'use strict';

// `receive` summarizes an accepted report above PAYLOAD_THRESHOLD, and `field` reads one omitted field, in parts when large.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOL = path.join(__dirname, '..', 'sai', 'tools', 'subagent-reports.js');
const transfer = require(TOOL);
const { PAYLOAD_THRESHOLD } = transfer;

function cli(args) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
  return { status: result.status, json: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
}

function withDir(body) {
  const { dir } = transfer.open('claude');
  try {
    return body(dir);
  } finally {
    transfer.close(dir);
  }
}

function bigFiles(count) {
  return Array.from({ length: count }, (_, i) => `src/module-${String(i).padStart(4, '0')}/file-${i}.js`);
}

function completed(changed_files) {
  return JSON.stringify({ status: 'completed', summary: 'The work is done.', changed_files, test_command: 'node --test', notes: 'None.' });
}

test('an accepted report at or below the threshold is printed whole, with no summary', () => {
  withDir(dir => {
    fs.writeFileSync(path.join(dir, 'implement-1.json'), completed(['src/a.js']));
    const out = transfer.receive(dir, 'implement-1.json', { command: 'implement' });
    assert.equal(out.ok, true);
    assert.equal(out.validation.summarized, undefined);
    assert.deepEqual(out.validation.payload.changed_files, ['src/a.js']);
    assert.equal(out.validation.payload.test_command, 'node --test');
  });
});

test('an accepted report above the threshold keeps status and summary and lists each other field with its size and read call', () => {
  withDir(dir => {
    const changed = bigFiles(400);
    fs.writeFileSync(path.join(dir, 'implement-1.json'), completed(changed));
    const out = cli(['receive', '--dir', dir, '--path', 'implement-1.json', '--command', 'implement']);
    assert.equal(out.status, 0);
    assert.equal(out.json.outcome, 'accepted');
    assert.equal(out.json.kind, 'terminal');
    assert.deepEqual(out.json.validation.payload, { status: 'completed', summary: 'The work is done.' });
    const { summarized } = out.json.validation;
    assert.equal(summarized.threshold, PAYLOAD_THRESHOLD);
    assert.ok(summarized.size > PAYLOAD_THRESHOLD);
    const names = summarized.omitted.map(item => item.field);
    assert.deepEqual(names, ['changed_files', 'test_command', 'notes']);
    const changedEntry = summarized.omitted[0];
    assert.equal(changedEntry.size, JSON.stringify(changed).length);
    assert.match(changedEntry.read, /field --dir .* --path .*implement-1\.json' --command implement --name changed_files$/);
  });
});

test('read and next run outside the tools checkout and preserve literal report paths', () => {
  withDir(dir => {
    const name = "worker's $HOME.json";
    fs.writeFileSync(path.join(dir, name), completed(bigFiles(400)));
    const out = transfer.receive(dir, name, { command: 'implement' });
    const run = call => {
      const result = spawnSync('sh', ['-c', call], { cwd: dir, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    const first = run(out.validation.summarized.omitted[0].read);
    assert.equal(first.part, 1);
    assert.equal(run(first.next).part, 2);
  });
});

test('a needs_input report keeps its question and options whole even when the rest is summarized', () => {
  withDir(dir => {
    const options = [{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }];
    const report = JSON.stringify({ status: 'needs_input', summary: 'Pick one.', question: 'Proceed?', options, changed_files: bigFiles(400), notes: 'None.' });
    fs.writeFileSync(path.join(dir, 'implement-1.json'), report);
    const out = transfer.receive(dir, 'implement-1.json', { command: 'implement' });
    assert.equal(out.ok, true);
    assert.deepEqual(out.validation.payload, { status: 'needs_input', summary: 'Pick one.', question: 'Proceed?', options });
    assert.ok(out.validation.summarized.omitted.some(item => item.field === 'changed_files'));
  });
});

test('an invalid report above the threshold returns every validation error and no summary', () => {
  withDir(dir => {
    const bad = JSON.parse(completed(bigFiles(400)));
    bad.bogus = 'x'.repeat(PAYLOAD_THRESHOLD);
    fs.writeFileSync(path.join(dir, 'implement-1.json'), JSON.stringify(bad));
    const out = transfer.receive(dir, 'implement-1.json', { command: 'implement' });
    assert.equal(out.ok, false);
    assert.equal(out.outcome, 'report-invalid');
    assert.equal(out.validation.summarized, undefined);
    assert.ok(out.validation.errors.length >= 1);
  });
});

test('field prints a small list whole and reads a large one in parts whose texts concatenate to its JSON', () => {
  withDir(dir => {
    const changed = bigFiles(400);
    fs.writeFileSync(path.join(dir, 'implement-1.json'), completed(changed));
    const first = transfer.field(dir, 'implement-1.json', { command: 'implement', name: 'changed_files' });
    assert.equal(first.ok, true);
    assert.equal(first.encoding, 'json');
    assert.equal(first.size, JSON.stringify(changed).length);
    assert.equal(first.part, 1);
    assert.equal(first.parts, Math.ceil(first.size / PAYLOAD_THRESHOLD));
    assert.ok(first.parts > 1);
    assert.ok(first.next.includes('--part 2'));

    let text = '';
    let current = first;
    for (let part = 1; part <= current.parts; part++) {
      const piece = part === 1 ? first : transfer.field(dir, 'implement-1.json', { command: 'implement', name: 'changed_files', part });
      assert.equal(piece.ok, true);
      text += piece.text;
      if (part === current.parts) assert.equal(piece.next, null);
    }
    assert.deepEqual(JSON.parse(text), changed);
  });
});

test('field reads a text field as its characters and a small field whole', () => {
  withDir(dir => {
    fs.writeFileSync(path.join(dir, 'implement-1.json'), completed(['src/a.js']));
    const out = transfer.field(dir, 'implement-1.json', { command: 'implement', name: 'summary' });
    assert.equal(out.ok, true);
    assert.equal(out.encoding, 'text');
    assert.equal(out.text, 'The work is done.');
    assert.equal(out.parts, 1);
    assert.equal(out.next, null);
  });
});

test('field refuses a missing field, an out-of-range part, and an invalid report', () => {
  withDir(dir => {
    fs.writeFileSync(path.join(dir, 'implement-1.json'), completed(['src/a.js']));
    assert.equal(transfer.field(dir, 'implement-1.json', { command: 'implement', name: 'question' }).ok, false);
    assert.equal(transfer.field(dir, 'implement-1.json', { command: 'implement', name: 'summary', part: 2 }).ok, false);
    fs.writeFileSync(path.join(dir, 'implement-2.json'), JSON.stringify({ status: 'completed', summary: 'x', bogus: 1 }));
    const invalid = transfer.field(dir, 'implement-2.json', { command: 'implement', name: 'summary' });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.outcome, 'report-invalid');
  });
});

test('field runs from the command line, exit 0 for a read and 1 for a missing field', () => {
  withDir(dir => {
    fs.writeFileSync(path.join(dir, 'implement-1.json'), completed(['src/a.js']));
    const ok = cli(['field', '--dir', dir, '--path', 'implement-1.json', '--command', 'implement', '--name', 'changed_files']);
    assert.equal(ok.status, 0);
    assert.equal(ok.json.text, '["src/a.js"]');
    const missing = cli(['field', '--dir', dir, '--path', 'implement-1.json', '--command', 'implement', '--name', 'question']);
    assert.equal(missing.status, 1);
  });
});

test('a progress report above the threshold keeps its event and lists its step_ids with a read call', () => {
  withDir(dir => {
    const progress = { event: 'progress', step_ids: bigFiles(400), changed_files: [] };
    fs.writeFileSync(path.join(dir, 'implement-1.json'), JSON.stringify(progress));
    const out = transfer.receive(dir, 'implement-1.json', { command: 'implement' });
    assert.equal(out.kind, 'progress');
    assert.equal(out.validation.payload.event, 'progress');
    assert.ok(out.validation.summarized.omitted.some(item => item.field === 'step_ids'));
  });
});
