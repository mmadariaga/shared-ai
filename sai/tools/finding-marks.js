#!/usr/bin/env node

'use strict';

// finding-marks — the finding states of the run's reports and the check of the exclusion marks an Assessment pass
// wrote. The states and marks are those of sai/policies/finding-state.md: a finding heading (`####` in review.md,
// `###` in an audit report, under a `## … Findings` section) leads with its identifier (C, H, M, L, I, or Q followed
// by a number); ` (FIXED)` or ` (EXCLUDED: <reason>)` at the end of the heading line is its mark; a Q finding is a
// Question and is never fixable.
//
// `list` reads. `verify` compares each report with its content preserved by `plan-git.js snapshot --preserve-file`
// before the pass, and accepts only an exclusion mark appended to a fixable, unmarked finding that exactly one
// finding of the expert's report names with that reason; `--repair` rewrites a report as it was before the pass plus
// the accepted marks.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const usageKit = require('./usage');

const FM = 'node sai/tools/finding-marks.js';
const { SNAPSHOT_FILE } = require('./plan-git');
const SEVERITY = { C: 'Critical', H: 'High', M: 'Medium', L: 'Low', I: 'Informational', Q: 'Question' };
const EXCLUDED = ' (EXCLUDED: ';
const FIXED = ' (FIXED)';

const USAGE = {
  subcommands: {
    list: {
      usage: [`${FM} list --report <path>... [--json] [--cwd <dir>]`],
      notes: [
        'Lists every finding of the named reports (repository-relative paths, in the order given), each with its source-qualified id '
          + '(<report name>:<identifier>, for example review:C1 or security:H2), identifier, severity, title, heading line, and state: '
          + 'question (a Q finding), fixed, excluded (with its reason), or open.',
        'counts: fixable (every finding that is not a Question), open (fixable with no mark), fixed, excluded, and questions. '
          + 'A missing report is an IO error.',
      ],
      examples: [`${FM} list --report openspec/changes/my-change/review.md --report openspec/changes/my-change/security.md --json --cwd /path/to/project`],
      flags: { '--report': true, '--json': false, '--cwd': true },
      required: ['--report'],
      positionals: { max: 0 },
    },
    verify: {
      usage: [`${FM} verify --build-dir <dir> --snapshot <token> --findings-file <file> --report <path>... [--repair] [--json] [--cwd <dir>]`],
      notes: [
        'Takes the token of the plan-git.js snapshot --build-dir … --preserve-file <reports> taken before the Assessment pass, and the '
          + 'expert\'s accepted report (a JSON object with findings, or a JSON array of findings): each finding names one exclusion by its '
          + 'source-qualified identifier and carries the reason as correction.',
        'Accepts only " (EXCLUDED: <reason>)" appended to the heading of a fixable finding that carried no mark before the pass and that '
          + 'exactly one expert finding names with that reason. Each other difference is a violation: other-edit, question-marked, '
          + 'marked-finding (a mark on a finding that already had one), unnamed-mark, unknown-finding, names-question, '
          + 'names-marked-finding, named-twice, named-without-mark, or not-preserved.',
        '--repair rewrites each report with a violation as it was before the pass plus its accepted marks. Prints '
          + '{ok, verdict: clean|violations|repaired, reports: [{report, accepted, violations, repaired}], violations}. Exit 0 when clean, '
          + '1 on violations (repaired or not), 2 on a usage or IO error, a missing or stale snapshot included.',
      ],
      examples: [`${FM} verify --build-dir /tmp/claude/sai/build-demo-Q1w2E3 --snapshot 0f1e2d3c4b5a6978 --findings-file /tmp/claude/sai/report-demo/expert-1.json --report openspec/changes/my-change/review.md --repair --json --cwd /path/to/project`],
      flags: { '--build-dir': true, '--snapshot': true, '--findings-file': true, '--report': true, '--repair': false, '--json': false, '--cwd': true },
      required: ['--build-dir', '--snapshot', '--findings-file', '--report'],
      positionals: { max: 0 },
    },
  },
  notes: ['Exit codes: 0 = listed or clean; 1 = violations; 2 = usage or IO error.'],
};

class ToolError extends Error {}

/** The findings of one report's text: `{ identifier, severity, title, state, reason, line, index, base }`. */
function parseFindings(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const findings = [];
  let fence = null;
  let findingsSection = false;
  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    const fenceMatch = line.match(/^\s*(```|~~~)/);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1];
      else if (fence === fenceMatch[1]) fence = null;
      return;
    }
    if (fence !== null) return;
    const h2 = line.match(/^## (.+)$/);
    if (h2) {
      findingsSection = /Findings$/.test(h2[1].trim());
      return;
    }
    const heading = line.match(/^#{3,4} (([CHMLIQ])(\d+))(?=\s|$)(.*)$/);
    if (!findingsSection || !heading) return;
    let rest = heading[4];
    let state = heading[2] === 'Q' ? 'question' : 'open';
    let reason = null;
    let base = line;
    let mark = null;
    const excluded = rest.lastIndexOf(EXCLUDED);
    if (rest.endsWith(FIXED)) {
      mark = 'fixed';
      base = line.slice(0, line.length - FIXED.length);
      rest = rest.slice(0, rest.length - FIXED.length);
    } else if (excluded !== -1 && rest.endsWith(')')) {
      mark = 'excluded';
      reason = rest.slice(excluded + EXCLUDED.length, -1).trim();
      base = line.slice(0, line.length - (rest.length - excluded));
      rest = rest.slice(0, excluded);
    }
    if (state !== 'question' && mark) state = mark;
    const title = rest.replace(/^\s*\[[A-Za-z]+\]/, '').replace(/^[\s—–:-]+/, '').trim();
    findings.push({ identifier: heading[1], severity: SEVERITY[heading[2]], title, state, reason, mark, line: index + 1, index, base });
  });
  return { lines, findings };
}

function sourceOf(report) {
  return path.basename(report).replace(/\.md$/, '');
}

function readReport(cwd, report) {
  try {
    return fs.readFileSync(path.resolve(cwd, report), 'utf8');
  } catch (error) {
    throw new ToolError(`cannot read report ${report}: ${error.message}`);
  }
}

function list({ cwd, reports }) {
  const findings = [];
  for (const report of reports) {
    const source = sourceOf(report);
    for (const finding of parseFindings(readReport(cwd, report)).findings) {
      const entry = { id: `${source}:${finding.identifier}`, report, identifier: finding.identifier, severity: finding.severity, title: finding.title, state: finding.state, line: finding.line };
      if (finding.state === 'excluded') entry.reason = finding.reason;
      findings.push(entry);
    }
  }
  const count = state => findings.filter(finding => finding.state === state).length;
  return {
    ok: true,
    findings,
    counts: { fixable: findings.length - count('question'), open: count('open'), fixed: count('fixed'), excluded: count('excluded'), questions: count('question') },
  };
}

/** The content a snapshot preserved for a path, or null when the path did not exist then. */
function preservedContent(cwd, record, report) {
  const relative = path.relative(cwd, path.resolve(cwd, report)).split(path.sep).join('/');
  if (!Object.hasOwn(record.preserved || {}, relative)) return undefined;
  const content = record.preserved[relative].content;
  if (content === null) return null;
  if (content === 'unsupported') throw new ToolError(`the snapshot preserved ${report} as a non-regular file`);
  const blob = spawnSync('git', ['cat-file', 'blob', content.split(' ')[1]], { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (blob.status !== 0) throw new ToolError(`git cat-file failed for ${report}: ${blob.stderr.trim()}`);
  return blob.stdout;
}

function readExpertFindings(file) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ToolError(`cannot read the expert findings ${file}: ${error.message}`);
  }
  const findings = Array.isArray(parsed) ? parsed : parsed && parsed.findings;
  if (!Array.isArray(findings)) throw new ToolError(`${file} holds no findings list`);
  return findings.map(finding => ({ identifier: String(finding?.identifier ?? ''), reason: String(finding?.correction ?? '').trim() }));
}

function verify({ cwd, buildDir, token, findingsFile, reports, repair }) {
  let record;
  try {
    record = JSON.parse(fs.readFileSync(path.join(buildDir, SNAPSHOT_FILE), 'utf8'));
  } catch (error) {
    throw new ToolError(`no snapshot record in ${buildDir}: ${error.message}`);
  }
  if (record.token !== token) throw new ToolError(`the snapshot ${token} is stale: the build directory holds ${record.token}`);
  const named = readExpertFindings(findingsFile);
  const violations = [];
  const results = [];
  const known = new Map();
  const before = new Map();
  for (const report of reports) {
    const original = preservedContent(cwd, record, report);
    if (original === undefined) {
      violations.push({ kind: 'not-preserved', report, detail: 'the snapshot did not preserve this report' });
      continue;
    }
    const parsed = parseFindings(original ?? '');
    before.set(report, { original, parsed });
    for (const finding of parsed.findings) known.set(`${sourceOf(report)}:${finding.identifier}`, { report, finding });
  }

  // The marks the expert's findings may justify.
  const counts = new Map();
  for (const { identifier } of named) counts.set(identifier, (counts.get(identifier) || 0) + 1);
  const wanted = new Map();
  const reported = new Set();
  for (const { identifier, reason } of named) {
    if (counts.get(identifier) > 1 && reported.has(identifier)) continue;
    reported.add(identifier);
    const target = known.get(identifier);
    if (!target) violations.push({ kind: 'unknown-finding', identifier, detail: 'no finding of the reports has this identifier' });
    else if (target.finding.state === 'question') violations.push({ kind: 'names-question', identifier, detail: 'a Question is never excluded' });
    else if (target.finding.mark) violations.push({ kind: 'names-marked-finding', identifier, detail: 'the finding already carried a mark' });
    else if (counts.get(identifier) > 1) violations.push({ kind: 'named-twice', identifier, detail: 'more than one expert finding names it' });
    else if (!reason) violations.push({ kind: 'named-without-mark', identifier, detail: 'the expert finding carries no reason' });
    else wanted.set(identifier, `${target.finding.base}${EXCLUDED}${reason})`);
  }

  for (const report of reports) {
    if (!before.has(report)) continue;
    const { original, parsed } = before.get(report);
    const source = sourceOf(report);
    const currentPath = path.resolve(cwd, report);
    const current = fs.existsSync(currentPath) ? fs.readFileSync(currentPath, 'utf8') : null;
    const currentLines = current === null ? null : current.replace(/\r\n?/g, '\n').split('\n');
    const own = [];
    const accepted = [];
    const expected = [...parsed.lines];
    for (const finding of parsed.findings) {
      const id = `${source}:${finding.identifier}`;
      if (!wanted.has(id)) continue;
      if (currentLines && currentLines.length === parsed.lines.length && currentLines[finding.index] === wanted.get(id)) {
        expected[finding.index] = wanted.get(id);
        accepted.push(id);
      } else {
        own.push({ kind: 'named-without-mark', identifier: id, line: finding.line, detail: 'the expert names it, but its heading carries no matching mark' });
      }
    }
    if (currentLines === null) {
      own.push({ kind: 'other-edit', detail: 'the report was deleted' });
    } else if (original === null) {
      own.push({ kind: 'other-edit', detail: 'the report did not exist before the pass' });
    } else if (currentLines.length !== parsed.lines.length) {
      own.push({ kind: 'other-edit', detail: `the report changed its line count (${parsed.lines.length} → ${currentLines.length})` });
    } else {
      const byIndex = new Map(parsed.findings.map(finding => [finding.index, finding]));
      currentLines.forEach((line, index) => {
        if (line === expected[index]) return;
        const finding = byIndex.get(index);
        const marked = finding && line.startsWith(`${parsed.lines[index]}${EXCLUDED}`) && line.endsWith(')');
        const identifier = finding ? `${source}:${finding.identifier}` : undefined;
        if (marked && finding.state === 'question') own.push({ kind: 'question-marked', identifier, line: index + 1, detail: 'a Question never carries the excluded mark' });
        else if (marked && finding.mark) own.push({ kind: 'marked-finding', identifier, line: index + 1, detail: 'the finding already carried a mark' });
        else if (marked) own.push({ kind: 'unnamed-mark', identifier, line: index + 1, detail: 'no expert finding names this mark with this reason' });
        else own.push({ kind: 'other-edit', identifier, line: index + 1, detail: 'only an exclusion mark may change a report' });
      });
    }
    let repaired = false;
    if (repair && original !== null && (currentLines === null || currentLines.join('\n') !== expected.join('\n'))) {
      // Keep the line endings the report had before the pass.
      fs.writeFileSync(currentPath, expected.join(/\r\n/.test(original) ? '\r\n' : '\n'));
      repaired = true;
    }
    for (const violation of own) violations.push({ ...violation, report });
    results.push({ report, accepted, violations: own, repaired });
  }
  const repairedAny = results.some(result => result.repaired);
  const verdict = violations.length === 0 ? 'clean' : repairedAny ? 'repaired' : 'violations';
  return { ok: violations.length === 0, verdict, reports: results, violations };
}

/** The repeated --report values, in the order given. */
function reportsOf(argv) {
  const reports = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--report') reports.push(argv[i + 1]);
    else if (argv[i].startsWith('--report=')) reports.push(argv[i].slice('--report='.length));
  }
  return reports;
}

function text(result) {
  if (result.findings) {
    return result.findings.map(finding => `${finding.id} ${finding.severity} ${finding.state}${finding.reason ? ` (${finding.reason})` : ''}: ${finding.title}`)
      .concat(`fixable=${result.counts.fixable} open=${result.counts.open} fixed=${result.counts.fixed} excluded=${result.counts.excluded} questions=${result.counts.questions}`)
      .join('\n');
  }
  return [`verdict: ${result.verdict}`, ...result.violations.map(violation => `${violation.kind}${violation.identifier ? ` ${violation.identifier}` : ''}${violation.report ? ` in ${violation.report}` : ''}${violation.line ? `:${violation.line}` : ''}: ${violation.detail}`)].join('\n');
}

function main(argv, { stdout = process.stdout, stderr = process.stderr } = {}) {
  const guarded = usageKit.handle(USAGE, argv, { stdout, stderr });
  if (guarded !== null) return guarded;
  const { subcommand, options } = usageKit.parse(USAGE, argv);
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const reports = reportsOf(argv);
  let result;
  try {
    if (subcommand === 'list') {
      result = list({ cwd, reports });
    } else {
      if (!path.isAbsolute(options['build-dir'])) throw new ToolError('--build-dir must be an absolute path');
      result = verify({ cwd, buildDir: options['build-dir'], token: options.snapshot, findingsFile: path.resolve(cwd, options['findings-file']), reports, repair: options.repair === true });
    }
  } catch (error) {
    if (!(error instanceof ToolError)) throw error;
    stderr.write(`${usageKit.error(USAGE, subcommand, error.message)}\n`);
    return 2;
  }
  stdout.write(options.json ? `${JSON.stringify(result, null, 2)}\n` : `${text(result)}\n`);
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, list, verify, parseFindings, USAGE };
