'use strict';

// Covers the copy of the sandbox kits into a project by `setup` (bin/sandbox-kits.js): the first
// copy, the per-kit question, the non-interactive result, the protection of the person's files,
// and the path checks that skip links and folders in the place of files.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const childProcess = require('node:child_process');

const { copySandboxKits, PUBLISHED_ROOT } = require('../bin/sandbox-kits.js');
const { main } = require('../bin/setup.js');

const isWindows = process.platform === 'win32';
const posixOnly = { skip: isWindows && 'symbolic links are not created on Windows runners' };

const KITS = ['claude', 'opencode', 'both'];

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// A published sandboxes/ tree that the test controls, so each case names its own files.
function makePublished(files) {
  const root = tempDir('sai-published-kits-');
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

function makeProject() {
  return tempDir('sai-kit-project-');
}

function fakeReadline(answer = 'n') {
  const asked = [];
  return {
    asked,
    question(text, callback) {
      asked.push(text);
      callback(answer);
    },
  };
}

function captureLog() {
  const lines = [];
  const original = console.log;
  console.log = (...parts) => lines.push(parts.join(' '));
  return { lines, restore: () => { console.log = original; } };
}

function read(...parts) {
  return fs.readFileSync(path.join(...parts), 'utf8');
}

function cleanup(...dirs) {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
}

test('a fresh project receives every file of every published kit without a question', async () => {
  const project = makeProject();
  const rl = fakeReadline();
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: rl, interactive: true });
    assert.deepEqual(rl.asked, [], 'a copy into an empty project asks nothing');
    for (const kit of KITS) {
      for (const file of fs.readdirSync(path.join(PUBLISHED_ROOT, kit))) {
        assert.equal(
          read(project, 'sandboxes', kit, file),
          read(PUBLISHED_ROOT, kit, file),
          `${kit}/${file} is copied unchanged`,
        );
      }
    }
  } finally {
    log.restore();
    cleanup(project);
  }
});

test('a second run over identical kits asks nothing and changes nothing', async () => {
  const project = makeProject();
  const rl = fakeReadline();
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true });
    await copySandboxKits({ projectPath: project, readline: rl, interactive: true });
    assert.deepEqual(rl.asked, []);
  } finally {
    log.restore();
    cleanup(project);
  }
});

test('a differing kit is kept when the answer is no, and its missing files wait for a yes (E8, E10)', async () => {
  const published = makePublished({
    'claude/claude.yaml': 'published\n',
    'claude/claude.dockerfile': 'FROM base\n',
    'opencode/opencode.yaml': 'other\n',
  });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  const log = captureLog();
  try {
    const rl = fakeReadline('');
    await copySandboxKits({ projectPath: project, readline: rl, interactive: true, publishedRoot: published });
    assert.equal(rl.asked.length, 1, 'one question for the differing kit');
    assert.match(rl.asked[0], /Overwrite sandboxes\/claude .*\(y\/N\)/);
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n', 'default answer keeps the local file');
    assert.equal(fs.existsSync(path.join(project, 'sandboxes', 'claude', 'claude.dockerfile')), false);
    assert.equal(read(project, 'sandboxes', 'opencode', 'opencode.yaml'), 'other\n', 'identical-or-missing kit is copied');
    assert.ok(log.lines.some(line => line.includes('claude.yaml')), 'the differing file is named');
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('a yes overwrites the differing kit and adds its missing files', async () => {
  const published = makePublished({
    'claude/claude.yaml': 'published\n',
    'claude/claude.dockerfile': 'FROM base\n',
  });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline('yes'), interactive: true, publishedRoot: published });
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.yaml'), 'published\n');
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.dockerfile'), 'FROM base\n');
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('a differing kit is kept without a terminal and the run finishes (E11)', async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n' });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  const rl = fakeReadline('y');
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: rl, interactive: false, publishedRoot: published });
    assert.deepEqual(rl.asked, [], 'no question without a terminal');
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('files the person added and other folders under sandboxes/ are not touched (E12)', async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n' });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.mkdirSync(path.join(project, 'sandboxes', 'notes'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'mine.md'), 'mine\n');
  fs.writeFileSync(path.join(project, 'sandboxes', 'notes', 'todo.md'), 'todo\n');
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true, publishedRoot: published });
    assert.equal(read(project, 'sandboxes', 'claude', 'mine.md'), 'mine\n');
    assert.equal(read(project, 'sandboxes', 'notes', 'todo.md'), 'todo\n');
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.yaml'), 'published\n');
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('a file in the place of the sandboxes folder skips the copy with a notice and finishes', async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n' });
  const project = makeProject();
  fs.writeFileSync(path.join(project, 'sandboxes'), 'not a folder\n');
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true, publishedRoot: published });
    assert.equal(read(project, 'sandboxes'), 'not a folder\n', 'the file is left alone');
    assert.ok(log.lines.some(line => /^Skipped sandboxes\/:/.test(line)));
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('a folder in the place of a kit file is skipped and the other files still arrive (I10)', async () => {
  const published = makePublished({
    'claude/claude.yaml': 'published\n',
    'claude/claude.dockerfile': 'FROM base\n',
  });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), { recursive: true });
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true, publishedRoot: published });
    assert.ok(fs.statSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml')).isDirectory());
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.dockerfile'), 'FROM base\n');
    assert.ok(log.lines.some(line => line.includes('claude.yaml')), 'the skipped path is named');
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('a symbolic link in a kit folder is skipped with a notice and its target is untouched (E13)', posixOnly, async () => {
  const published = makePublished({
    'claude/claude.yaml': 'published\n',
    'claude/claude.dockerfile': 'FROM base\n',
  });
  const project = makeProject();
  const outside = tempDir('sai-kit-outside-');
  fs.writeFileSync(path.join(outside, 'target.txt'), 'outside\n');
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.symlinkSync(path.join(outside, 'target.txt'), path.join(project, 'sandboxes', 'claude', 'claude.yaml'));
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true, publishedRoot: published });
    assert.equal(read(outside, 'target.txt'), 'outside\n', 'the link target is not written');
    assert.ok(fs.lstatSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml')).isSymbolicLink());
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.dockerfile'), 'FROM base\n');
  } finally {
    log.restore();
    cleanup(project, published, outside);
  }
});

// Runs `fn` with extra environment variables, which the git child process of the copy inherits.
async function withEnv(values, fn) {
  const saved = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  try {
    await fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('the differences go from the project copy to the published file, also with an external diff tool (E10, E11, I4)', async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n', 'claude/new.md': 'new\n' });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'mine.md'), 'mine\n');
  const log = captureLog();
  try {
    await withEnv({ GIT_EXTERNAL_DIFF: 'true' }, () => copySandboxKits({
      projectPath: project, readline: fakeReadline(), interactive: false, publishedRoot: published,
    }));
    const output = log.lines.join('\n');
    assert.match(output, /^-local$/m);
    assert.match(output, /^\+published$/m);
    assert.match(output, /a yes adds: new\.md/, 'the missing file is listed');
    assert.doesNotMatch(output, /mine/, 'a file the person added is not shown as a deletion');
  } finally {
    log.restore();
    cleanup(project, published);
  }
});

test('the differing files are listed when git cannot run (I4)', async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n' });
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  const originalSpawn = childProcess.spawnSync;
  childProcess.spawnSync = () => ({ status: null, stdout: null, stderr: null, error: new Error('ENOENT') });
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: false, publishedRoot: published });
    assert.ok(log.lines.some(line => /differs: claude\.yaml/.test(line)));
  } finally {
    childProcess.spawnSync = originalSpawn;
    log.restore();
    cleanup(project, published);
  }
});

test('a link in the place of a kit folder skips that kit and the other kits still arrive (I10)', posixOnly, async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n', 'opencode/opencode.yaml': 'other\n' });
  const project = makeProject();
  const outside = tempDir('sai-kit-outside-');
  fs.mkdirSync(path.join(project, 'sandboxes'));
  fs.symlinkSync(outside, path.join(project, 'sandboxes', 'claude'));
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true, publishedRoot: published });
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing is written through the link');
    assert.equal(read(project, 'sandboxes', 'opencode', 'opencode.yaml'), 'other\n');
    assert.ok(log.lines.some(line => /^Skipped sandboxes\/claude:/.test(line)));
  } finally {
    log.restore();
    cleanup(project, published, outside);
  }
});

test('a link in the place of the sandboxes folder skips the whole copy (I10)', posixOnly, async () => {
  const published = makePublished({ 'claude/claude.yaml': 'published\n' });
  const project = makeProject();
  const outside = tempDir('sai-kit-outside-');
  fs.symlinkSync(outside, path.join(project, 'sandboxes'));
  const log = captureLog();
  try {
    await copySandboxKits({ projectPath: project, readline: fakeReadline(), interactive: true, publishedRoot: published });
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing is written through the link');
    assert.ok(log.lines.some(line => /^Skipped sandboxes\/:/.test(line)));
  } finally {
    log.restore();
    cleanup(project, published, outside);
  }
});

test('the published package includes the sandbox kits (E15)', () => {
  const { files } = JSON.parse(read(__dirname, '..', 'package.json'));
  assert.ok(files.includes('sandboxes'));
});

for (const { title, isTTY, questions, expected } of [
  {
    title: 'setup finishes successfully with no terminal and keeps a differing kit (E11, I6)',
    isTTY: false,
    questions: 0,
    expected: 'local\n',
  },
  {
    title: 'setup asks in a terminal through its own readline and overwrites on a yes (E10, I6)',
    isTTY: true,
    questions: 1,
    expected: read(PUBLISHED_ROOT, 'claude', 'claude.yaml'),
  },
]) test(title, async (t) => {
  const project = makeProject();
  fs.mkdirSync(path.join(project, 'openspec'));
  fs.writeFileSync(path.join(project, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
  fs.mkdirSync(path.join(project, 'sandboxes', 'claude'), { recursive: true });
  fs.writeFileSync(path.join(project, 'sandboxes', 'claude', 'claude.yaml'), 'local\n');
  const originalSpawn = childProcess.spawnSync;
  childProcess.spawnSync = (cmd, args) => {
    const line = Array.isArray(args) ? `${cmd} ${args.join(' ')}` : String(cmd);
    if (line.startsWith('openspec --version')) return { status: 0, stdout: '', stderr: '', error: null };
    return { status: 1, stdout: '', stderr: '', error: null };
  };
  const log = captureLog();
  const rl = fakeReadline('y');
  t.after(() => { childProcess.spawnSync = originalSpawn; });
  try {
    const outcome = await main({
      argv: ['node', 'bin/setup.js', project],
      createReadline: () => ({ ...rl, close() {} }),
      postSetupMenu: async () => ({ status: 'skipped' }),
      isTTY,
    });
    assert.equal(outcome, 'success');
    assert.equal(rl.asked.length, questions, 'the kit question needs a terminal');
    assert.equal(read(project, 'sandboxes', 'claude', 'claude.yaml'), expected);
  } finally {
    log.restore();
    cleanup(project);
  }
});
