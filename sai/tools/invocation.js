#!/usr/bin/env node

'use strict';

// invocation — the read-only parser and classifier of the arguments of /sai-plan, /sai-build, /sai-backfill,
// /sai-direct-build, and /sai-deep-review.
//
// The caller passes its internal options, then `--`, then the apparent external arguments of the invocation, one
// argument per shell word, in their order. The backfill mode also reads the raw invocation string from
// `--input-file <path>`. The parser classifies them, validates the flags and the input, and prints
// one JSON object: `{ ok: true, ... }` (exit 0) or `{ ok: false, message }` (exit 1), where `message` is the exact
// line the command prints before it ends. It writes nothing, and a rejection is final: no caller infers an answer
// from a call that failed.

const fs = require('node:fs');
const path = require('node:path');
const changeDocument = require('./change-document');
const inputReader = require('./input-reader');
const usageKit = require('./usage');

const IM = 'node sai/tools/invocation.js';
const HASH_EXAMPLE = '9f2c0a7e4b1d3c5a6e8f0b2d4c6a8e0f1b3d5c7a9e1f3b5d7c9a1e3f5b7d9c1a';

/** The invalid-input line of /sai-plan, shared with `issue-import.js plan` for a reference that is not an issue. */
const PLAN_INVALID_INPUT = 'Cannot start /sai-plan: pass a backlog issue URL, a pasted change document, --document-file with --document-hash, or a change name.';
const BACKFILL_INVALID_INPUT = 'Cannot start /sai-backfill: pass one change document as pasted text or --document-file with --document-hash, or a change name or ordinary text for the generic backfill.';
const BACKFILL_MIXED_INPUT = 'Cannot start /sai-backfill: pass one change document source, not both pasted text and --document-file with --document-hash.';
const BACKFILL_INCOMPLETE_PAIR = 'Cannot start /sai-backfill: --document-file and --document-hash must be passed together, once each.';
const BACKFILL_LOOKUP_REFUSAL = 'Cannot start /sai-backfill: issue URLs and change lookups are not accepted as input; paste a crystallized change document or use the generic backfill.';

/** The invalid-input line of /sai-direct-build: a change name or free text is no crystallized change. */
const DIRECT_BUILD_INVALID_INPUT = 'Cannot start /sai-direct-build: pass a pasted change document, --document-file with --document-hash, or one https issue URL. '
  + 'A change name or free text is not input: crystallize the change with /sai-explore, or run /sai-build when the change is already planned.';

/** The copyable marker: an inert word that a hand-off prints, so that a copied command runs attended. */
const UNATTENDED_MARKER = '(--unattended)';
const MARKER_COMMANDS = ['plan', 'build', 'direct-build'];
const MARKER_NOTE = 'The word (--unattended), which ends a printed next-step command, is dropped before any flag or value is read, so the run stays attended '
  + 'unless --unattended is also there. The half-removed forms (--unattended and --unattended) are refused.';

const PUBLISH = { plan: ['yes', 'no', 'draft'], build: ['yes', 'no', 'draft'], 'direct-build': ['yes', 'no'] };
const EXPERT = ['no', 'auto', 'ask'];
const ARCHIVE = ['yes', 'no'];

const USAGE = {
  subcommands: {
    plan: {
      usage: [
        `${IM} plan -- <arguments...>`,
        `${IM} plan --pasted-document --change-name <name> -- <arguments...>`,
      ],
      notes: [
        'Classifies the input of /sai-plan as one form: url (one https URL), reference (one --document-file and one --document-hash, in either order; '
          + 'the file is verified and its Change name line validated), pasted (with --pasted-document: the caller passes the name it read from the document '
          + 'as --change-name, and only the options that precede the document), or name (a kebab-case change name). '
          + '--publish takes yes|no|draft (draft is yes); a bare --publish is yes, and leaves the next word as input while the input is still pending. '
          + '--expert takes no|auto|ask; a bare --expert, at the end or before another option, is auto. '
          + '--unattended asks no question: each answer resolves to its default or the run stops; it takes no --expert ask. '
          + 'Words after the primary input come back in unclassified: they belong to the user\'s feedback, which never goes through this tool. '
          + 'A --block-file or --block-hash token (bare or --flag=value) is the retired "Ready to Propose" block: it is refused before any other classification.',
        MARKER_NOTE,
        'Prints {ok:true, form, url | change_name [, document_file, hash], publish, expert, unattended, unclassified} (exit 0) or {ok:false, message} (exit 1). '
          + 'publish and expert are null when the flag is absent; unattended is false when it is. Usage errors exit 2.',
      ],
      examples: [
        `${IM} plan -- add-dark-mode --publish no`,
        `${IM} plan -- https://github.com/owner/repo/issues/7 --expert`,
        `${IM} plan -- --document-hash ${HASH_EXAMPLE} --document-file "/home/me/.sai/transfer dir/document.md" --publish`,
        `${IM} plan --pasted-document --change-name add-dark-mode -- --publish draft --expert=ask`,
      ],
      flags: { '--pasted-document': false, '--change-name': true },
      positionals: { min: 0, max: null },
    },
    build: {
      usage: [`${IM} build [--cwd <project-root>] -- [<arguments...>]`],
      notes: [
        'Takes --publish yes|no|draft (a bare --publish is yes, and leaves the next word as input while no change name was given), --expert no|auto|ask '
          + '(bare: auto, at the end or before another option), --archive yes|no (bare: yes, with the same rule as --publish), and --parent-branch <branch> out of the /sai-build arguments. '
          + '--unattended asks no question and takes no --expert ask. Any other word that starts with -- is refused as an unknown option.',
        'Accepts at most one kebab-case change name. If omitted, selects the sole non-archive change directory with tasks.md. '
          + 'Checks that the selected plan is startable. --cwd defaults to the current directory.',
        MARKER_NOTE,
        'Prints {ok:true, change_name, publish, expert, archive, unattended, parent_branch} (exit 0) or {ok:false, message} (exit 1). '
          + 'Absent flags return null. The result does not authorize publication or archive, or resolve an answer.',
      ],
      examples: [`${IM} build --cwd "/path/to/project root" -- add-dark-mode --publish draft --parent-branch main`],
      flags: { '--cwd': { once: true } },
      positionals: { min: 0, max: 0 },
    },
    'direct-build': {
      usage: [
        `${IM} direct-build -- <arguments...>`,
        `${IM} direct-build --pasted-document --change-name <name> -- <arguments...>`,
      ],
      notes: [
        'Classifies the input of /sai-direct-build with the rules of /sai-plan, as one form: url (one https URL), reference (one --document-file and one '
          + '--document-hash, in either order; the file is verified and its Change name line validated), or pasted (with --pasted-document: the caller passes '
          + 'the name it read from the document as --change-name, and only the options that precede the document). A change name, free text, and words after '
          + 'the input are refused: the command builds only a crystallized change. --publish requires yes|no. '
          + '--expert takes no|auto|ask; a bare --expert, at the end or before another option, is auto. '
          + '--unattended asks no question: each answer resolves to its flag, setting, or default, or the run stops; pass it at most once and never with --expert ask. '
          + 'A --block-file or --block-hash token (bare or --flag=value) is the retired "Ready to Propose" block: it is refused before any other classification.',
        MARKER_NOTE,
        'Prints {ok:true, form, url | change_name [, document_file, hash], publish, expert, unattended, unclassified} (exit 0) or {ok:false, message} (exit 1). '
          + 'publish and expert are null when their flags are absent; unattended is false without --unattended; unclassified is always empty.',
      ],
      examples: [
        `${IM} direct-build -- --document-file /home/me/.sai/transfer/document.md --document-hash ${HASH_EXAMPLE} --publish no --expert ask`,
        `${IM} direct-build -- https://github.com/owner/repo/issues/7 --expert`,
        `${IM} direct-build -- https://github.com/owner/repo/issues/7 --unattended`,
        `${IM} direct-build --pasted-document --change-name add-dark-mode -- --publish yes`,
      ],
      flags: { '--pasted-document': false, '--change-name': true },
      positionals: { min: 0, max: null },
    },
    backfill: {
      usage: [
        `${IM} backfill --input-file <path>`,
        `${IM} backfill -- <arguments...>`,
      ],
      notes: [
        'Classifies the /sai-backfill arguments into one form: pasted (one pasted change document: everything from its opening "# <title>" line to the end is '
          + 'the document body), reference (one complete --document-file and --document-hash pair), name (a standalone kebab-case output name for the generic '
          + 'backfill), prose (ordinary generic backfill text), or empty. Invocation options are --staged, --unstaged, --diff <sha>, and --fast-track; words '
          + 'inside a pasted document body are document text. A pasted document and a document reference are both validated with change-document.js check and '
          + 'accepted only when dispatchable. Mixed or incomplete document sources and issue or change lookup requests are refused. A --block-file or '
          + '--block-hash token (bare or --flag=value) outside the document body is the retired "Ready to Propose" block: it is refused before any other classification.',
        'Prints {ok:true, form, diff_source, diff_sha, fast_track, change_name [, document_body [, document_file, hash]]} (exit 0) or {ok:false, message} '
          + '(exit 1). diff_source is "staged", "unstaged", "diff", or null; diff_sha is the --diff value or null; fast_track is false when the flag is absent; '
          + 'change_name is null for prose and empty, the explicit name when one is given, and otherwise an accepted document\'s Change name. Usage errors exit 2.',
      ],
      examples: [
        `${IM} backfill -- --staged add-dark-mode`,
        `${IM} backfill --input-file arguments.txt`,
      ],
      content: [{ invocation: `${IM} backfill --input-file arguments.txt`, text: '--staged add-dark-mode\n' }],
      flags: { '--input-file': true },
      positionals: { min: 0, max: null },
    },
    'deep-review': {
      usage: [`${IM} deep-review [--cwd <project-root>] -- [<arguments...>]`],
      notes: [
        'Options: --full, --path <dir>, --parent-branch <branch>, --tier backend|frontend|db|queue, --runtime, --url <url>, --expert [no|auto|ask], '
          + 'and --unattended. A value option takes the next word, or its attached --option=<value> form. --expert takes the attached --expert=<value>, '
          + 'or the next word only when it is exactly no, auto or ask; otherwise it is bare, means auto, and leaves the next word in place. '
          + 'The one word left over is the change name; without one, the sole non-archive change directory with proposal.md is selected. '
          + 'The named change must have proposal.md. --cwd defaults to the current directory.',
        'Refusals, in the order found: a bad --expert value or a second --expert; an unknown option, a repeated option, a missing value, a --tier value '
          + 'outside its set, or a second leftover word; --full with --parent-branch; --unattended with an explicit --expert ask; the change name; '
          + 'proposal.md; the parent branch. A diff scope (no --full, and no --path without --parent-branch) resolves its parent branch once, '
          + 'as change-base.js does: an explicit --parent-branch must verify, else the first of the origin/HEAD default, master and main that verifies.',
        'Prints {ok:true, change_name, expert, unattended, parent_branch, url_pending, options_for:{review, security, performance, accessibility}} (exit 0) '
          + 'or {ok:false, message} (exit 1). expert is null when the flag is absent; parent_branch is null for a scope with no diff. '
          + 'Each options_for list holds the options that segment accepts, as separate words in the order written, with the resolved '
          + '--parent-branch <branch> for a diff scope (appended when it was not written); --expert and --unattended reach no list. '
          + 'url_pending is true when --runtime came without --url. Usage errors exit 2.',
      ],
      examples: [`${IM} deep-review --cwd "/path/to/project root" -- add-dark-mode --parent-branch main --tier backend --runtime --expert ask`],
      flags: { '--cwd': { once: true } },
      positionals: { min: 0, max: 0 },
    },
  },
};

class Refusal extends Error {}

function refuse(message) {
  throw new Refusal(message);
}

function isOption(token) {
  return typeof token === 'string' && token.startsWith('--');
}

function attached(token, flag) {
  return token.startsWith(`${flag}=`) ? token.slice(flag.length + 1) : null;
}

/**
 * Drops the exact marker before any other flag or value is read. Its half-removed forms are neither the marker nor the
 * flag, so they are refused with both valid forms named.
 */
function dropMarker(tokens, command) {
  if (tokens.some(token => token === '(--unattended' || token === '--unattended)')) {
    refuse(`Cannot start /sai-${command}: write the marker as ${UNATTENDED_MARKER} or the flag as --unattended; a half-removed parenthesis is neither.`);
  }
  return tokens.filter(token => token !== UNATTENDED_MARKER);
}

/**
 * Walks the external arguments: takes the flags `spec` names out and returns their values with the remaining words.
 * `pending()` says whether the input is still missing, for the bare `--publish` rule.
 */
function walk(tokens, { command, publish = null, expert = false, archive = false, unattended = false, parentBranch = false, documentFlags = false, pending }) {
  const found = { publish: null, expert: null, archive: null, unattended: false, parentBranch: null, documentFile: [], documentHash: [], words: [] };
  const seen = new Set();
  const once = (flag, message) => {
    if (seen.has(flag)) refuse(message);
    seen.add(flag);
  };
  const publishLine = publish?.length === 2
    ? `Cannot start /sai-${command}: --publish takes yes or no.`
    : `Cannot start /sai-${command}: --publish takes yes, no or draft.`;
  const expertLine = `Cannot start /sai-${command}: --expert takes no, auto or ask.`;
  const branchLine = `Cannot start /sai-${command}: --parent-branch takes one branch name.`;
  const archiveLine = `Cannot start /sai-${command}: --archive takes yes or no.`;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const next = tokens[i + 1];
    if (publish && (token === '--publish' || attached(token, '--publish') !== null)) {
      once('--publish', publishLine);
      const value = attached(token, '--publish');
      if (value !== null) {
        if (!publish.includes(value)) refuse(publishLine);
        found.publish = value;
      } else if (publish.includes(next)) {
        found.publish = next;
        i += 1;
      } else if (command !== 'direct-build' && (next === undefined || isOption(next) || pending(found))) {
        found.publish = 'yes';
      } else {
        refuse(publishLine);
      }
      continue;
    }
    if (archive && (token === '--archive' || attached(token, '--archive') !== null)) {
      once('--archive', archiveLine);
      const value = attached(token, '--archive');
      if (value !== null) {
        if (!ARCHIVE.includes(value)) refuse(archiveLine);
        found.archive = value;
      } else if (ARCHIVE.includes(next)) {
        found.archive = next;
        i += 1;
      } else if (next === undefined || isOption(next) || pending(found)) {
        found.archive = 'yes';
      } else {
        refuse(archiveLine);
      }
      continue;
    }
    if (expert && (token === '--expert' || attached(token, '--expert') !== null)) {
      once('--expert', expertLine);
      const value = attached(token, '--expert');
      if (value !== null) {
        if (!EXPERT.includes(value)) refuse(expertLine);
        found.expert = value;
      } else if (EXPERT.includes(next)) {
        found.expert = next;
        i += 1;
      } else if (next === undefined || isOption(next)) {
        found.expert = 'auto';
      } else {
        refuse(expertLine);
      }
      continue;
    }
    if (unattended && token === '--unattended') {
      once('--unattended', `Cannot start /sai-${command}: --unattended is given once.`);
      found.unattended = true;
      continue;
    }
    if (parentBranch && token === '--parent-branch') {
      once('--parent-branch', branchLine);
      if (next === undefined || isOption(next) || next.trim() === '') refuse(branchLine);
      found.parentBranch = next;
      i += 1;
      continue;
    }
    if (documentFlags) {
      const flag = ['--document-file', '--document-hash'].find(name => token === name || attached(token, name) !== null);
      if (flag) {
        let value = attached(token, flag);
        if (value === null) {
          value = next === undefined || isOption(next) ? '' : next;
          if (value !== '') i += 1;
        }
        (flag === '--document-file' ? found.documentFile : found.documentHash).push(value);
        continue;
      }
    }
    found.words.push(token);
  }
  return found;
}

/** Refuses the retired `Ready to Propose` block flags before any other classification. */
function refuseRetiredBlock(tokens, command) {
  const retired = tokens.some(token => ['--block-file', '--block-hash'].some(flag => token === flag || attached(token, flag) !== null));
  if (retired) refuse(`Cannot start /sai-${command}: ${changeDocument.RETIRED_FORMAT_DETAIL}.`
    + (command === 'direct-build' ? ' Crystallize the change with /sai-explore, or run /sai-build when the change is already planned.' : ''));
}

function documentName(text, command) {
  const { name, violations } = changeDocument.readChangeName(text);
  if (name) return name;
  const first = violations[0];
  return refuse(`Cannot start /sai-${command}: the change document needs exactly one kebab-case "Change name:" line in "## Change" (line ${first.line}: ${first.detail}).`);
}

/**
 * The one classification of the document and issue forms, shared by /sai-plan and /sai-direct-build. `invalid` is the
 * refusal line of the command; `feedback` says whether a change name and trailing words are input (/sai-plan) or not.
 */
function classifyInput(tokens, { command, pasted, changeNames, invalid, feedback }) {
  refuseRetiredBlock(tokens, command);
  const pendingInput = found => !pasted && found.words.length === 0 && !(found.documentFile.length && found.documentHash.length);
  const unattendedCommand = command === 'plan' || command === 'direct-build';
  const found = walk(tokens, { command, publish: PUBLISH[command], expert: true, unattended: unattendedCommand, documentFlags: true, pending: pendingInput });
  if (found.unattended && found.expert === 'ask') refuse(`Cannot start /sai-${command}: --unattended takes no --expert ask.`);
  const answers = { publish: found.publish === 'draft' ? 'yes' : found.publish, expert: found.expert, ...(unattendedCommand ? { unattended: found.unattended } : {}) };
  const referenced = found.documentFile.length + found.documentHash.length > 0;
  const accepted = (form, fields, rest) => {
    if (!feedback && rest.length) refuse(invalid);
    return { ok: true, form, ...fields, ...answers, unclassified: rest };
  };

  if (pasted) {
    // Only the options before the document reach this tool: a word or a second document is not an option.
    if (referenced || found.words.length) refuse(invalid);
    if (changeNames.length !== 1) refuse(`Cannot start /sai-${command}: the pasted change document needs exactly one "Change name:" line in its "## Change" section.`);
    if (!changeDocument.isChangeName(changeNames[0])) refuse(`Cannot start /sai-${command}: change name "${changeNames[0]}" must be kebab-case.`);
    return accepted('pasted', { change_name: changeNames[0] }, []);
  }

  if (referenced) {
    if (found.documentFile.length !== 1 || found.documentHash.length !== 1 || !found.documentFile[0] || !found.documentHash[0]) refuse(invalid);
    let text;
    try {
      text = changeDocument.verifyDocumentFile(found.documentFile[0], found.documentHash[0]);
    } catch (error) {
      refuse(`Cannot start /sai-${command}: the document file does not verify against --document-hash (${error.message}).`);
    }
    const name = documentName(text, command);
    return accepted('reference', { change_name: name, document_file: found.documentFile[0], hash: found.documentHash[0] }, found.words);
  }

  const [primary, ...rest] = found.words;
  if (primary === undefined) refuse(invalid);
  // A URL is never a change name: only one https URL is an issue reference, and any other URL is refused. A URL with a
  // shell metacharacter is refused too, because the import passes it on a command line.
  if (primary.includes('://')) {
    if (!/^https:\/\/[^\s'"`$\\;|&<>(){}]+$/.test(primary)) refuse(invalid);
    return accepted('url', { url: primary }, rest);
  }
  if (!feedback || !changeDocument.isChangeName(primary)) refuse(invalid);
  return accepted('name', { change_name: primary }, rest);
}

function parsePlan(tokens, input) {
  return classifyInput(tokens, { ...input, command: 'plan', invalid: PLAN_INVALID_INPUT, feedback: true });
}

function selectBuildChange(tokens, cwd) {
  if (tokens.length > 1) refuse('Cannot start /sai-build: pass at most one change name.');
  if (tokens.length === 1) return tokens[0];
  const dir = path.join(cwd, 'openspec', 'changes');
  let candidates;
  try {
    candidates = fs.readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name !== 'archive')
      .map(entry => entry.name)
      .filter(name => fs.statSync(path.join(dir, name, 'tasks.md'), { throwIfNoEntry: false })?.isFile())
      .sort();
  } catch (error) {
    if (error.code !== 'ENOENT') refuse(`Cannot start /sai-build: cannot list changes (${error.message}).`);
    candidates = [];
  }
  if (candidates.length !== 1) refuse(`Cannot start /sai-build: name the change (${candidates.join(', ') || 'none'}).`);
  return candidates[0];
}

function parseBuild(tokens, cwd) {
  const found = walk(tokens, { command: 'build', publish: PUBLISH.build, expert: true, archive: true, unattended: true, parentBranch: true, pending: state => state.words.length === 0 });
  if (found.unattended && found.expert === 'ask') refuse('Cannot start /sai-build: --unattended takes no --expert ask.');
  const unknown = found.words.find(word => word.startsWith('--'));
  if (unknown !== undefined) refuse(`Cannot start /sai-build: unknown option ${unknown}.`);
  const name = selectBuildChange(found.words, cwd);
  const entry = require('./file-manifest').checkStartable(name, cwd);
  if (!entry.ok) refuse(`${entry.named ? `Cannot start /sai-build for ${name}` : 'Cannot start /sai-build'}: ${entry.detail}`);
  return { ok: true, change_name: name, publish: found.publish, expert: found.expert, archive: found.archive, unattended: found.unattended, parent_branch: found.parentBranch };
}

function parseDirectBuild(tokens, input) {
  return classifyInput(tokens, { ...input, command: 'direct-build', invalid: DIRECT_BUILD_INVALID_INPUT, feedback: false });
}

/** Split one raw argument string into whitespace-separated words, honoring simple single and double quotes. */
function backfillWords(text) {
  const words = [];
  let current = '';
  let started = false;
  let quote = null;
  for (const ch of text) {
    if (quote !== null) {
      if (ch === quote) quote = null;
      else current += ch;
      started = true;
      continue;
    }
    if ((!started || current.endsWith('=')) && (ch === '\'' || ch === '"')) {
      quote = ch;
      started = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (started) words.push(current);
      current = '';
      started = false;
      continue;
    }
    current += ch;
    started = true;
  }
  if (started) words.push(current);
  return words;
}

/** The opening `# <title>` line of a pasted document body, or null; everything before it is the arguments header. */
function splitPastedDocument(raw) {
  let offset = 0;
  while (offset <= raw.length) {
    const newline = raw.indexOf('\n', offset);
    const end = newline === -1 ? raw.length : newline;
    const line = raw.slice(offset, end).replace(/\r$/, '');
    if (/^#(?:[ \t]|$)/.test(line)) return { header: raw.slice(0, offset), body: raw.slice(offset) };
    if (newline === -1) break;
    offset = newline + 1;
  }
  return { header: raw, body: null };
}

const KNOWN_SECTION_KEYS = new Set(changeDocument.SECTIONS.map(section => section.name.toLowerCase()));

/** Multiple generic headings alone are not a change document. */
function hasChangeDocumentShape(body) {
  const parsed = changeDocument.parseIssueSections(body);
  return parsed.titleProblem !== 'MISSING_TITLE'
    && parsed.sections.some(section => KNOWN_SECTION_KEYS.has(section.key));
}

/** The refusal detail of a document that is not dispatchable: every structural violation and pending hygiene line. */
function documentProblems(result) {
  const problems = result.violations.map(entry => `line ${entry.line}: ${entry.problem}: ${entry.detail}`);
  if (result.ok && !result.dispatchable) {
    for (const entry of result.judgment?.pending ?? []) problems.push(`line ${entry.line}: pending hygiene verdict for ${entry.clause}`);
    for (const entry of result.judgment?.violations ?? []) problems.push(`line ${entry.line}: hygiene violation for ${entry.clause}`);
    for (const entry of result.judgment?.unknown ?? []) problems.push(`line ${entry.line}: hygiene verdict for an unflagged ${entry.clause} line`);
    for (const entry of result.judgment?.invalid ?? []) problems.push(`hygiene verdict ${entry.position} is malformed`);
  }
  return problems.length ? problems.join('; ') : 'the validator reported no dispatchable verdict';
}

/** Refuse a document that change-document.js does not accept as dispatchable. */
function requireDispatchable(text, label) {
  const result = changeDocument.checkDocument(text);
  if (result.ok && result.dispatchable) return result;
  refuse(`Cannot start /sai-backfill: the ${label} is not dispatchable (${documentProblems(result)}).`);
}

const LOOKUP_WORD = /^(?:#\d+|[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#\d+)$/;

function isLookupRequest(word) {
  return word.includes('://') || LOOKUP_WORD.test(word);
}

/** Parse the backfill invocation text into options and the document or generic input. */
function parseBackfill(rawTokens, inputFile = null) {
  const tokens = rawTokens;
  let raw;
  if (inputFile !== null) {
    if (tokens.length) throw Object.assign(new Error('pass the arguments in --input-file or after --, not both'), { usage: true });
    try {
      raw = inputReader.readInputFile(inputFile);
    } catch (error) {
      if (error instanceof inputReader.InputFileError) throw Object.assign(new Error(error.message), { usage: true });
      throw error;
    }
  } else {
    raw = tokens.join('\n');
  }

  if (changeDocument.isRetiredBlockFormat(raw)) refuse(`Cannot start /sai-backfill: ${changeDocument.RETIRED_FORMAT_DETAIL}.`);

  const { header, body } = splitPastedDocument(raw);
  const words = backfillWords(header);
  const found = { staged: false, unstaged: false, diff: null, fastTrack: false, documentFiles: [], documentHashes: [], words: [] };
  let diffSeen = false;
  const setDiff = (kind, sha = null) => {
    if (diffSeen) refuse('Cannot start /sai-backfill: pass one diff source (--staged, --unstaged, or --diff <sha>).');
    diffSeen = true;
    if (kind === 'staged') found.staged = true;
    else if (kind === 'unstaged') found.unstaged = true;
    else { found.diff = sha; }
  };
  const valueOf = (token, flag, index) => {
    if (token.startsWith(`${flag}=`)) {
      const value = token.slice(flag.length + 1);
      if (value === '') refuse(`Cannot start /sai-backfill: ${flag} takes one value.`);
      return { value, next: index };
    }
    const value = words[index + 1];
    if (value === undefined || value.startsWith('--') || value === '') refuse(`Cannot start /sai-backfill: ${flag} takes one value.`);
    return { value, next: index + 1 };
  };
  for (let i = 0; i < words.length; i += 1) {
    const token = words[i];
    if (!token.startsWith('--')) {
      found.words.push(token);
      continue;
    }
    const flag = token.includes('=') ? token.slice(0, token.indexOf('=')) : token;
    if (flag === '--block-file' || flag === '--block-hash') refuse(`Cannot start /sai-backfill: ${changeDocument.RETIRED_FORMAT_DETAIL}.`);
    if (flag === '--staged' || flag === '--unstaged') {
      if (flag === '--staged' && token.includes('=')) refuse(`Cannot start /sai-backfill: ${flag} takes no value.`);
      if (flag === '--unstaged' && token.includes('=')) refuse(`Cannot start /sai-backfill: ${flag} takes no value.`);
      setDiff(flag.slice(2));
      continue;
    }
    if (flag === '--fast-track') {
      if (token.includes('=')) refuse('Cannot start /sai-backfill: --fast-track takes no value.');
      found.fastTrack = true;
      continue;
    }
    if (flag === '--diff' || flag === '--document-file' || flag === '--document-hash') {
      const got = valueOf(token, flag, i);
      i = got.next;
      if (flag === '--diff') setDiff('diff', got.value);
      else if (flag === '--document-file') found.documentFiles.push(got.value);
      else found.documentHashes.push(got.value);
      continue;
    }
    refuse(`Cannot start /sai-backfill: unknown option ${flag}.`);
  }

  const referenced = found.documentFiles.length > 0 || found.documentHashes.length > 0;
  if (referenced && body !== null) refuse(BACKFILL_MIXED_INPUT);
  const positional = found.words;
  if ((positional.length === 1 && isLookupRequest(positional[0]))
    || (positional.length === 2 && positional.some(isLookupRequest) && positional.some(word => changeDocument.isChangeName(word)))
    || positional.some(word => /^(?:https?:\/\/\S+\/(?:issues|_workitems\/edit)\/\d+)/i.test(word))) {
    refuse(BACKFILL_LOOKUP_REFUSAL);
  }

  const explicitNameOf = (label) => {
    if (found.words.length === 0) return null;
    if (found.words.length === 1 && changeDocument.isChangeName(found.words[0])) return found.words[0];
    refuse(`Cannot start /sai-backfill: ${label}`);
  };

  const diffFields = {
    diff_source: found.staged ? 'staged' : found.unstaged ? 'unstaged' : found.diff !== null ? 'diff' : null,
    diff_sha: found.diff,
    fast_track: found.fastTrack,
  };

  if (referenced) {
    if (found.documentFiles.length !== 1 || found.documentHashes.length !== 1) refuse(BACKFILL_INCOMPLETE_PAIR);
    const explicitName = explicitNameOf('pass --document-file and --document-hash alone, with at most one explicit change name.');
    let text;
    try {
      text = changeDocument.verifyDocumentFile(found.documentFiles[0], found.documentHashes[0]);
    } catch (error) {
      refuse(`Cannot start /sai-backfill: the document file does not verify against --document-hash (${error.message}).`);
    }
    const checked = requireDispatchable(text, 'change document');
    return {
      ok: true,
      form: 'reference',
      ...diffFields,
      change_name: explicitName ?? checked.name,
      document_file: found.documentFiles[0],
      hash: found.documentHashes[0],
      document_body: text,
    };
  }

  if (body !== null && hasChangeDocumentShape(body)) {
    const explicitName = explicitNameOf('pass one change document, at most one explicit change name, --staged, --unstaged, --diff, or --fast-track.');
    const parsed = changeDocument.parseIssueSections(body);
    if (parsed.extraTitles.length > 0) {
      refuse(`Cannot start /sai-backfill: one change document per invocation (the pasted text holds more than one document; a second "# " heading is at line ${parsed.extraTitles[0]}).`);
    }
    const checked = requireDispatchable(body, 'change document');
    return {
      ok: true,
      form: 'pasted',
      ...diffFields,
      change_name: explicitName ?? checked.name,
      document_body: body,
    };
  }

  const genericTextExists = body !== null || found.words.length > 0;
  if (found.words.length === 1 && changeDocument.isChangeName(found.words[0]) && body === null) {
    return { ok: true, form: 'name', ...diffFields, change_name: found.words[0] };
  }
  if (genericTextExists) {
    return { ok: true, form: 'prose', ...diffFields, change_name: null };
  }
  return { ok: true, form: 'empty', ...diffFields, change_name: null };
}

/** Parse one raw arguments string; the path-free entry point for tests and callers that already hold the text. */
function classifyBackfillText(raw) {
  try {
    return parseBackfill([String(raw)], null);
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }
}

const DEEP = 'Cannot start /sai-deep-review';
const DEEP_VALUE_OPTIONS = { '--path': null, '--parent-branch': null, '--tier': ['backend', 'frontend', 'db', 'queue'], '--url': null };
const DEEP_BARE_OPTIONS = ['--full', '--runtime', '--unattended'];
/** The options each segment of /sai-deep-review accepts. */
const DEEP_AUDIENCE = {
  review: ['--full', '--path', '--parent-branch'],
  security: ['--full', '--path', '--parent-branch'],
  performance: ['--full', '--path', '--tier', '--runtime', '--parent-branch'],
  accessibility: ['--full', '--path', '--runtime', '--url', '--parent-branch'],
};

function deepMalformed(token) {
  return refuse(`${DEEP}: unknown or malformed argument '${token}'. The parent branch is passed as --parent-branch <branch>.`);
}

function selectDeepReviewChange(name, cwd) {
  const dir = path.join(cwd, 'openspec', 'changes');
  const hasProposal = candidate => fs.statSync(path.join(dir, candidate, 'proposal.md'), { throwIfNoEntry: false })?.isFile() === true;
  if (name !== undefined) {
    if (!hasProposal(name)) refuse(`${DEEP} for ${name}: missing proposal.md.`);
    return name;
  }
  let candidates;
  try {
    candidates = fs.readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name !== 'archive')
      .map(entry => entry.name)
      .filter(hasProposal)
      .sort();
  } catch (error) {
    if (error.code !== 'ENOENT') refuse(`${DEEP}: cannot list changes (${error.message}).`);
    candidates = [];
  }
  if (candidates.length !== 1) refuse(`${DEEP}: name the change (${candidates.join(', ') || 'none'}).`);
  return candidates[0];
}

function parseDeepReview(tokens, cwd) {
  const expertLine = `${DEEP}: --expert takes no, auto or ask.`;
  const written = [];
  const seen = new Set();
  const words = [];
  let expert = null;
  let explicitAsk = false;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const next = tokens[i + 1];
    if (token === '--expert' || attached(token, '--expert') !== null) {
      if (expert !== null) refuse(expertLine);
      const value = attached(token, '--expert');
      if (value !== null) {
        if (!EXPERT.includes(value)) refuse(expertLine);
        expert = value;
      } else if (EXPERT.includes(next)) {
        expert = next;
        i += 1;
      } else {
        expert = 'auto';
      }
      explicitAsk = expert === 'ask';
      continue;
    }
    if (!isOption(token)) {
      if (token.trim() === '') deepMalformed(token);
      words.push(token);
      if (words.length > 1) deepMalformed(token);
      continue;
    }
    const equals = token.indexOf('=');
    const flag = equals === -1 ? token : token.slice(0, equals);
    if (Object.hasOwn(DEEP_VALUE_OPTIONS, flag)) {
      if (seen.has(flag)) deepMalformed(token);
      seen.add(flag);
      let value = equals === -1 ? next : token.slice(equals + 1);
      if (equals === -1) {
        if (value === undefined || isOption(value)) deepMalformed(token);
        i += 1;
      }
      if (value.trim() === '') deepMalformed(token);
      const allowed = DEEP_VALUE_OPTIONS[flag];
      if (allowed && !allowed.includes(value)) deepMalformed(equals === -1 ? value : token);
      written.push([flag, value]);
      continue;
    }
    if (equals === -1 && DEEP_BARE_OPTIONS.includes(flag)) {
      if (seen.has(flag)) deepMalformed(token);
      seen.add(flag);
      if (flag !== '--unattended') written.push([flag]);
      continue;
    }
    deepMalformed(token);
  }
  if (seen.has('--full') && seen.has('--parent-branch')) refuse(`${DEEP}: --full takes no --parent-branch.`);
  const unattended = seen.has('--unattended');
  if (unattended && explicitAsk) refuse(`${DEEP}: --unattended takes no --expert ask.`);
  const name = words[0];
  if (name !== undefined && (name === '.' || name === '..' || /[/\\]/.test(name))) deepMalformed(name);
  const changeName = selectDeepReviewChange(name, cwd);

  // One scope for the review, the triage, and the audits (E7): a diff scope resolves its parent branch once.
  const diffScope = !seen.has('--full') && !(seen.has('--path') && !seen.has('--parent-branch'));
  let parentBranch = null;
  if (diffScope) {
    const given = written.find(([flag]) => flag === '--parent-branch')?.[1];
    let resolved;
    try {
      resolved = require('./change-base').resolveParentBranch(cwd, given);
    } catch (error) {
      refuse(`${DEEP}: cannot resolve the parent branch (${error.message}).`);
    }
    if (!resolved.parent_branch) {
      refuse(given
        ? `${DEEP}: --parent-branch ${given} does not verify as a commit.`
        : `${DEEP}: no parent branch verifies (tried ${resolved.candidates.join(', ')}).`);
    }
    parentBranch = resolved.parent_branch;
    if (!given) written.push(['--parent-branch', parentBranch]);
  }
  const optionsFor = {};
  for (const [segment, accepted] of Object.entries(DEEP_AUDIENCE)) {
    optionsFor[segment] = written.filter(([flag]) => accepted.includes(flag)).flat();
  }
  return {
    ok: true,
    change_name: changeName,
    expert,
    unattended,
    parent_branch: parentBranch,
    url_pending: seen.has('--runtime') && !seen.has('--url'),
    options_for: optionsFor,
  };
}

/** Parses one call: the internal options before `--`, the external arguments after it. Throws a usage error. */
function parse(argv) {
  const separator = argv.indexOf('--');
  const internal = separator === -1 ? argv : argv.slice(0, separator);
  const external = separator === -1 ? [] : argv.slice(separator + 1);
  const { subcommand, options } = usageKit.parse(USAGE, internal);
  const changeNames = [];
  for (let i = 0; i < internal.length; i += 1) {
    if (internal[i] === '--change-name') changeNames.push(internal[i + 1]);
    else if (internal[i].startsWith('--change-name=')) changeNames.push(internal[i].slice('--change-name='.length));
  }
  const inputFile = typeof options['input-file'] === 'string' ? options['input-file'] : null;
  if (separator === -1 && !(subcommand === 'backfill' && inputFile !== null)) {
    throw Object.assign(new Error('the external arguments follow --, even when there are none'), { usage: true });
  }
  const pasted = options['pasted-document'] === true;
  if (changeNames.length && !pasted) throw Object.assign(new Error('--change-name is taken only with --pasted-document'), { usage: true });
  try {
    const words = MARKER_COMMANDS.includes(subcommand) ? dropMarker(external, subcommand) : external;
    if (subcommand === 'plan') return parsePlan(words, { pasted, changeNames });
    if (subcommand === 'build') return parseBuild(words, path.resolve(options.cwd ?? process.cwd()));
    if (subcommand === 'deep-review') return parseDeepReview(external, path.resolve(options.cwd ?? process.cwd()));
    if (subcommand === 'backfill') return parseBackfill(external, inputFile);
    return parseDirectBuild(words, { pasted, changeNames });
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }
}

function main(argv, { stdout = process.stdout, stderr = process.stderr } = {}) {
  const separator = argv.indexOf('--');
  const internal = separator === -1 ? argv : argv.slice(0, separator);
  const guarded = usageKit.handle(USAGE, internal, { stdout, stderr });
  if (guarded !== null) return guarded;
  let result;
  try {
    result = parse(argv);
  } catch (error) {
    if (!error.usage) throw error;
    stderr.write(`${usageKit.error(USAGE, internal[0], error.message)}\n`);
    return 2;
  }
  stdout.write(`${JSON.stringify(result)}\n`);
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, parse, classifyBackfillText, USAGE, PLAN_INVALID_INPUT, DIRECT_BUILD_INVALID_INPUT, BACKFILL_INVALID_INPUT, BACKFILL_MIXED_INPUT, BACKFILL_INCOMPLETE_PAIR, BACKFILL_LOOKUP_REFUSAL };
