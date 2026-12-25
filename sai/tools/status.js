#!/usr/bin/env node

'use strict';

/**
 * status — deterministic engine for OpenSpec change status panel and bulk table.
 *
 * Replaces the prose algorithm in sai/commands/status/body.md with a pure
 * read-plus-decision-table tool that renders both the single-change panel
 * and the bulk-changes table. The panel is a pure read-plus-decision-table
 * with no judgement in it — decided here by code so no consumer re-derives
 * it from prose.
 *
 * Sub-commands:
 *   panel <name>               Render the status panel for one change.
 *   bulk                       Render the status table for all changes.
 *
 * Usage:
 *   node sai/tools/status.js panel <name> [--json] [--cwd <dir>]
 *   node sai/tools/status.js bulk [--json] [--cwd <dir>]
 *
 * Exit codes: 0 = panel/table rendered successfully; 2 = usage error, unknown
 * change (neither active nor archived), or CLI/IO failure.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync, execFile } = require('child_process');
const { readOpenspecYaml } = require('./openspec-yaml');
const usageKit = require('./usage');

// The eight sai-workflow artifacts in canonical order
const ARTIFACTS = ['proposal', 'specs', 'design', 'tasks', 'review', 'security', 'performance', 'accessibility'];
const AUDITS = ['review', 'security', 'performance', 'accessibility'];
const NOT_APPLICABLE_HEADING = '## Not Applicable';

/** Usage error / tooling failure. Carries the exit code the caller sees. */
class ToolError extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

/** A refusal: the action is not performed and nothing was mutated. */
class Refusal extends Error {
  constructor(reason, message, extra = {}) {
    super(message);
    this.reason = reason;
    this.extra = extra;
  }
}

/**
 * On Windows an npm-installed CLI is a `.cmd` shim, which `spawnSync` cannot
 * execute without a shell. The arguments are fixed literals, so the shell hop
 * introduces no quoting hazard.
 */
function run(command, args, cwd) {
  const useShell = process.platform === 'win32';
  const result = useShell
    ? spawnSync([command, ...args].join(' '), { cwd, encoding: 'utf8', windowsHide: true, shell: true })
    : spawnSync(command, args, { cwd, encoding: 'utf8', windowsHide: true });
  if (result.error && result.error.code === 'ENOENT') {
    return { available: false, status: null, stdout: '', stderr: '' };
  }
  if (result.error) return { available: false, status: null, stdout: '', stderr: result.error.message };
  return {
    available: true,
    status: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
  };
}

function pathExists(target) {
  try {
    fs.lstatSync(target);
    return true;
  } catch (err) {
    return false;
  }
}

function isDirectory(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch (err) {
    return false;
  }
}


/**
 * Detect if change is archived by checking archive directory.
 * Returns { archived: true, archiveDate: 'YYYY-MM-DD', archivePath } or { archived: false }
 */
function detectArchived(changeName, cwd) {
  try {
    const archiveDir = path.join(cwd, 'openspec', 'changes', 'archive');
    if (!isDirectory(archiveDir)) {
      return { archived: false };
    }

    const entries = fs.readdirSync(archiveDir);
    for (const entry of entries) {
      // Look for directories ending with -{changeName}
      if (entry.endsWith(`-${changeName}`)) {
        const archivePath = path.join(archiveDir, entry);
        if (isDirectory(archivePath)) {
          // Extract date from directory name
          const dateMatch = entry.match(/^(\d{4}-\d{2}-\d{2})-/);
          const archiveDate = dateMatch ? dateMatch[1] : 'unknown';
          return { archived: true, archiveDate, archivePath };
        }
      }
    }
  } catch (err) {
    // Directory error - just continue as not archived
  }
  return { archived: false };
}

/**
 * Check if file contains "## Not Applicable" heading (exact match, case-sensitive).
 * Must be "## " followed by exactly "Not Applicable" (case-sensitive).
 */
function hasNotApplicableHeading(filePath) {
  if (!pathExists(filePath)) return false;
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    // Match the exact heading: "## Not Applicable" on its own line
    return /^## Not Applicable(?:\n|$)/m.test(content);
  } catch (err) {
    return false;
  }
}

/** Whether tasks.md is a provisional plan that the plan RED has not finished (its incomplete-plan marker stands). */
function isPlanIncomplete(filePath) {
  if (!pathExists(filePath)) return false;
  try {
    return require('./file-manifest.js').isProvisional(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return false;
  }
}

/**
 * Count task progress in tasks.md: checked / total tasks
 * Returns "X/Y" or empty string if file doesn't exist or holds no checkboxes
 */
function countTaskProgress(filePath) {
  if (!pathExists(filePath)) return '';
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const checked = (content.match(/- \[x\]/g) || []).length;
    const total = (content.match(/- \[(x| )\]/g) || []).length;
    return total > 0 ? `${checked}/${total}` : '';
  } catch (err) {
    return '';
  }
}

/** The artifact's identifier in `openspec status --json`: `id` in CLI 1.13.0, `name` in earlier output. */
function artifactKey(artifact) {
  return artifact.id ?? artifact.name;
}

/**
 * Get artifact status from CLI output
 * CLI returns "done" or "ready" or "blocked"
 * We map: done -> true (present), ready/blocked -> false (absent)
 */
function getArtifactStatuses(cwd, changeName) {
  const result = run('openspec', ['status', '--change', changeName, '--json'], cwd);
  if (!result.available) {
    throw new ToolError('the `openspec` binary is not available on PATH');
  }
  if (result.status !== 0) {
    throw new ToolError(`openspec status failed: ${result.stderr || result.stdout}`);
  }

  try {
    const data = JSON.parse(result.stdout);
    const statuses = {};
    ARTIFACTS.forEach(artifact => {
      statuses[artifact] = { present: false, status: 'blocked' };
    });

    if (data.artifacts && Array.isArray(data.artifacts)) {
      for (const artifact of data.artifacts) {
        if (ARTIFACTS.includes(artifactKey(artifact))) {
          statuses[artifactKey(artifact)] = {
            present: artifact.status === 'done',
            skipped: artifact.status === 'skipped',
            status: artifact.status,
          };
        }
      }
    }
    return statuses;
  } catch (err) {
    throw new ToolError(`failed to parse openspec status JSON: ${err.message}`);
  }
}

/**
 * Specs cell: `skipped` for a change that declares skip_specs (no specs by
 * design, so nothing to approve), otherwise the 3-state present/approved cell.
 */
function specsCellFor(statuses, specsApproved) {
  if (statuses.specs.skipped) return 'skipped';
  return specsApproved ? '●' : (statuses.specs.present ? '○' : '·');
}

/**
 * Pure derivation: given gathered inputs, return panel cells and Next hint.
 * This function is independent of CLI calls and file I/O - it's purely
 * a decision table. Extracted for testability.
 *
 * Input parameters:
 *   statuses: artifact status map from CLI (artifact.name -> {present, status})
 *   openspecYaml: parsed .openspec.yaml result (null if absent)
 *   auditNotApplicableFlags: map of audit name -> boolean (true if has "## Not Applicable")
 *   taskProgress: tasks.md progress "X/Y" or empty string
 *
 * Returns: {cells, specsCell, implProgress, next}
 */
function derivePanelCells(statuses, openspecYaml, auditNotApplicableFlags, taskProgress, planIncomplete = false) {
  const specsApproved = openspecYaml && openspecYaml.approval_specs_approved_at ? true : false;

  // Build cells for each artifact and track audit statuses
  const cells = {};
  const auditStatus = {}; // Track which audits are satisfied
  for (const artifact of ARTIFACTS) {
    if (AUDITS.includes(artifact)) {
      if (!statuses[artifact].present) {
        cells[artifact] = '·';
        auditStatus[artifact] = false;
      } else if (auditNotApplicableFlags[artifact]) {
        cells[artifact] = 'N/A';
        auditStatus[artifact] = true;
      } else {
        cells[artifact] = '●';
        auditStatus[artifact] = true;
      }
    } else {
      cells[artifact] = statuses[artifact].present ? '●' : '·';
    }
  }

  const specsCell = specsCellFor(statuses, specsApproved);

  // Resolve Next
  const next = resolveNext(statuses, specsApproved, taskProgress, auditStatus, planIncomplete);

  return { cells, specsCell, implProgress: taskProgress, next };
}

/**
 * Resolve Next: hint based on state (Step E)
 * taskProgress is the tasks.md progress string "X/Y" or empty string
 * auditStatus is an object mapping audit name to boolean (true = satisfied)
 */
function resolveNext(statuses, specsApproved, taskProgress, auditStatus, planIncomplete = false) {
  // A skipped specs artifact is satisfied: it has no files and nothing to approve.
  if (!statuses.specs.skipped) {
    // specs absent
    if (!statuses.specs.present) {
      return '/sai-plan';
    }

    // specs present, not approved
    if (!specsApproved) {
      return '/sai-plan';
    }
  }

  // approved, design or tasks absent
  if (!statuses.design.present || !statuses.tasks.present) {
    return '/sai-plan';
  }

  // a provisional tasks.md: the plan RED has not written every step's tests yet
  if (planIncomplete) {
    return '/sai-plan';
  }

  // design + tasks present - the implement command works until every task is checked
  if (taskProgress) {
    const [checked, total] = taskProgress.split('/').map(Number);
    if (checked < total) {
      return '/sai-build';
    }
  } else {
    // tasks.md has no checkboxes - nothing is verifiably done yet
    return '/sai-build';
  }

  // audits missing (not satisfied)
  const missingAudits = [];
  for (const audit of AUDITS) {
    if (!auditStatus[audit]) {
      missingAudits.push(audit);
    }
  }

  if (missingAudits.length > 0) {
    return '/sai-deep-review';
  }

  // all audits present and satisfied (including N/A) - ready for PR/archive
  return '/to-pr';
}

/**
 * Render panel for a single change
 */
function renderPanel(cwd, changeName) {
  // Step A: Check if archived
  const archiveStatus = detectArchived(changeName, cwd);
  if (archiveStatus.archived) {
    return {
      ok: true,
      action: 'panel',
      changeName,
      archived: true,
      archivePath: archiveStatus.archivePath,
      archiveDate: archiveStatus.archiveDate,
      panel: `${changeName}\n  archived at ${archiveStatus.archivePath}\n  date: ${archiveStatus.archiveDate}\n`,
    };
  }

  // Step B: Get artifact statuses from CLI
  const statuses = getArtifactStatuses(cwd, changeName);

  // Step C: Fill the gaps and gather local file data
  const changesDir = path.join(cwd, 'openspec', 'changes', changeName);
  const openspecYaml = readOpenspecYaml(path.join(changesDir, '.openspec.yaml'));
  const implProgress = countTaskProgress(path.join(changesDir, 'tasks.md'));
  const planIncomplete = isPlanIncomplete(path.join(changesDir, 'tasks.md'));

  // Check which audits have "## Not Applicable" heading
  const auditNotApplicableFlags = {};
  for (const audit of AUDITS) {
    auditNotApplicableFlags[audit] = hasNotApplicableHeading(path.join(changesDir, `${audit}.md`));
  }

  // Pure derivation: compute all cells and Next hint
  const derived = derivePanelCells(statuses, openspecYaml, auditNotApplicableFlags, implProgress, planIncomplete);
  const cells = derived.cells;
  const specsCell = derived.specsCell;
  const next = derived.next;

  // Build panel text
  const lines = [
    changeName,
    `  proposal: ${cells.proposal}`,
    `  specs: ${specsCell}`,
    `  design: ${cells.design}`,
    `  tasks: ${cells.tasks}`,
    `  review: ${cells.review}`,
    `  security: ${cells.security}`,
    `  performance: ${cells.performance}`,
    `  accessibility: ${cells.accessibility}`,
    `  impl progress: ${implProgress}`,
    `  next: ${next}`,
  ];

  return {
    ok: true,
    action: 'panel',
    changeName,
    archived: false,
    panel: lines.join('\n'),
    cells,
    specsCell,
    implProgress,
    next,
  };
}

/**
 * Get all active change names
 */
async function getAllChangeNames(cwd) {
  const result = run('openspec', ['list', '--json'], cwd);
  if (!result.available) {
    throw new ToolError('the `openspec` binary is not available on PATH');
  }
  if (result.status !== 0) {
    throw new ToolError(`openspec list failed: ${result.stderr || result.stdout}`);
  }

  try {
    const data = JSON.parse(result.stdout);
    return (data.changes || []).map(c => c.name);
  } catch (err) {
    throw new ToolError(`failed to parse openspec list JSON: ${err.message}`);
  }
}

/**
 * Promisified execFile for openspec status calls
 */
function execFilePromise(command, args, cwd) {
  return new Promise((resolve) => {
    execFile(command, args, { cwd, encoding: 'utf8', windowsHide: true }, (error, stdout, stderr) => {
      if (error && error.code === 'ENOENT') {
        resolve({ available: false, status: null, stdout: '', stderr: '' });
      } else if (error) {
        resolve({ available: false, status: null, stdout: '', stderr: error.message });
      } else {
        resolve({ available: true, status: 0, stdout: stdout || '', stderr: stderr || '' });
      }
    });
  });
}

/**
 * Default gather function for bulk mode: gathers status data for one change.
 * Can be injected for testing. Returns a promise resolving to:
 * - On success: { data: <parsed CLI output> }
 * - On error: { error: <error message> }
 */
async function defaultGatherChangeStatus(cwd, changeName) {
  const result = await execFilePromise('openspec', ['status', '--change', changeName, '--json'], cwd);
  if (!result.available) {
    return { error: 'openspec not available' };
  }
  if (result.status !== 0) {
    return { error: 'status failed' };
  }
  try {
    return { data: JSON.parse(result.stdout) };
  } catch (err) {
    return { error: 'JSON parse failed' };
  }
}

/**
 * Render bulk table for all changes (parallelized)
 * @param {string} cwd - working directory
 * @param {Function} gatherFn - optional injectable function(cwd, changeName) => Promise<{data|error}>
 * @param {Function} listFn - optional injectable function(cwd) => Promise<string[]> for change names
 */
async function renderBulk(cwd, gatherFn, listFn) {
  const listChanges = listFn || getAllChangeNames;
  const changeNames = await listChanges(cwd);

  if (changeNames.length === 0) {
    return {
      ok: true,
      action: 'bulk',
      changes: [],
      table: '(no active changes)',
    };
  }

  // Use provided gather function or default
  const gather = gatherFn || defaultGatherChangeStatus;

  // Parallelize the status gathering for all changes
  const gatherPromises = changeNames.map(changeName =>
    gather(cwd, changeName)
      .then(result => ({ changeName, result }))
      .catch(err => ({ changeName, error: err.message }))
  );

  const gatherResults = await Promise.all(gatherPromises);

  // Parse results and combine with local file reads to build rows
  const rows = [];
  const statusMap = new Map();

  // Build map of results
  for (const { changeName, result, error } of gatherResults) {
    if (error) {
      statusMap.set(changeName, { error });
    } else if (result.error) {
      statusMap.set(changeName, { error: result.error });
    } else if (result.data) {
      statusMap.set(changeName, { data: result.data });
    }
  }

  // Now do the local file reads and build rows
  for (const changeName of changeNames) {
    const statusInfo = statusMap.get(changeName);

    if (statusInfo.error) {
      rows.push({
        change: changeName,
        error: true,
        message: statusInfo.error,
      });
      continue;
    }

    try {
      // Parse the artifacts from the parallel result
      const data = statusInfo.data;
      const statuses = {};
      ARTIFACTS.forEach(artifact => {
        statuses[artifact] = { present: false, status: 'blocked' };
      });

      if (data.artifacts && Array.isArray(data.artifacts)) {
        for (const artifact of data.artifacts) {
          if (ARTIFACTS.includes(artifactKey(artifact))) {
            statuses[artifactKey(artifact)] = {
              present: artifact.status === 'done',
              skipped: artifact.status === 'skipped',
              status: artifact.status,
            };
          }
        }
      }

      // Now do local file reads
      const changesDir = path.join(cwd, 'openspec', 'changes', changeName);
      const openspecYaml = readOpenspecYaml(path.join(changesDir, '.openspec.yaml'));
      const specsApproved = openspecYaml && openspecYaml.approval_specs_approved_at ? true : false;
      const implProgress = countTaskProgress(path.join(changesDir, 'tasks.md'));
      const planIncomplete = isPlanIncomplete(path.join(changesDir, 'tasks.md'));

      // Build cells
      const cells = {};
      const auditStatus = {};
      for (const artifact of ARTIFACTS) {
        if (AUDITS.includes(artifact)) {
          if (!statuses[artifact].present) {
            cells[artifact] = '·';
            auditStatus[artifact] = false;
          } else if (hasNotApplicableHeading(path.join(changesDir, `${artifact}.md`))) {
            cells[artifact] = 'N/A';
            auditStatus[artifact] = true;
          } else {
            cells[artifact] = '●';
            auditStatus[artifact] = true;
          }
        } else {
          cells[artifact] = statuses[artifact].present ? '●' : '·';
        }
      }

      const specsCell = specsCellFor(statuses, specsApproved);

      // Resolve Next
      const next = resolveNext(statuses, specsApproved, implProgress, auditStatus, planIncomplete);

      rows.push({
        change: changeName,
        cells,
        specsCell,
        implProgress,
        next,
      });
    } catch (err) {
      rows.push({
        change: changeName,
        error: true,
        message: err.message,
      });
    }
  }

  // Build table header
  const header = '| Change | prop | spec | dsgn | task | rev | sec | perf | a11y | Impl | Next |';
  const separator = '|--------|------|------|------|------|------|------|------|------|------|------|';

  const tableLines = [header, separator];
  for (const row of rows) {
    if (row.error) {
      tableLines.push(`| ${row.change} | ERROR | | | | | | | | | |`);
    } else {
      const line = `| ${row.change} | ${row.cells.proposal} | ${row.specsCell} | ${row.cells.design} | ${row.cells.tasks} | ${row.cells.review} | ${row.cells.security} | ${row.cells.performance} | ${row.cells.accessibility} | ${row.implProgress} | ${row.next} |`;
      tableLines.push(line);
    }
  }

  const legend = 'Legend: ● present · ○ specs present-unapproved · skipped specs declared absent (skip_specs) · · absent · N/A not-applicable audit';
  tableLines.push('');
  tableLines.push(legend);

  return {
    ok: true,
    action: 'bulk',
    changeCount: changeNames.length,
    rows,
    table: tableLines.join('\n'),
  };
}

const ST = 'node sai/tools/status.js';
const BASE = { '--json': false, '--cwd': true };

const EXIT_NOTE = 'Exit codes: 0 = rendered; 2 = usage error, unknown change, or CLI failure (stderr).';

const USAGE = {
  notes: [EXIT_NOTE],
  subcommands: {
    panel: {
      usage: [`${ST} panel <name> [--json] [--cwd <dir>]`],
      notes: [
        'Renders the status panel for one change. Print the payload\'s `panel` text.',
        'An active change reports archived: false, changeName, and the panel\'s parts: cells (one per artifact),',
        'specsCell, implProgress, and next (the next-command hint).',
        'A change found under openspec/changes/archive/ reports archived: true, archivePath, archiveDate, and a',
        '`panel` that names the archive path and date.',
        'Every payload carries ok and action. A change that is neither active nor archived fails on stderr with exit 2.',
        EXIT_NOTE,
      ],
      examples: [`${ST} panel my-change --json --cwd /path/to/project`],
      flags: BASE,
      positionals: { min: 1, max: 1, names: ['change-name'] },
    },
    bulk: {
      usage: [`${ST} bulk [--json] [--cwd <dir>]`],
      notes: [
        'Renders the status table for all active changes. Print the payload\'s `table` text.',
        'With active changes the payload carries ok, action, changeCount, rows, and table; each row holds change,',
        'cells, specsCell, implProgress, and next, or change, error: true, and message when that change could not be read.',
        'No active change gives only ok, action, changes: [], and table: "(no active changes)".',
        'Exit codes: 0 = rendered; 2 = usage error or CLI failure (stderr).',
      ],
      examples: [`${ST} bulk --json --cwd /path/to/project`],
      flags: BASE,
    },
  },
};
function usage() {
  return usageKit.render(USAGE);
}

function parseArgs(argv) {
  const opts = {
    command: null, positional: [], json: false, cwd: null, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--cwd') opts.cwd = argv[++i];
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) return { error: `unknown flag: ${arg}` };
    else if (opts.command === null) opts.command = arg;
    else opts.positional.push(arg);
  }
  return { opts };
}

function renderText(payload) {
  if (payload.ok === false) {
    return `error: ${payload.message}`;
  }
  if (payload.action === 'panel') {
    return payload.panel;
  }
  if (payload.action === 'bulk') {
    return payload.table;
  }
  return JSON.stringify(payload);
}

function render(payload, json) {
  process.stdout.write(json ? `${JSON.stringify(payload, null, 2)}\n` : `${renderText(payload)}\n`);
}

async function main(argv) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const parsed = parseArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n${usage()}\n`);
    return 2;
  }
  const { opts } = parsed;
  if (opts.help || opts.command === null) {
    process.stdout.write(`${usage()}\n`);
    return opts.help ? 0 : 2;
  }

  const cwd = opts.cwd ? path.resolve(opts.cwd) : process.cwd();
  if (!pathExists(cwd)) {
    process.stderr.write(`working directory not found: ${cwd}\n`);
    return 2;
  }

  try {
    let payload;
    switch (opts.command) {
      case 'panel':
        if (!opts.positional[0]) {
          throw new ToolError('panel requires a change name');
        }
        payload = renderPanel(cwd, opts.positional[0]);
        break;
      case 'bulk':
        payload = await renderBulk(cwd);
        break;
      default:
        process.stderr.write(`unknown sub-command: ${opts.command}\n${usage()}\n`);
        return 2;
    }
    render(payload, opts.json);
    return payload.ok ? 0 : 1;
  } catch (err) {
    if (err instanceof Refusal) {
      render({
        ok: false, action: opts.command, refused: true, reason: err.reason, message: err.message, ...err.extra,
      }, opts.json);
      return 1;
    }
    if (err instanceof ToolError) {
      process.stderr.write(`${err.message}\n`);
      return err.code;
    }
    process.stderr.write(`${err.message}\n`);
    return 2;
  }
}

// Execute when run directly
if (require.main === module) {
  (async () => {
    try {
      const code = await main(process.argv.slice(2));
      process.exit(code);
    } catch (err) {
      process.stderr.write(`${err.message}\n`);
      process.exit(2);
    }
  })();
}

module.exports = { USAGE, renderPanel, renderBulk, parseArgs, detectArchived, hasNotApplicableHeading, countTaskProgress, derivePanelCells };
