'use strict';

// E8, I2: no live git-tracked file names the expert review worker by its old
// name. The old names are built from their parts so this guard does not match
// itself.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const OLD_BINDING_NAME = ['adversarial', 'expert', 'review', 'worker'].join('-');
const OLD_NAMES = [`sai-${OLD_BINDING_NAME}`, OLD_BINDING_NAME];

// Archived and historical records keep the old name (E2, I2).
const EXCLUDED_PREFIXES = [
  'openspec/changes/archive/',
  'docs/adr/archive/',
  'openspec/changes/rename-sai-expert-worker/',
];
const EXCLUDED_FILES = new Set([
  'docs/adr/0242-adversarial-expert-review-pinned-routed-worker.md',
  'docs/adr/0250-install-the-expert-review-worker-from-a-self-contained-prompt.md',
]);

// Until the change is archived, the capability specs its delta renames still
// hold the old name; the archive syncs the delta and the check then covers them.
const pendingDelta = path.join(repoRoot, 'openspec/changes/rename-sai-expert-worker/specs');
if (fs.existsSync(pendingDelta)) {
  for (const capability of fs.readdirSync(pendingDelta)) EXCLUDED_FILES.add(`openspec/specs/${capability}/spec.md`);
}

// The manifest retirements name the retired files under the old name so that
// setup can remove them (I3); they retire the name rather than use it.
function liveText(relative, text) {
  if (relative !== 'sai/install-manifest.json') return text;
  const manifest = JSON.parse(text);
  delete manifest.retirements;
  return JSON.stringify(manifest);
}

test('no live tracked file names the expert review worker by its old name', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .filter(relative => !EXCLUDED_FILES.has(relative) && !EXCLUDED_PREFIXES.some(prefix => relative.startsWith(prefix)));
  const offenders = [];
  for (const relative of tracked) {
    const absolute = path.join(repoRoot, relative);
    let stat;
    try { stat = fs.lstatSync(absolute); } catch { continue; }
    if (!stat.isFile()) continue;
    const name = OLD_NAMES.find(old => relative.includes(old) || liveText(relative, fs.readFileSync(absolute, 'utf8')).includes(old));
    if (name) offenders.push(`${relative}: ${name}`);
  }
  assert.deepEqual(offenders, []);
});
