'use strict';

// Each changed help states the information an agent otherwise had to read from source (issue 882).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const planGit = require('../sai/tools/plan-git.js');
const { classifyReference } = require('../sai/tools/issue-precheck.js');

const ROOT = path.join(__dirname, '..');
const tool = name => path.join(ROOT, 'sai', 'tools', name);
const help = (name, args) => spawnSync(process.execPath, [tool(name), ...args], { cwd: ROOT, encoding: 'utf8' });

test('check-delta-headers help states that RENAMED is skipped and what the skip causes', () => {
  const result = help('check-delta-headers.js', ['--help']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /RENAMED is skipped/);
  assert.match(result.stdout, /MODIFIED_MISSING/);
});

test('every plan-git subcommand that takes --paths-file states the path-file rule', () => {
  const takers = Object.entries(planGit.USAGE.subcommands).filter(([, spec]) => spec.flags && spec.flags['--paths-file']);
  assert.deepEqual(takers.map(([name]) => name).sort(), ['baseline', 'checkpoint', 'finalize', 'restore', 'scope', 'snapshot']);
  for (const [name, spec] of takers) {
    const notes = spec.notes.join(' ');
    assert.match(notes, /Path files such as --paths-file hold one repository-relative path per line; blank lines are skipped/, name);
    assert.match(notes, /A directory stands for everything beneath it, except in restore and in --changes-file/, name);
  }
});

test('plan-git baseline help says what its --paths-file is for', () => {
  const notes = planGit.USAGE.subcommands.baseline.notes.join(' ');
  assert.match(notes, /--paths-file and --plan-path name the plan paths of the run/);
  assert.match(notes, /Naming a path here does not protect it/);
});

test('a directory in --paths-file stands for its files in every subcommand but restore, and not in --changes-file', () => {
  for (const mode of ['plan', 'build']) {
    // native: expands the Windows 8.3 short names of the temp directory, as Git reports long paths.
    const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sai-path-file-rule-')));
    try {
      const repo = path.join(base, 'repo');
      const run = path.join(base, 'run');
      fs.mkdirSync(path.join(repo, 'd'), { recursive: true });
      fs.mkdirSync(run);
      const git = (...args) => {
        const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        return result.stdout.trim();
      };
      const write = (file, text) => { fs.writeFileSync(file, text); return file; };
      git('init', '-q');
      git('config', 'user.name', 'Path file test');
      git('config', 'user.email', 'path-file@example.com');
      write(path.join(repo, 'd', 'old.txt'), 'one\n');
      write(path.join(repo, 'd', 'dirty.txt'), 'one\n');
      git('add', '.');
      git('commit', '-qm', 'base');
      const head = git('rev-parse', 'HEAD');
      write(path.join(repo, 'd', 'dirty.txt'), 'edited before the run\n');
      const directory = write(path.join(run, 'directory.txt'), 'd\n');
      const files = write(path.join(run, 'files.txt'), 'd/new.txt\n\nd/old.txt\n');
      const build = mode === 'build';
      if (build) write(path.join(run, 'baseline-dirty.txt'), ' M d/dirty.txt\n');
      else {
        write(path.join(run, 'base.txt'), head);
        write(path.join(run, 'worktree.txt'), repo);
      }
      const call = (subcommand, ...args) => {
        const result = help('plan-git.js', [subcommand, build ? '--build-dir' : '--run-dir', run, ...args, '--json', '--cwd', repo]);
        assert.notEqual(result.stdout, '', result.stderr);
        return JSON.parse(result.stdout);
      };
      const expected = ['d/new.txt', 'd/old.txt'];

      // Plan: the directory given to baseline serves the later calls, which name no path; only the dirty file is protected.
      const baseline = call('baseline', ...(build ? ['--base', head] : ['--paths-file', directory]));
      assert.deepEqual(baseline.protected, ['d/dirty.txt'], mode);
      const named = build ? ['--paths-file', directory] : [];
      const { snapshot } = call('snapshot', ...(build ? ['--preserve-file', files] : []));
      write(path.join(repo, 'd', 'old.txt'), 'two\n');
      write(path.join(repo, 'd', 'new.txt'), 'new\n');

      const scope = call('scope', '--snapshot', snapshot, ...named, '--changes-file', files);
      assert.equal(scope.verdict, 'clean', mode);
      assert.deepEqual(scope.in_scope, expected, mode);
      assert.deepEqual(call('scope', '--snapshot', snapshot, ...named, '--changes-file', directory).unverified, ['d'], mode);
      if (build) {
        assert.equal(call('restore', '--snapshot', snapshot, '--paths-file', directory).reason, 'restore-uncertain');
        assert.equal(call('snapshot', '--candidate', '--paths-file', directory).verdict, 'recorded');
      }
      assert.deepEqual(call('checkpoint', ...named, '--message', 'chore: checkpoint').paths, expected, mode);
      assert.deepEqual(call('finalize', ...named, '--message', 'chore: final').paths, expected, mode);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  }
});

test('issue-import plan help states which texts are references and that a missing or unchecked one refuses', () => {
  const result = help('issue-import.js', ['plan', '--help']);
  assert.equal(result.status, 0, result.stderr);
  const notes = JSON.parse(result.stdout).notes.join(' ');
  assert.match(notes, /References are the backticked paths, path:line, and symbols/);
  assert.match(notes, /the paths and symbols the Creates: line of the Change section declares are not references/);
  assert.match(notes, /missing or unchecked reference refuses the import/);
});

test('issue-import explore help states that explore checks no reference itself', () => {
  const result = help('issue-import.js', ['explore', '--help']);
  assert.equal(result.status, 0, result.stderr);
  const notes = JSON.parse(result.stdout).notes.join(' ');
  assert.match(notes, /explore checks no reference itself/);
  assert.match(notes, /References are the backticked paths/);
});

test('the examples of the issue-import reference note are classified as the note says', () => {
  const notes = JSON.parse(help('issue-import.js', ['plan', '--help']).stdout).notes.join(' ');
  const kinds = { 'package.json': 'path', fooBar: 'symbol', API: 'symbol', '/sai-plan': null, '/zone/pantry': null, explore: null };
  for (const [token, kind] of Object.entries(kinds)) {
    assert.ok(notes.includes(`(${token})`), token);
    assert.equal(classifyReference(token, ROOT)?.kind ?? null, kind, token);
  }
});
