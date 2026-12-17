'use strict';

// merge-close — closes a `/sai-merge` run: emits `close` with the outcome, then, only
// for a completed run, removes the run's own directories (the run directory of
// `start`, the directory of each recorded simulation file, and each recorded report
// directory with its `.retired` copy); a stopped or escalated run keeps them, and its
// run directory gets the `closed.txt` marker (the outcome), so merge-open never resumes
// it. It removes no other directory of the SAI temp root, and a failed removal or
// marker write is residue, never a failed close. The session is closed last.

const fs = require('node:fs');
const path = require('node:path');
const { CLOSED_MARKER } = require('./merge-open.js');

function closeMerge({ outcome, harness, run, tempRoot, transfer, emit, closeSession }) {
  emit({ kind: 'close', outcome });
  const removed = []; const retained = []; const residue = [];
  const runDirs = [run.dir, ...new Set((run.simulations || []).map(file => path.dirname(file)))].filter(Boolean);
  const reportDirs = [...new Set(run.report_dirs || [])];
  if (outcome === 'completed') {
    for (const directory of runDirs) {
      try {
        if (fs.existsSync(directory)) { tempRoot.removeInside(harness, directory); removed.push(directory); }
      } catch (error) { residue.push({ path: directory, error: error.message }); }
    }
    for (const directory of reportDirs) {
      try {
        const result = transfer.close(directory);
        if (result.removed) removed.push(directory);
        if (result.removed_retired) removed.push(`${directory}${transfer.RETIRED_SUFFIX}`);
      } catch (error) { residue.push({ path: directory, error: error.message }); }
    }
  } else {
    for (const directory of [...runDirs, ...reportDirs]) if (fs.existsSync(directory)) retained.push(directory);
    if (run.dir && fs.existsSync(run.dir)) {
      try { fs.writeFileSync(path.join(run.dir, CLOSED_MARKER), `${outcome}\n`, { mode: 0o600 }); } catch (error) { residue.push({ path: path.join(run.dir, CLOSED_MARKER), error: error.message }); }
    }
  }
  let sessionClosed = false;
  try { sessionClosed = closeSession(); } catch (error) { residue.push({ path: 'session', error: error.message }); }
  return { outcome, cleanup: { removed, retained, residue }, session_closed: sessionClosed };
}

module.exports = { closeMerge };
