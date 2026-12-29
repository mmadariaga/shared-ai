#!/usr/bin/env node

'use strict';

/**
 * issue-precheck — the deterministic, informative check of the references an
 * issue cites against the working tree.
 *
 * `/sai-explore`'s issue intake runs it before the work/drift round of a mature
 * issue. It reuses the section parser of `change-document.js`: every backticked
 * reference of a section body is classified as a path, a `path:line`, or a
 * symbol.
 *
 *   - a path must exist under `--cwd`; a path with a slash that does not exist
 *     from the root is an abbreviated path, matched by whole-segment suffix
 *     among the tracked files and directories (`orders/application` matches
 *     `web/src/features/orders/application`): one match is reported as
 *     `resolved`, several as `candidates`, and each is still `missing`;
 *   - a `path:line` (or `path:start-end`) must exist and its last line must
 *     fall inside the file;
 *   - a symbol is checked for existence only, as an exact word
 *     (`git grep -w -F -l` in `--cwd`); a dotted `Class.Method` is found by
 *     its exact form, or by a declaration of `Class` with `Method` as a word
 *     in the same file from that line on;
 *   - a bare filename, or an abbreviated path, that git cannot locate, because
 *     git cannot list the tracked files, is counted in `unchecked`, never in
 *     `missing`;
 *   - a reference the `Creates:` line of `## Change` declares is not checked,
 *     because the change creates it: a declared path also covers its
 *     `path:line` references and its bare filename, and a declared symbol its
 *     dotted members. `## Change` itself holds no checked reference.
 *
 * The tool informs and each caller decides: `missing` lists what was not found,
 * and the exit code stays 0 whether or not anything is missing (E7). A symbol
 * the change proposes does not exist yet, so the document declares it in
 * `Creates:`. `/sai-explore` warns about `unchecked` references and resolves
 * missing paths from matches or context before asking; the unattended `/sai-plan` import
 * (`issue-import.js plan`) refuses on either, because no drift check follows it. Commands, options, URLs, placeholders, globs, and plain prose
 * words are not references and are not checked; a dotted or underscored or
 * mixed-case identifier is. A token that starts with a slash is a reference only
 * when its first segment exists at the filesystem root of the `--cwd` volume:
 * a web route such as /zone/pantry is not checked, a machine path such as /tmp/x
 * is. A bare slash and a slash word (one segment of letters, digits, and hyphens,
 * such as /sai-plan or /tmp) are never checked. A reference that leads outside
 * `--cwd` (absolute, or climbing with `..`) is not read: the issue text is
 * untrusted, so it is reported missing from the project, and only the existence of
 * the first segment of a slash-leading token is looked up outside `--cwd`. When `git` cannot search the tree, the
 * symbols, bare filenames and abbreviated paths it could not examine are counted in `unchecked`,
 * never in `checked` or `missing`, so an absent symbol check is never read as "every reference
 * was found".
 *
 * Usage:
 *   node sai/tools/issue-precheck.js check --input-file <path> --cwd <project-root>
 *
 * It prints one JSON object `{checked, unchecked, missing}`: `checked` is the
 * number of distinct references examined, `unchecked` the number of distinct
 * symbols, bare filenames, and abbreviated paths git could not search, and each
 * `missing` entry is `{kind, ref, section}`, once per reference and section,
 * with `kind` `path`, `path-line`, or `symbol` and `section` the heading the
 * reference appears in. An abbreviated path adds `resolved` (its one full
 * reference) or `candidates` (the full references of several matches).
 * Exit codes: 0 = the check ran, whatever it found; 2 = usage or I/O error.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const inputReader = require('./input-reader');
const usageKit = require('./usage');
const { issueToMarkdown, parseIssueSections, readIssue } = require('./change-document');

const BACKTICK = /`([^`\n]+)`/g;
const PATH_LINE = /^(.+?):(\d+)(?:-(\d+)|:\d+)?$/;
const FILE_EXTENSION = /\.(?:[cm]?js|[cm]?ts|tsx|jsx|json|jsonc|ya?ml|md|mdx|txt|sh|ps1|css|s[ac]ss|less|html?|vue|svelte|astro|py|rb|go|rs|java|kt|php|cs|swift|sql|xml|toml|ini|lock|env)$/i;
const SLASH_COMMAND = /^\/[a-z][a-z0-9-]*$/i;
const SESSION_ID = /^ses_[A-Za-z0-9]+$/;
const SYMBOL = /^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$/;

/** The backticked references of an issue, each with the section heading it appears in. */
function extractReferences(text) {
  const parsed = parseIssueSections(issueToMarkdown(text), { lenient: true });
  const references = [];
  for (const section of parsed.sections) {
    // `## Change` holds metadata: its `Creates:` line names what does not exist yet, and its other values are not references.
    if (section.heading === 'Change') continue;
    section.body.forEach((raw, index) => {
      if (section.fenced[index]) return;
      for (const match of raw.matchAll(BACKTICK)) references.push({ token: match[1].trim(), section: section.heading });
    });
  }
  return references;
}

/** The first segment of a slash-leading path: `/zone` in `/zone/pantry`, the whole token when it has no second slash. */
function firstSegment(base) {
  const next = base.indexOf('/', 1);
  return next === -1 ? base : base.slice(0, next);
}

/**
 * Whether a slash-leading path is a reference: its first segment must exist at
 * the filesystem root of the volume that holds `cwd`. An empty first segment
 * (a bare slash, or `//`) is never a reference.
 */
function isRootedReference(base, cwd) {
  const name = firstSegment(base).slice(1);
  if (name === '') return false;
  return fs.existsSync(path.join(path.parse(path.resolve(cwd)).root, name));
}

/** The kind and shape of one backticked token, or null when it is not a reference. */
function classifyReference(token, cwd) {
  if (token === '' || /\s/.test(token)) return null;
  if (/^(?:https?|ftp):\/\//i.test(token)) return null;
  if (/[<>*{}]/.test(token)) return null;
  if (token.startsWith('-')) return null;
  if (SESSION_ID.test(token)) return null;
  const line = PATH_LINE.exec(token);
  const base = line ? line[1] : token;
  if (base.startsWith('/') && !isRootedReference(base, cwd)) return null;
  if (base.includes('/') || FILE_EXTENSION.test(base)) {
    if (SLASH_COMMAND.test(base)) return null;
    return { kind: line ? 'path-line' : 'path', ref: token, file: base, line: line ? Number(line[2]) : null, endLine: line && line[3] ? Number(line[3]) : null };
  }
  if (!SYMBOL.test(token)) return null;
  const distinctive = token.includes('_') || token.includes('.') || /[a-z][A-Z]/.test(token) || /^[A-Z]{2,}/.test(token);
  return distinctive ? { kind: 'symbol', ref: token } : null;
}

/** Whether `target` is `root` or lies below it, compared lexically. */
function isInside(root, target) {
  const relative = path.relative(root, target);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

// Check the nearest existing ancestor too: a missing leaf may sit under an
// external directory link. Fail closed on broken links and unreadable targets.
function insideWorkingTree(root, target) {
  try {
    const realRoot = fs.realpathSync(root);
    for (let current = target; current !== root; current = path.dirname(current)) {
      try {
        fs.lstatSync(current);
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') continue;
        throw error;
      }
      return isInside(realRoot, fs.realpathSync(current));
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * The tracked files of `cwd`, read once per run: `null` when git cannot list
 * them (no git, or not a repository).
 */
function trackedFiles(context) {
  if (context.tracked === undefined) {
    const listed = spawnSync('git', ['-C', context.cwd, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    context.tracked = listed.error || listed.status !== 0 ? null : listed.stdout.split('\0').filter((entry) => entry !== '');
  }
  return context.tracked;
}

/** The verdict of a path or path-line reference whose target is `target`: `found` or `missing`. */
function targetVerdict(target, entry) {
  if (entry.kind === 'path') return 'found';
  let lineCount;
  try {
    if (!fs.statSync(target).isFile()) return 'missing';
    const text = fs.readFileSync(target, 'utf8');
    if (entry.file.includes('/') && (!text || (entry.endLine ?? entry.line) < entry.line)) return 'missing';
    lineCount = text.replace(/\n$/, '').split('\n').length;
  } catch {
    return 'missing';
  }
  return entry.line >= 1 && (entry.endLine ?? entry.line) <= lineCount ? 'found' : 'missing';
}

/** The tracked files and their directories, as posix paths: `null` when git cannot list them. */
function trackedLocations(context) {
  if (context.locations === undefined) {
    const tracked = trackedFiles(context);
    if (tracked === null) {
      context.locations = null;
    } else {
      const locations = new Set();
      for (const file of tracked) {
        for (let location = file; location !== '.' && location !== ''; location = path.posix.dirname(location)) locations.add(location);
      }
      context.locations = [...locations].sort();
    }
  }
  return context.locations;
}

/** Strips a leading `./` and a trailing slash, so `./features/orders/` names `features/orders`. */
function normalizedAbbreviation(file) {
  return file.replace(/^(?:\.\/)+/, '').replace(/\/+$/, '');
}

/**
 * The tracked locations (files or directories) that end with the abbreviated
 * path by whole segments and exist in the working tree (E1), or `null` when
 * git cannot list the tree.
 */
function abbreviatedMatches(context, file) {
  const locations = trackedLocations(context);
  if (locations === null) return null;
  const suffix = `/${normalizedAbbreviation(file)}`;
  const root = path.resolve(context.cwd);
  return locations.filter((location) => {
    if (!location.endsWith(suffix)) return false;
    const target = path.join(root, location);
    return fs.existsSync(target) && insideWorkingTree(root, target);
  });
}

/**
 * The verdict of a path or path-line reference under `cwd`: `{verdict}` with
 * `verdict` `found`, `missing`, or `unchecked`. A path as written is read
 * directly. An abbreviated path (with a slash, not found from the root) is
 * matched by whole-segment suffix among the tracked locations: a unique match
 * gives `resolved` only if any cited line exists. Multiple paths give
 * `candidates` retaining the original line for validation after selection. A bare
 * filename is found through the tracked files. When git cannot list the tracked
 * files, an unmatched reference is `unchecked`, never `missing`. A path that
 * leads outside `cwd` is `missing` and never read.
 */
function pathVerdict(context, entry) {
  const root = path.resolve(context.cwd);
  const direct = path.resolve(root, entry.file);
  if (!isInside(root, direct)) return { verdict: 'missing' };
  if (entry.file.includes('/') && !insideWorkingTree(root, direct)) return { verdict: 'missing' };
  if (fs.existsSync(direct)) return { verdict: targetVerdict(direct, entry) };
  if (entry.file.includes('/')) return abbreviatedVerdict(context, entry);
  const tracked = trackedFiles(context);
  if (tracked === null) return { verdict: 'unchecked' };
  const match = tracked.find((tracked) => path.posix.basename(tracked) === entry.file);
  if (match === undefined) return { verdict: 'missing' };
  return { verdict: targetVerdict(path.join(root, match), entry) };
}

function abbreviatedVerdict(context, entry) {
  const matches = abbreviatedMatches(context, entry.file);
  if (matches === null) return { verdict: 'unchecked' };
  const rest = entry.ref.slice(entry.file.length);
  // A stale line number cannot disambiguate two different paths.
  if (matches.length > 1) return { verdict: 'missing', candidates: matches.map((location) => `${location}${rest}`) };
  if (!matches.length || targetVerdict(path.join(context.cwd, matches[0]), entry) !== 'found') return { verdict: 'missing' };
  return { verdict: 'missing', resolved: `${matches[0]}${rest}` };
}

const DECLARATION_KEYWORDS = 'class|interface|struct|def|function|type';
const IDENTIFIER_BOUNDARY = '[^A-Za-z0-9_$]';

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whether the word occurs in `text` as an exact identifier. */
function containsWord(text, word) {
  return new RegExp(`(^|${IDENTIFIER_BOUNDARY})${escapeRegExp(word)}(${IDENTIFIER_BOUNDARY}|$)`).test(text);
}

/**
 * The E4 rule for `Class.Method`: the tree holds a declaration of `Class` (a
 * `class`, `interface`, `struct`, `def`, `function`, or `type` followed by the
 * name), and `Method` appears as an exact word in that same file from the
 * declaration line on. Returns true, false, or null when git cannot search.
 */
function declaredMemberExists(cwd, owner, member) {
  const declaration = `(^|${IDENTIFIER_BOUNDARY})(${DECLARATION_KEYWORDS})[[:space:]]+${escapeRegExp(owner)}(${IDENTIFIER_BOUNDARY}|$)`;
  const search = spawnSync('git', ['-C', cwd, 'grep', '-n', '-z', '-E', '-e', declaration, '--'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (search.error || (search.status !== 0 && search.status !== 1)) return null;
  if (search.status === 1) return false;
  const declarations = new Map();
  for (const line of search.stdout.split('\n')) {
    const hit = /^([^\0]*)\0(\d+)\0/.exec(line);
    if (hit === null) continue;
    if (!declarations.has(hit[1])) declarations.set(hit[1], []);
    declarations.get(hit[1]).push(Number(hit[2]));
  }
  for (const [file, lines] of declarations) {
    let sourceLines;
    try {
      sourceLines = fs.readFileSync(path.join(cwd, file), 'utf8').split('\n');
    } catch {
      continue;
    }
    const start = Math.min(...lines) - 1;
    if (sourceLines.slice(start).some((text) => containsWord(text, member))) return true;
  }
  return false;
}

/**
 * Whether the symbol is findable: true, false, or null when git cannot search
 * the tree. A dotted name is first searched as the exact form; a `Class.Method`
 * name is also found through the E4 declaration rule. Whole words are matched
 * with `-w`, which does not apply to a dotted name.
 */
function symbolExists(cwd, symbol) {
  const flags = symbol.includes('.') ? ['grep', '-q', '-F'] : ['grep', '-q', '-w', '-F'];
  const result = spawnSync('git', ['-C', cwd, ...flags, '--', symbol], { encoding: 'utf8' });
  if (result.error || (result.status !== 0 && result.status !== 1)) return null;
  if (result.status === 0) return true;
  const parts = symbol.split('.');
  if (parts.length !== 2) return false;
  return declaredMemberExists(cwd, parts[0], parts[1]);
}

/**
 * The informative precheck of one issue: `{checked, unchecked, missing}`.
 * Each distinct reference is examined once; a reference that is missing is
 * listed once per section it appears in.
 */
/** Strips a leading `./`, so `./src/a.js` and `src/a.js` name one path. */
function plainPath(value) {
  return value.replace(/^(?:\.\/)+/, '');
}

/**
 * The test for the references the change declares it creates (`Creates:` of `## Change`), which do not exist yet by
 * design. A declared path also covers its `path:line` references and its bare filename; a declared symbol also covers
 * its dotted members (`NewThing` covers `NewThing.run`).
 */
function declaredCreations(text) {
  const created = readIssue(text).change.creates.map(plainPath);
  const paths = new Set(created);
  const createdPaths = new Set(created.map(normalizedAbbreviation));
  const names = new Set(created.filter((ref) => ref.includes('/')).map((ref) => path.posix.basename(ref)));
  return (entry) => {
    if (entry.kind === 'symbol') return paths.has(entry.ref) || paths.has(entry.ref.split('.')[0]);
    const file = plainPath(entry.file);
    if (entry.file.includes('/') && createdPaths.has(normalizedAbbreviation(file))) return true;
    return paths.has(plainPath(entry.ref)) || paths.has(file) || (!file.includes('/') && names.has(file));
  };
}

function checkIssue(text, { cwd }) {
  const context = { cwd };
  const verdicts = new Map();
  const listed = new Set();
  const missing = [];
  let checked = 0;
  let unchecked = 0;
  let symbolsCheckable = true;
  const declared = declaredCreations(text);
  for (const reference of extractReferences(text)) {
    const entry = classifyReference(reference.token, cwd);
    if (!entry || declared(entry)) continue;
    const key = `${entry.kind}\0${entry.ref}`;
    if (!verdicts.has(key)) {
      let outcome;
      if (entry.kind === 'symbol') {
        const found = symbolsCheckable ? symbolExists(cwd, entry.ref) : null;
        if (found === null) symbolsCheckable = false;
        outcome = { verdict: found === null ? 'unchecked' : (found ? 'found' : 'missing') };
      } else {
        outcome = pathVerdict(context, entry);
      }
      verdicts.set(key, outcome);
      if (outcome.verdict === 'unchecked') unchecked += 1;
      else checked += 1;
    }
    const outcome = verdicts.get(key);
    if (outcome.verdict !== 'missing') continue;
    const where = `${key}\0${reference.section}`;
    if (listed.has(where)) continue;
    listed.add(where);
    const item = { kind: entry.kind, ref: entry.ref, section: reference.section };
    if (outcome.resolved !== undefined) item.resolved = outcome.resolved;
    if (outcome.candidates !== undefined) item.candidates = outcome.candidates;
    missing.push(item);
  }
  return { checked, unchecked, missing };
}

const IP = 'node sai/tools/issue-precheck.js';

const USAGE = {
  subcommands: {
    check: {
      usage: [`${IP} check --input-file <path> --cwd <project-root>`],
      notes: [
        'Checks every backticked path, path:line, and symbol of an issue against the working tree.',
        'It informs and never decides: it exits 0 whether or not references are missing, and 2 only on a usage or I/O error.',
        'It prints {checked, unchecked, missing}: checked is the number of distinct references examined; unchecked counts the symbols, bare filenames, and abbreviated paths git',
        '  could not search (never counted as missing); each missing entry is {kind: path|path-line|symbol, ref, section}, once per reference and section.',
        '  An abbreviated path (a slash, not found from the root) matched by whole-segment suffix adds resolved (one match) or candidates (several), and stays missing.',
        '  A path:line gets resolved only if the line exists. Candidates retain the citation for validation after the path is chosen.',
        '  A token that starts with a slash is checked only when its first segment exists at the filesystem root of the --cwd volume:',
        '  a web route such as /zone/pantry is not checked, a machine path such as /tmp/x is, and a bare slash or a slash word (one segment of letters, digits, and hyphens, such as /sai-plan or /tmp) is never checked.',
        '  A path outside --cwd (climbing with .., or slash-leading and checked by this rule) is reported missing and never read; only the first segment of a slash-leading token is looked up outside --cwd.',
        'Creates: the references the "Creates:" line of "## Change" declares (comma-separated backticked references, such as `src/banner.js`, `BannerView`)',
        '  are skipped, because the change creates them: a declared path also covers its path:line references, its ./ form, and its bare filename; a',
        '  declared symbol covers its dotted members (`BannerView` covers `BannerView.render`); a declared reference is skipped even after it comes to',
        '  exist. An absent line declares nothing; a line with an item that is not backticked fails change-document.js check (INVALID_CREATES) and',
        '  declares nothing. "## Change" itself holds no checked reference.',
      ],
      examples: [`${IP} check --input-file issue.md --cwd .`],
      content: [{
        invocation: `${IP} check --input-file issue.md --cwd .`,
        text: '# Show the greeting in a banner\n\n## Scope\n\n- The banner renders through `sai/tools/usage.js` into the new `src/banner.js`.\n\n## Change\n\n- Change name: greeting-banner\n- Creates: `src/banner.js`\n',
      }],
      flags: { '--input-file': true, '--cwd': true, '--json': false },
      required: ['--input-file', '--cwd'],
    },
  },
};

function usage() {
  return usageKit.render(USAGE);
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const { options } = usageKit.parse(USAGE, argv);
  const inputFile = typeof options['input-file'] === 'string' ? options['input-file'] : null;
  const cwd = typeof options.cwd === 'string' ? options.cwd : null;
  if (inputFile === null || cwd === null) {
    process.stderr.write(`check requires --input-file and --cwd\n${usage()}\n`);
    return 2;
  }
  try {
    if (!fs.statSync(cwd).isDirectory()) throw new Error(`--cwd is not a directory: ${cwd}`);
    const result = checkIssue(inputReader.readInputFile(inputFile), { cwd });
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
}

module.exports = { checkIssue, extractReferences, classifyReference, main, USAGE };

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
