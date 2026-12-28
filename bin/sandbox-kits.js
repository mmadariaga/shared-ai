'use strict';

// Copies the sandbox kits of the published package into a project's sandboxes/ folder, so that
// `sbx run ./sandboxes/<kit>` works from the project root. `setup` calls it with its readline.
// The copy stays outside the install manifest, like the OpenSpec schema copy, so `doctor` reports
// no drift for it.

const fs = require('fs');
const path = require('path');
const childProcess = require('child_process');

const PUBLISHED_ROOT = path.join(__dirname, '..', 'sandboxes');

function kindOf(target) {
  try {
    const stat = fs.lstatSync(target);
    if (stat.isDirectory()) return 'directory';
    if (stat.isFile()) return 'file';
    return 'other';
  } catch (error) {
    if (error.code === 'ENOENT') return 'missing';
    if (error.code === 'ENOTDIR') return 'other';
    throw error;
  }
}

function listFiles(root, relDir = '') {
  const files = [];
  for (const entry of fs.readdirSync(path.join(root, relDir), { withFileTypes: true })) {
    const rel = path.join(relDir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(root, rel));
    else if (entry.isFile()) files.push(rel);
  }
  return files.sort();
}

// The first folder above `rel` inside the kit that exists but is not a plain folder, or null.
function blockingAncestor(kitDir, rel) {
  let current = kitDir;
  for (const part of rel.split(path.sep).slice(0, -1)) {
    current = path.join(current, part);
    const kind = kindOf(current);
    if (kind === 'missing') return null;
    if (kind !== 'directory') return current;
  }
  return null;
}

function planKit(kitDir, srcDir, files) {
  const plan = { missing: [], differing: [], blocked: new Set() };
  for (const rel of files) {
    const blocker = blockingAncestor(kitDir, rel);
    if (blocker) {
      plan.blocked.add(blocker);
      continue;
    }
    const dest = path.join(kitDir, rel);
    const kind = kindOf(dest);
    if (kind === 'missing') {
      plan.missing.push(rel);
    } else if (kind === 'file') {
      if (!fs.readFileSync(dest).equals(fs.readFileSync(path.join(srcDir, rel)))) plan.differing.push(rel);
    } else {
      plan.blocked.add(dest);
    }
  }
  return plan;
}

function copyFiles(srcDir, kitDir, rels) {
  for (const rel of rels) {
    const dest = path.join(kitDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(srcDir, rel), dest);
  }
}

function ask(readline, question) {
  return new Promise(resolve => readline.question(question, resolve));
}

// One published file at a time, from the project copy to the published file. The pager is off
// because the readline of `setup` is open, and external diff tools are off so that the person's
// git configuration cannot hide the differences. Exit status 1 means that the files differ.
function showDifferences(kit, srcDir, kitDir, plan) {
  console.log(`sandboxes/${kit} differs from the published kit. Differences (project copy to published):`);
  for (const rel of plan.differing) {
    const result = childProcess.spawnSync('git', [
      '--no-pager', 'diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--',
      path.join(kitDir, rel), path.join(srcDir, rel),
    ], {
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, GIT_PAGER: 'cat', PAGER: 'cat' },
    });
    if (result.status === 1 && result.stdout) console.log(result.stdout.replace(/\n$/, ''));
    else console.log(`  differs: ${rel}`);
  }
  for (const rel of plan.missing) console.log(`  a yes adds: ${rel}`);
}

async function copyKit({ kit, publishedRoot, destRoot, readline, interactive }) {
  const srcDir = path.join(publishedRoot, kit);
  const kitDir = path.join(destRoot, kit);
  const kind = kindOf(kitDir);
  if (kind === 'other' || kind === 'file') {
    console.log(`Skipped sandboxes/${kit}: ${kitDir} is not a folder, so the kit was not copied.`);
    return;
  }
  if (kind === 'missing') fs.mkdirSync(kitDir);

  const plan = planKit(kitDir, srcDir, listFiles(srcDir));
  for (const blocked of plan.blocked) {
    console.log(`Skipped ${blocked}: not a plain file or folder, so the kit copy does not touch it.`);
  }

  if (plan.differing.length === 0) {
    copyFiles(srcDir, kitDir, plan.missing);
    return;
  }

  showDifferences(kit, srcDir, kitDir, plan);
  if (!interactive) {
    console.log(`Kept sandboxes/${kit}. Run setup in a terminal to review and overwrite it.`);
    return;
  }
  const answer = await ask(readline, `Overwrite sandboxes/${kit} with the published kit? (y/N) `);
  if (['y', 'yes'].includes(answer.trim().toLowerCase())) {
    copyFiles(srcDir, kitDir, [...plan.differing, ...plan.missing]);
    console.log(`Overwrote sandboxes/${kit}.`);
  } else {
    console.log(`Kept sandboxes/${kit}.`);
  }
}

async function copySandboxKits({ projectPath, readline, interactive = false, publishedRoot = PUBLISHED_ROOT }) {
  const destRoot = path.join(projectPath, 'sandboxes');
  const rootKind = kindOf(destRoot);
  if (rootKind === 'other' || rootKind === 'file') {
    console.log(`Skipped sandboxes/: ${destRoot} is not a folder, so no sandbox kit was copied.`);
    return;
  }
  if (rootKind === 'missing') fs.mkdirSync(destRoot);

  const kits = fs.readdirSync(publishedRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort();
  for (const kit of kits) {
    await copyKit({ kit, publishedRoot, destRoot, readline, interactive });
  }
}

module.exports = { copySandboxKits, PUBLISHED_ROOT };
