#!/usr/bin/env node

'use strict';

/**
 * lint — deterministic format validator for artifact-format policies.
 *
 * Validates that files conform to the format policies defined in prose in
 * sai/policies/*.md. Each check is a selectable sub-command that examines
 * a file or directory and reports findings using the same exit-code and
 * output contract as sai/tools/check-delta-headers.js.
 *
 * Sub-commands:
 *   commit-rules <file>                  Check that a commit message follows commit rules.
 *   pr-title-rules <text>                Check that a PR title follows title rules.
 *   glossary-format <file>               Check that GLOSSARY.md follows glossary format.
 *   glossary-index <index-file> [--old <file>]
 *                                        Check docs/glossary/0000-INDEX.md and its context files
 *                                        (sai/policies/glossary-format.md); with --old, also check
 *                                        that every term of the old GLOSSARY.md is in the index.
 *   change-document <file>               Check that a file is a dispatchable change document
 *                                        (delegates to sai/tools/change-document.js, the structural checks).
 *   artifact-review <file>               Check that artifact review findings follow the contract.
 *   audit-report <file> --audit <name>   Check that a security, performance, or accessibility
 *                                        report keeps its template structure, its audit's severity
 *                                        subset and Summary form, and a tally matching its findings.
 *   review-report <file>                 Check that review.md carries its identifiers, its three
 *                                        Surface touched lines, and a tally matching its findings;
 *                                        --json adds its counts and triage values.
 *   sai-learnings-format <file>          Check that SAI_LEARNINGS.md follows learnings format.
 *   worker-emission-ownership <file>     Check that a worker card does not reference emit or sai-state.
 *
 * Usage:
 *   node sai/tools/lint.js commit-rules <file> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js pr-title-rules <text> [--json]
 *   node sai/tools/lint.js glossary-format <file> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js glossary-index <index-file> [--old <file>] [--json] [--cwd <dir>]
 *   node sai/tools/lint.js change-document <file> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js artifact-review <file> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js audit-report <file> --audit <security|performance|accessibility> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js review-report <file> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js sai-learnings-format <file> [--json] [--cwd <dir>]
 *   node sai/tools/lint.js worker-emission-ownership <file> [--json] [--cwd <dir>]
 *
 * Exit codes: 0 = all checks pass; 1 = findings found (report on stdout);
 * 2 = usage or I/O error.
 */

const fs = require('fs');
const path = require('path');
const { checkDocument } = require('./change-document.js');
const usageKit = require('./usage');

/** Usage error / tooling failure. Carries the exit code the caller sees. */
class ToolError extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

/**
 * Read file at the given path, throwing ToolError on failure.
 */
function readFileOrFail(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    throw new ToolError(`cannot read file: ${filePath}`, 2);
  }
}

function checkAiAttribution(content, file = 'text') {
  const model = '(?:AI(?: assistant)?|artificial intelligence|LLM|Claude(?: Code|[- ](?:Sonnet|Opus|Haiku))?|ChatGPT|GPT(?:[- ]?[0-9][\\w.-]*)?|OpenAI(?: Codex)?|Anthropic|GitHub Copilot|Copilot|Codex|Gemini|DeepSeek|Grok|opencode|Cursor|Amazon Q|Aider|Windsurf)';
  const credit = new RegExp(`\\b(?:generated|authored|written|created|produced|powered|assisted|co-authored|coauthored)(?:[ -]by|[ -]with|[ -]using|[ -]via|[ -]assisted by)[:\\s]*(?:(?:the|an?)\\s+)?(?:\\[|\\*|_)*${model}\\b|^\\s*${model}[ -](?:generated|authored|written|assisted)\\b`, 'i');
  const trailer = new RegExp(`^\\s*Co-Authored-By:\\s*(?:${model}(?:[- ]v?\\d+(?:[.-]\\d+)*)?(?:\\s*<|\\s*$)|.*(?:noreply@(?:anthropic\\.com|openai\\.com)|copilot(?:\\[bot\\])?\\s*<))`, 'i');
  // Trailer identities need a whole-name match so people named Claude are allowed.
  return content.split('\n').flatMap((line, index) => (/^\s*Co-Authored-By:/i.test(line) ? trailer.test(line) : credit.test(line)) ? [{
    file, line: index + 1, problem: 'AI_ATTRIBUTION',
    detail: 'AI attribution requires an explicit user request',
  }] : []);
}

/**
 * Check commit message subject line and body format.
 * Validates per sai/policies/commit-rules.md:
 *   - Subject ≤ 50 characters
 *   - Starts with Conventional Commits type (feat, fix, docs, etc.)
 *   - Type optionally followed by scope in parens
 *   - Type and scope followed by colon
 *   - No trailing period
 *   - Body (if present) wrapped at 72 characters per line
 *   - Blank line between subject and body (if body present)
 *   - AI attribution only under the explicit user exception
 */
function checkCommitRules(content, { allowAttribution = false } = {}) {
  const lines = content.split('\n');
  const subject = lines[0] || '';

  const violations = [];

  // Check 1: Subject length ≤ 50 characters
  if (subject.length > 50) {
    violations.push({
      file: 'commit message',
      line: 1,
      problem: 'SUBJECT_TOO_LONG',
      detail: `subject is ${subject.length} chars, max is 50 chars`,
    });
  }

  // Check 2: Conventional Commits format
  // Pattern: type(scope): description or type: description
  const ccPattern = /^(feat|fix|perf|refactor|docs|test|build|ci|chore|style|revert)(\([^)]+\))?: .+/;
  if (!ccPattern.test(subject)) {
    violations.push({
      file: 'commit message',
      line: 1,
      problem: 'INVALID_FORMAT',
      detail: 'subject must follow Conventional Commits format: type(scope): description',
    });
  }

  // Check 3: No trailing period
  if (subject.endsWith('.')) {
    violations.push({
      file: 'commit message',
      line: 1,
      problem: 'TRAILING_PERIOD',
      detail: 'subject must not end with a period',
    });
  }

  // Check 4: If there's a body, there must be a blank line after subject
  if (lines.length > 1 && lines[1].trim() !== '') {
    violations.push({
      file: 'commit message',
      line: 2,
      problem: 'MISSING_BLANK_LINE',
      detail: 'blank line required between subject and body',
    });
  }

  // Check 5: Body lines must be wrapped at 72 characters
  for (let i = 2; i < lines.length; i++) {
    const line = lines[i];
    // Skip blank lines
    if (line.trim() === '') continue;
    if (line.length > 72) {
      violations.push({
        file: 'commit message',
        line: i + 1,
        problem: 'BODY_LINE_TOO_LONG',
        detail: `body line is ${line.length} chars, max is 72 chars`,
      });
    }
  }

  if (allowAttribution !== true) violations.push(...checkAiAttribution(content, 'commit message'));
  return violations;
}

/**
 * Check GLOSSARY.md format.
 * Validates per sai/policies/glossary-format.md:
 *   - H1 heading (# {Project Name})
 *   - ## Language section with terms
 *   - ## Relationships section
 *   - Each term has definition in quotes
 *   - Each term has *Avoid* line
 */
function checkGlossaryFormat(content) {
  const lines = content.split('\n');
  const violations = [];

  // Check 1: Must start with H1
  if (!lines[0]?.startsWith('# ')) {
    violations.push({
      file: 'GLOSSARY.md',
      line: 1,
      problem: 'MISSING_H1',
      detail: 'glossary must start with a level-1 heading (# Title)',
    });
  }

  // Check 2: Must have ## Language section
  let hasLanguageSection = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].match(/^## Language\s*$/)) {
      hasLanguageSection = true;
      break;
    }
  }
  if (!hasLanguageSection) {
    violations.push({
      file: 'GLOSSARY.md',
      line: 1,
      problem: 'MISSING_LANGUAGE_SECTION',
      detail: 'glossary must include ## Language section',
    });
  }

  // Check 3: Must have ## Relationships section
  let hasRelationshipsSection = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].match(/^## Relationships\s*$/)) {
      hasRelationshipsSection = true;
      break;
    }
  }
  if (!hasRelationshipsSection) {
    violations.push({
      file: 'GLOSSARY.md',
      line: 1,
      problem: 'MISSING_RELATIONSHIPS_SECTION',
      detail: 'glossary must include ## Relationships section',
    });
  }

  // Check 4: Terms in Language section must have definitions and *Avoid*
  let inLanguageSection = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.match(/^## Language\s*$/)) {
      inLanguageSection = true;
      continue;
    }
    if (line.match(/^## /) && inLanguageSection) {
      inLanguageSection = false;
      continue;
    }
    if (inLanguageSection && line.startsWith('**') && line.includes('**:')) {
      // Check if next line exists and is *Avoid*
      if (i + 1 >= lines.length || !lines[i + 1].startsWith('*Avoid*:')) {
        const termMatch = line.match(/\*\*([^*]+)\*\*:/);
        const termName = termMatch ? termMatch[1] : 'unknown';
        violations.push({
          file: 'GLOSSARY.md',
          line: i + 1,
          problem: 'MISSING_AVOID_LINE',
          detail: `term "${termName}" must be followed by *Avoid*: line`,
        });
      }
    }
  }

  return violations;
}

// Index entry: - **Term** (context) — *Avoid*: aliases. Sentence [context](./context.md). The text between
// the marker and the link is compared whole with the context file, because an alias or a sentence may hold ". ".
const GLOSSARY_INDEX_ENTRY = /^- \*\*(.+?)\*\* \(([a-z0-9-]+)\) — \*Avoid\*: (.+) \[([a-z0-9-]+)\]\(\.\/([a-z0-9-]+)\.md\)$/;
// Context term: **Term**: "definition" directly followed by *Avoid*: aliases
const GLOSSARY_CONTEXT_TERM = /^\*\*(.+?)\*\*: "(.+)"$/;
// Old term entry: the term is what the check needs, so a list marker or an unquoted definition stays readable.
const GLOSSARY_OLD_TERM = /^(?:[-*+] )?\*\*([^*]+)\*\*:/;
// Sections of an old block that hold no term entries, whatever suffix their heading carries.
const GLOSSARY_OTHER_SECTION = /^#{1,6} +(?:Relationships|Example dialogues?|Flagged ambiguit(?:y|ies))\b/i;

/** The bold-led lines of a context file's ## Language section: its terms, and the lines that are no readable entry. */
function parseGlossaryContext(content) {
  const lines = content.split('\n');
  const terms = [];
  const unreadable = [];
  let inLanguage = false;
  lines.forEach((line, index) => {
    if (/^## /.test(line)) {
      inLanguage = /^## Language\s*$/.test(line);
      return;
    }
    if (!inLanguage || !line.startsWith('**')) return;
    const match = line.match(GLOSSARY_CONTEXT_TERM);
    if (!match) {
      unreadable.push(index + 1);
      return;
    }
    const avoid = (lines[index + 1] || '').match(/^\*Avoid\*: (.*)$/);
    terms.push({ term: match[1], definition: match[2], aliases: avoid ? avoid[1].trim() : null, line: index + 1 });
  });
  return { terms, unreadable };
}

/**
 * The term entries of every block of an old GLOSSARY.md, and the lines that show an entry this reader cannot read:
 * a bold-led line that names no term, an *Avoid* line that belongs to no entry, and text with no entry at all.
 * In a relationship, dialogue, or ambiguity section only an unbulleted entry with a quoted definition is a term.
 */
function parseOldGlossary(content) {
  const terms = [];
  const unreadable = [];
  let otherLevel = 0;
  let inEntry = false;
  let afterBlank = true;
  let firstText = null;
  content.split('\n').forEach((line, index) => {
    if (line.trim() === '') {
      afterBlank = true;
      return;
    }
    const heading = line.match(/^(#{1,6}) /);
    if (heading) {
      const level = heading[1].length;
      if (GLOSSARY_OTHER_SECTION.test(line)) otherLevel = level;
      else if (level <= otherLevel) otherLevel = 0;
      inEntry = false;
      return;
    }
    if (firstText === null) firstText = index + 1;
    const match = line.match(GLOSSARY_OLD_TERM);
    if (match && (otherLevel === 0 || GLOSSARY_CONTEXT_TERM.test(line))) {
      terms.push({ term: match[1].trim(), line: index + 1 });
      inEntry = true;
    } else if (/^\*Avoid\*/.test(line)) {
      if (!inEntry) unreadable.push(index + 1);
      inEntry = true;
    } else if (otherLevel === 0 && /^(?:[-*+] )?\*\*/.test(line)) {
      unreadable.push(index + 1);
      inEntry = true;
    } else if (afterBlank) {
      inEntry = false;
    }
    afterBlank = false;
  });
  if (terms.length === 0 && unreadable.length === 0 && firstText !== null) unreadable.push(firstText);
  return { terms, unreadable };
}

/**
 * Check the glossary index and its context files per sai/policies/glossary-format.md.
 *   - every index line that starts an entry matches the entry form, once per term and context
 *   - each entry links to the context file it names, which defines the term
 *   - the entry's aliases and sentence equal the context file's *Avoid* and definition
 *   - every context file keeps the glossary structure, defines each term once, and lists every term in the index;
 *     a file with no index entry and no ## Language section is no context file
 *   - with oldContent (sai/policies/glossary-migration.md), every old term is in the index
 *     and every old term entry is readable
 */
function checkGlossaryIndex(indexContent, { file = 'docs/glossary/0000-INDEX.md', contexts = new Map(), oldContent = null } = {}) {
  const violations = [];
  const indexed = new Set();
  const indexedTerms = new Set();
  const linked = new Set();
  const normalize = text => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const texts = new Map([...contexts].map(([context, content]) => [context, normalize(content)]));
  const parsed = new Map([...texts].map(([context, content]) => [context, parseGlossaryContext(content)]));
  const indexLines = normalize(indexContent).split('\n');

  if (!indexLines[0].startsWith('# ')) {
    violations.push({ file, line: 1, problem: 'MISSING_H1', detail: 'the index must start with a level-1 heading (# Glossary Index)' });
  }
  indexLines.forEach((line, index) => {
    if (!line.startsWith('- ')) return;
    const match = line.match(GLOSSARY_INDEX_ENTRY);
    if (!match) {
      violations.push({ file, line: index + 1, problem: 'INDEX_ENTRY_MALFORMED', detail: 'index entry must read "- **Term** (context) — *Avoid*: aliases. Sentence [context](./context.md)"' });
      return;
    }
    const [, term, context, text, label, linkSlug] = match;
    const key = `${term}\u0000${context}`;
    if (indexed.has(key)) {
      violations.push({ file, line: index + 1, problem: 'DUPLICATE_INDEX_ENTRY', detail: `"${term}" has more than one entry for context ${context}` });
    }
    indexedTerms.add(term);
    indexed.add(key);
    if (linkSlug !== context || label !== context) {
      violations.push({ file, line: index + 1, problem: 'INDEX_LINK_MISMATCH', detail: `entry for "${term}" names context ${context} but links [${label}](./${linkSlug}.md)` });
      return;
    }
    if (!parsed.has(context)) {
      violations.push({ file, line: index + 1, problem: 'CONTEXT_FILE_MISSING', detail: `context file ${context}.md for "${term}" does not exist` });
      return;
    }
    linked.add(context);
    const entry = parsed.get(context).terms.find(t => t.term === term);
    if (!entry) {
      violations.push({ file, line: index + 1, problem: 'INDEX_TERM_NOT_IN_CONTEXT', detail: `"${term}" is not defined in ${context}.md` });
      return;
    }
    if (text !== `${entry.aliases}. ${entry.definition}`) {
      violations.push({ file, line: index + 1, problem: 'INDEX_ENTRY_MISMATCH', detail: `entry for "${term}" differs from its definition in ${context}.md (sentence or aliases)` });
    }
  });

  for (const [context, content] of texts) {
    if (!linked.has(context) && !/^## Language\s*$/m.test(content)) continue;
    const contextFile = `${context}.md`;
    violations.push(...checkGlossaryFormat(content).map(violation => ({ ...violation, file: contextFile })));
    const { terms, unreadable } = parsed.get(context);
    for (const line of unreadable) {
      violations.push({ file: contextFile, line, problem: 'CONTEXT_ENTRY_MALFORMED', detail: 'term entry must read **Term**: "definition"' });
    }
    const defined = new Set();
    for (const entry of terms) {
      if (defined.has(entry.term)) {
        violations.push({ file: contextFile, line: entry.line, problem: 'DUPLICATE_CONTEXT_TERM', detail: `"${entry.term}" has more than one definition in this context` });
      }
      defined.add(entry.term);
      if (!indexed.has(`${entry.term}\u0000${context}`)) {
        violations.push({ file: contextFile, line: entry.line, problem: 'CONTEXT_TERM_NOT_INDEXED', detail: `"${entry.term}" is not listed in the index` });
      }
    }
  }

  if (oldContent !== null) {
    const { terms, unreadable } = parseOldGlossary(normalize(oldContent));
    for (const line of unreadable) {
      violations.push({ file: 'GLOSSARY.md', line, problem: 'OLD_ENTRY_UNREADABLE', detail: 'old term entry cannot be read as **Term**: definition' });
    }
    for (const { term, line } of terms) {
      if (!indexedTerms.has(term)) {
        violations.push({ file: 'GLOSSARY.md', line, problem: 'OLD_TERM_NOT_INDEXED', detail: `old term "${term}" is not in the index` });
      }
    }
  }

  return violations;
}

/**
 * Check change document format.
 * Delegates to the deterministic checks of sai/tools/change-document.js, the
 * single definition of the format of sai/policies/issue-format.md and
 * sai/policies/change-document-format.md; no section
 * list lives here. The hygiene pre-filter and its judgment are not lint
 * findings.
 */
function checkChangeDocument(content) {
  return checkDocument(content).violations.map((v) => ({ file: 'document', line: v.line, problem: v.problem, detail: v.detail }));
}

/**
 * Check artifact review finding format.
 * Validates per sai/policies/artifact-review-contract.md:
 *   - Each finding has exactly 5 fields in order
 *   - Severity is exactly one of: High, Medium, Low
 *   - Identifier format: severity initial (H/M/L) + sequence number
 *   - Summary line format: "Summary: High=<count> Medium=<count> Low=<count>"
 *   - Summary line present, with counts matching the parsed findings' severities
 */
function checkArtifactReview(content) {
  const violations = [];
  const normalizedContent = String(content ?? '').replace(/\r\n?/g, '\n');
  const lines = normalizedContent.split('\n');

  // Track findings and their severity
  const findings = [];
  let currentFinding = {};
  let fieldCount = 0;
  let summary = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check for Summary line at the end
    if (line.startsWith('Summary: ')) {
      const summaryPattern = /^Summary: High=(\d+) Medium=(\d+) Low=(\d+)$/;
      const match = line.match(summaryPattern);
      summary = { line: i + 1, counts: match ? { High: Number(match[1]), Medium: Number(match[2]), Low: Number(match[3]) } : null };
      if (!match) {
        violations.push({
          file: 'review',
          line: i + 1,
          problem: 'INVALID_SUMMARY_FORMAT',
          detail: 'Summary line must be: Summary: High=<count> Medium=<count> Low=<count>',
        });
      }
      continue;
    }

    // Check for Identifier line
    if (line.startsWith('- Identifier: ')) {
      if (fieldCount > 0) {
        findings.push(currentFinding);
      }
      currentFinding = { line: i + 1, fields: 1 };
      const id = line.substring('- Identifier: '.length).trim();
      const idPattern = /^[HML]\d+$/;
      if (!idPattern.test(id)) {
        violations.push({
          file: 'review',
          line: i + 1,
          problem: 'INVALID_IDENTIFIER_FORMAT',
          detail: 'Identifier must be Severity initial (H/M/L) followed by number (e.g., H1, M2)',
        });
      }
      fieldCount = 1;
      continue;
    }

    // Check for Severity line
    if (line.startsWith('- Severity: ')) {
      currentFinding.fields = (currentFinding.fields || 0) + 1;
      const severity = line.substring('- Severity: '.length).trim();
      currentFinding.severity = severity;
      if (!['High', 'Medium', 'Low'].includes(severity)) {
        violations.push({
          file: 'review',
          line: i + 1,
          problem: 'INVALID_SEVERITY',
          detail: 'Severity must be exactly one of: High, Medium, Low',
        });
      }
      continue;
    }

    // Check for Artifact location
    if (line.startsWith('- Artifact location: ')) {
      currentFinding.fields = (currentFinding.fields || 0) + 1;
      continue;
    }

    // Check for Issue
    if (line.startsWith('- Issue: ')) {
      currentFinding.fields = (currentFinding.fields || 0) + 1;
      continue;
    }

    // Check for Recommended correction
    if (line.startsWith('- Recommended correction: ')) {
      currentFinding.fields = (currentFinding.fields || 0) + 1;
      continue;
    }
  }

  // Add last finding if exists
  if (Object.keys(currentFinding).length > 0) {
    findings.push(currentFinding);
  }

  // Validate finding field count
  for (const finding of findings) {
    if (finding.fields !== 5) {
      violations.push({
        file: 'review',
        line: finding.line,
        problem: 'WRONG_FIELD_COUNT',
        detail: `finding has ${finding.fields} fields, must have exactly 5 (Identifier, Severity, Artifact location, Issue, Recommended correction)`,
      });
    }
  }

  // Validate the closing tally against the parsed findings
  if (!summary) {
    violations.push({
      file: 'review',
      line: lines.length,
      problem: 'MISSING_SUMMARY',
      detail: 'the block must close with: Summary: High=<count> Medium=<count> Low=<count>',
    });
  } else if (summary.counts) {
    const parsed = { High: 0, Medium: 0, Low: 0 };
    for (const finding of findings) {
      if (finding.severity in parsed) parsed[finding.severity] += 1;
    }
    const mismatched = Object.keys(parsed).filter(severity => parsed[severity] !== summary.counts[severity]);
    if (mismatched.length > 0) {
      violations.push({
        file: 'review',
        line: summary.line,
        problem: 'SUMMARY_TALLY_MISMATCH',
        detail: `Summary counts must match the parsed "- Severity:" findings (parsed High=${parsed.High} Medium=${parsed.Medium} Low=${parsed.Low})`,
      });
    }
  }

  return violations;
}

const AUDIT_LEVELS = Object.freeze({
  security: Object.freeze(['Critical', 'High', 'Medium', 'Low']),
  performance: Object.freeze(['Critical', 'High', 'Medium', 'Low', 'Informational']),
  accessibility: Object.freeze(['Critical', 'High', 'Medium', 'Low', 'Informational']),
});

const AUDIT_REQUIRED_SECTIONS = Object.freeze({
  security: Object.freeze([]),
  performance: Object.freeze([]),
  accessibility: Object.freeze(['Executive Summary', 'Coverage Notes', 'Pending Manual Checks', 'Re-Test Checklist']),
});

/**
 * Check a security, performance, or accessibility audit report.
 * Validates per docs/adr/0107b-unified-audit-severity-vocabulary.md and the
 * report templates under sai/commands/{audit}/:
 *   - Title, provenance line, and (accessibility) the template's fixed sections
 *   - Not Applicable form: the section with its justification, no findings, no tally
 *   - Every finding heading under a "Findings" section leads with a severity-prefixed
 *     identifier whose letter belongs to the audit's own level subset, numbered 1..n per severity
 *   - One closing Summary line in the audit's own form (security has no Informational counter)
 *   - The Summary tally (and the accessibility severity table) match the findings
 */
function checkAuditReport(content, audit) {
  const levels = AUDIT_LEVELS[audit];
  if (!levels) throw new ToolError(`unknown audit: ${audit}`, 2);
  const violations = [];
  const add = (line, problem, detail) => violations.push({ file: 'audit-report', line, problem, detail });
  const lines = String(content ?? '').replace(/\r\n?/g, '\n').split('\n');
  const title = audit[0].toUpperCase() + audit.slice(1);
  const initials = levels.map(level => level[0]);
  const summaryForm = `Summary: ${levels.map(level => `${level}=<count>`).join(' ')}`;

  // Collect the structure outside fenced code blocks.
  let fence = null;
  let section = null;
  let firstLine = null;
  let scopeLine = null;
  let naLine = null;
  let justification = false;
  let lastNonEmpty = null;
  const summaries = [];
  const headings = [];
  const sections = new Set();
  const tableRows = {};
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const fenceMatch = line.match(/^\s*(```|~~~)/);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1];
      else if (fence === fenceMatch[1]) fence = null;
      continue;
    }
    if (fence !== null || line.trim() === '') continue;
    lastNonEmpty = { line: i + 1, text: line };
    if (firstLine === null) firstLine = { line: i + 1, text: line };
    if (scopeLine === null && /^\*\*Scope:\*\*/.test(line)) scopeLine = i + 1;
    const h2 = line.match(/^## (.+)$/);
    if (h2) {
      section = h2[1].trim();
      sections.add(section);
      if (section === 'Not Applicable') naLine = i + 1;
      continue;
    }
    if (section === 'Not Applicable' && /^\*\*Justification:\*\*\s*\S/.test(line)) justification = true;
    const h3 = line.match(/^### (.+)$/);
    if (h3 && section !== null && /Findings$/.test(section)) headings.push({ line: i + 1, text: h3[1].trim() });
    if (line.startsWith('Summary:')) summaries.push({ line: i + 1, text: line });
    const row = line.match(/^\|\s*(Critical|High|Medium|Low|Informational|\*\*Total\*\*|Total)\s*\|\s*([^|]*?)\s*\|\s*$/);
    if (row && section === 'Executive Summary') tableRows[row[1].replace(/\*/g, '')] = { line: i + 1, value: row[2].replace(/\*/g, '') };
  }

  if (!firstLine || !new RegExp(`^# ${title} Report — \\S`).test(firstLine.text)) {
    add(firstLine ? firstLine.line : 1, 'MISSING_TITLE', `the report must open with: # ${title} Report — {Feature Name}`);
  }
  if (scopeLine === null) {
    add(1, 'MISSING_PROVENANCE', 'the report must carry the provenance line that starts with **Scope:**');
  }

  if (naLine !== null) {
    if (!justification) add(naLine, 'MISSING_JUSTIFICATION', 'the Not Applicable section must carry a **Justification:** line with its text');
    if (headings.length > 0) add(headings[0].line, 'NOT_APPLICABLE_WITH_FINDINGS', 'a Not Applicable report has no findings');
    if (summaries.length > 0) add(summaries[0].line, 'NOT_APPLICABLE_WITH_TALLY', 'a Not Applicable report has no Summary tally');
    return violations;
  }

  for (const name of AUDIT_REQUIRED_SECTIONS[audit]) {
    if (!sections.has(name)) add(1, 'MISSING_SECTION', `the report must carry the template section "## ${name}"`);
  }

  // Findings: identifiers, severity subset, numbering.
  const parsed = Object.fromEntries(levels.map(level => [level, []]));
  for (const heading of headings) {
    const match = heading.text.match(/^([A-Z])(\d+)(?:\s+\[([A-Za-z]+)\])?(?:\s|$)/);
    if (!match) {
      add(heading.line, 'FINDING_WITHOUT_IDENTIFIER', `every finding heading must lead with a severity-prefixed identifier (${initials.join('/')} followed by a number)`);
      continue;
    }
    const level = levels.find(item => item[0] === match[1]);
    if (!level) {
      add(heading.line, 'INVALID_IDENTIFIER_FORMAT', `identifier ${match[1]}${match[2]} is outside the ${audit} severity subset: ${levels.join(', ')}`);
      continue;
    }
    if (match[3] && match[3].toLowerCase() !== level.toLowerCase()) {
      add(heading.line, 'SEVERITY_IDENTIFIER_MISMATCH', `identifier ${match[1]}${match[2]} belongs to ${level}, but the heading says [${match[3]}]`);
    }
    parsed[level].push({ line: heading.line, number: Number(match[2]) });
  }
  for (const level of levels) {
    const numbers = parsed[level].map(item => item.number);
    const expected = numbers.map((_, index) => index + 1);
    if (numbers.slice().sort((a, b) => a - b).join(',') !== expected.join(',')) {
      add(parsed[level][0].line, 'IDENTIFIER_SEQUENCE', `${level} identifiers must be ${level[0]}1 to ${level[0]}${numbers.length}, each once (found ${numbers.map(n => level[0] + n).join(', ')})`);
    }
  }

  // Closing Summary tally.
  if (summaries.length === 0) {
    add(lines.length, 'MISSING_SUMMARY', `the report must close with: ${summaryForm}`);
    return violations;
  }
  if (summaries.length > 1) add(summaries[1].line, 'DUPLICATE_SUMMARY', 'the report carries exactly one Summary line');
  const summary = summaries[summaries.length - 1];
  const formPattern = new RegExp(`^Summary: ${levels.map(level => `${level}=(\\d+)`).join(' ')}$`);
  const formMatch = summary.text.match(formPattern);
  if (!formMatch) {
    add(summary.line, 'INVALID_SUMMARY_FORMAT', `Summary line must be: ${summaryForm}`);
    return violations;
  }
  if (summary.line !== lastNonEmpty.line) add(summary.line, 'SUMMARY_NOT_LAST', 'the Summary line closes the report');
  const tally = Object.fromEntries(levels.map((level, index) => [level, Number(formMatch[index + 1])]));
  const found = Object.fromEntries(levels.map(level => [level, parsed[level].length]));
  if (levels.some(level => tally[level] !== found[level])) {
    add(summary.line, 'SUMMARY_TALLY_MISMATCH', `Summary counts must match the findings (found ${levels.map(level => `${level}=${found[level]}`).join(' ')})`);
  }

  // Accessibility severity table.
  if (audit === 'accessibility') {
    for (const level of levels) {
      const row = tableRows[level];
      if (!row) {
        add(1, 'MISSING_SEVERITY_TABLE_ROW', `the Executive Summary table must carry a ${level} row`);
      } else if (!/^\d+$/.test(row.value)) {
        add(row.line, 'SEVERITY_TABLE_NOT_NUMERIC', `the ${level} count of the Executive Summary table must be a number`);
      } else if (Number(row.value) !== found[level]) {
        add(row.line, 'SEVERITY_TABLE_MISMATCH', `the ${level} count of the Executive Summary table is ${row.value}, the findings hold ${found[level]}`);
      }
    }
    const total = tableRows.Total;
    const sum = levels.reduce((acc, level) => acc + found[level], 0);
    if (total && /^\d+$/.test(total.value) && Number(total.value) !== sum) {
      add(total.line, 'SEVERITY_TABLE_MISMATCH', `the Total of the Executive Summary table is ${total.value}, the findings hold ${sum}`);
    }
  }
  return violations;
}

const REVIEW_SEVERITIES = Object.freeze({ Critical: 'C', High: 'H', Medium: 'M', Low: 'L', Questions: 'Q' });
const REVIEW_TRIAGE = Object.freeze({ security: 'Security Surface Triage', performance: 'Performance Surface Triage', accessibility: 'Accessibility Surface Triage' });

/**
 * Check `review.md` against sai/commands/review/review-report.template.md:
 *   - the file is not empty
 *   - every finding heading (`####` under a severity heading of `## Findings`) leads with an identifier
 *     whose letter matches that heading (C, H, M, L, or Q followed by a number)
 *   - each of the three triage sections carries its `**Surface touched:**` line
 *   - one closing `Summary:` tally whose counts match the findings per severity
 * Returns the violations, the finding counts, and each triage value: the literal `Yes` or `No`, or
 * `illegible` for a line that is present with any other value (legibility is the caller's triage
 * result, not a violation) or missing (a violation).
 */
function checkReviewReport(content) {
  const violations = [];
  const add = (line, problem, detail) => violations.push({ file: 'review-report', line, problem, detail });
  const text = String(content ?? '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const counts = { critical: 0, high: 0, medium: 0, low: 0, questions: 0 };
  const surface = { security: 'illegible', performance: 'illegible', accessibility: 'illegible' };
  if (text.trim() === '') {
    add(1, 'EMPTY_REPORT', 'review.md must not be empty');
    return { violations, counts, surface_touched: surface };
  }
  const triageLines = {};
  let fence = null;
  let section = null;
  let severity = null;
  let lastNonEmpty = null;
  const summaries = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const fenceMatch = line.match(/^\s*(```|~~~)/);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1];
      else if (fence === fenceMatch[1]) fence = null;
      continue;
    }
    if (fence !== null || line.trim() === '') continue;
    lastNonEmpty = i + 1;
    const h2 = line.match(/^## (.+)$/);
    if (h2) {
      section = h2[1].trim();
      severity = null;
      continue;
    }
    const h3 = line.match(/^### (.+)$/);
    if (h3) {
      severity = section === 'Findings' && Object.hasOwn(REVIEW_SEVERITIES, h3[1].trim()) ? h3[1].trim() : null;
      continue;
    }
    const triage = Object.keys(REVIEW_TRIAGE).find(name => REVIEW_TRIAGE[name] === section);
    const surfaceLine = line.match(/^(?:[-*]\s+)?\*\*Surface touched:\*\*\s*(.*)$/);
    if (triage && surfaceLine && !Object.hasOwn(triageLines, triage)) {
      triageLines[triage] = i + 1;
      const value = surfaceLine[1].trim();
      if (value === 'Yes' || value === 'No') surface[triage] = value;
      continue;
    }
    const h4 = line.match(/^#### (.+)$/);
    if (h4 && severity) {
      const letter = REVIEW_SEVERITIES[severity];
      const id = h4[1].match(/^([A-Z])(\d+)(?:\s|$)/);
      if (!id) add(i + 1, 'FINDING_WITHOUT_IDENTIFIER', `a ${severity} finding heading must lead with an identifier ${letter} followed by a number`);
      else if (id[1] !== letter) add(i + 1, 'SEVERITY_IDENTIFIER_MISMATCH', `identifier ${id[1]}${id[2]} sits under ### ${severity}, whose identifiers start with ${letter}`);
      counts[severity.toLowerCase()] += 1;
      continue;
    }
    if (line.startsWith('Summary:')) summaries.push({ line: i + 1, text: line });
  }
  for (const [triage, title] of Object.entries(REVIEW_TRIAGE)) {
    if (!Object.hasOwn(triageLines, triage)) add(1, 'MISSING_SURFACE_TOUCHED', `the section "## ${title}" must carry its **Surface touched:** line`);
  }
  const form = 'Summary: Critical=<n> High=<n> Medium=<n> Low=<n> Questions=<n>';
  if (summaries.length === 0) {
    add(lines.length, 'MISSING_SUMMARY', `the report must close with: ${form}`);
    return { violations, counts, surface_touched: surface };
  }
  if (summaries.length > 1) add(summaries[1].line, 'DUPLICATE_SUMMARY', 'the report carries exactly one Summary line');
  const summary = summaries[summaries.length - 1];
  const match = summary.text.match(/^Summary: Critical=(\d+) High=(\d+) Medium=(\d+) Low=(\d+) Questions=(\d+)$/);
  if (!match) {
    add(summary.line, 'INVALID_SUMMARY_FORMAT', `Summary line must be: ${form}`);
    return { violations, counts, surface_touched: surface };
  }
  if (summary.line !== lastNonEmpty) add(summary.line, 'SUMMARY_NOT_LAST', 'the Summary line closes the report');
  const tally = { critical: Number(match[1]), high: Number(match[2]), medium: Number(match[3]), low: Number(match[4]), questions: Number(match[5]) };
  if (Object.keys(counts).some(key => tally[key] !== counts[key])) {
    add(summary.line, 'SUMMARY_TALLY_MISMATCH', `Summary counts must match the findings (found Critical=${counts.critical} High=${counts.high} Medium=${counts.medium} Low=${counts.low} Questions=${counts.questions})`);
  }
  return { violations, counts, surface_touched: surface };
}

/**
 * Check SAI_LEARNINGS.md format.
 * Validates per sai/policies/sai-learnings-format.md:
 *   - H1 heading (# SAI Learnings — {Project})
 *   - Exactly 4 sections in order: Stack, Conventions, Avoid, Test Command
 *   - Stack/Conventions/Avoid entries have key and Observed line
 *   - Test Command is single-valued or sentinel
 */
function checkSaiLearningsFormat(content) {
  const lines = content.split('\n');
  const violations = [];

  // Check 1: Must start with H1
  if (!lines[0]?.startsWith('# ')) {
    violations.push({
      file: 'SAI_LEARNINGS.md',
      line: 1,
      problem: 'MISSING_H1',
      detail: 'learnings must start with a level-1 heading (# Title)',
    });
  }

  // Check 2: Must have exactly 4 sections in order
  const requiredSections = ['## Stack', '## Conventions', '## Avoid', '## Test Command'];
  let lastSectionIndex = -1;
  const sectionLines = {};

  for (let i = 0; i < lines.length; i++) {
    for (const section of requiredSections) {
      if (lines[i] === section) {
        if (requiredSections.indexOf(section) <= lastSectionIndex) {
          violations.push({
            file: 'SAI_LEARNINGS.md',
            line: i + 1,
            problem: 'WRONG_SECTION_ORDER',
            detail: `sections must be in order: ${requiredSections.join(', ')}`,
          });
        }
        sectionLines[section] = i;
        lastSectionIndex = requiredSections.indexOf(section);
      }
    }
  }

  for (const section of requiredSections) {
    if (!(section in sectionLines)) {
      violations.push({
        file: 'SAI_LEARNINGS.md',
        line: 1,
        problem: 'MISSING_SECTION',
        detail: `required section "${section}" is missing`,
      });
    }
  }

  // Check 3: Test Command section validation
  const testCommandLine = sectionLines['## Test Command'];
  if (testCommandLine !== undefined) {
    // Check that there's only one command line (not multiple bullets)
    let commandCount = 0;
    let foundSentinel = false;
    for (let i = testCommandLine + 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('## ')) break; // Next section
      if (line.startsWith('- ') && line !== '- ') {
        commandCount++;
      }
      if (line.includes('None — no test runner')) {
        foundSentinel = true;
      }
    }
    if (commandCount > 1) {
      violations.push({
        file: 'SAI_LEARNINGS.md',
        line: testCommandLine + 1,
        problem: 'MULTIPLE_TEST_COMMANDS',
        detail: 'Test Command section must have at most one command entry',
      });
    }
  }

  return violations;
}

/**
 * Check PR title format.
 * Validates per sai/policies/commit-rules.md (adapted for PR titles):
 *   - Title ≤ 70 characters
 *   - Starts with Conventional Commits type (feat, fix, docs, etc.)
 *   - No emoji
 *   - No trailing period
 */
function checkPrTitleRules(title) {
  const violations = [];
  const trimmedTitle = title.trim();

  // Check 1: Title length ≤ 70 characters
  if (trimmedTitle.length > 70) {
    violations.push({
      file: 'pull request',
      line: 1,
      problem: 'TITLE_TOO_LONG',
      detail: `title is ${trimmedTitle.length} chars, max is 70 chars`,
    });
  }

  // Check 2: Conventional Commits format (feat, fix, refactor, docs, etc.)
  const ccPattern = /^(feat|fix|perf|refactor|docs|test|build|ci|chore|style|revert)(\([^)]+\))?: .+/;
  if (!ccPattern.test(trimmedTitle)) {
    violations.push({
      file: 'pull request',
      line: 1,
      problem: 'INVALID_FORMAT',
      detail: 'title must follow Conventional Commits format: type(scope): description',
    });
  }

  // Check 3: No emoji
  const emojiPattern = /[\p{Emoji}]/u;
  if (emojiPattern.test(trimmedTitle)) {
    violations.push({
      file: 'pull request',
      line: 1,
      problem: 'CONTAINS_EMOJI',
      detail: 'title must not contain emoji',
    });
  }

  // Check 4: No trailing period
  if (trimmedTitle.endsWith('.')) {
    violations.push({
      file: 'pull request',
      line: 1,
      problem: 'TRAILING_PERIOD',
      detail: 'title must not end with a period',
    });
  }

  return violations;
}

/**
 * Check worker emission ownership.
 * Validates the emission-ownership rule (only coordinator cards emit to a stage machine):
 *   - Worker cards must not reference the stage machine emission surface
 *   - Only coordinator cards may emit to a stage machine
 *
 * The stage machine emission surface includes:
 *   - sai-state commands (emit, spawn, close, reset, etc.)
 *   - bin/sai-state.js file reference
 *   - Stage machine IDs (explore-idea@1, explore-slice@1, spec-steps@1, design-steps@1, plan-run@1, implement-run@1, merge-run@1, review-steps@1, security-steps@1, performance-steps@1, accessibility-steps@1)
 *   - Legacy /emit HTTP command
 */
function checkWorkerEmissionOwnership(content) {
  const violations = [];
  const lines = content.split('\n');

  // Patterns for the stage machine emission surface (not the English word "emit")
  // 1. sai-state command invocations (emit, spawn, close, reset, run, etc.)
  const saiStateCommandPattern = /sai-state\s+(emit|spawn|close|reset|run)\b/;
  // 2. Reference to bin/sai-state.js or backtick-quoted sai-state commands
  const saiStateBinPattern = /bin\/sai-state\.js/;
  const saiStateQuotedPattern = /`sai-state\s+(emit|spawn|close|reset|run)`/;
  // 3. Stage machine IDs in the format name@version
  const stageMachineIdPattern = /(explore-idea|explore-slice|spec-steps|design-steps|plan-run|implement-run|merge-run|review-steps|security-steps|performance-steps|accessibility-steps)@\d+/;
  // 4. Legacy /emit HTTP command
  const legacyEmitPattern = /\/emit\b/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check for sai-state command invocations
    if (saiStateCommandPattern.test(line)) {
      violations.push({
        file: 'worker card',
        line: i + 1,
        problem: 'WORKER_REFERENCES_STAGE_MACHINE_SURFACE',
        detail: 'worker cards must not invoke sai-state commands (emit, spawn, close, run); stage machine access is coordinator-only',
      });
      continue;
    }

    // Check for bin/sai-state.js reference
    if (saiStateBinPattern.test(line)) {
      violations.push({
        file: 'worker card',
        line: i + 1,
        problem: 'WORKER_REFERENCES_STAGE_MACHINE_SURFACE',
        detail: 'worker cards must not reference bin/sai-state.js; stage machine access is coordinator-only',
      });
      continue;
    }

    // Check for quoted sai-state command references
    if (saiStateQuotedPattern.test(line)) {
      violations.push({
        file: 'worker card',
        line: i + 1,
        problem: 'WORKER_REFERENCES_STAGE_MACHINE_SURFACE',
        detail: 'worker cards must not reference sai-state commands; stage machine access is coordinator-only',
      });
      continue;
    }

    // Check for stage machine IDs
    if (stageMachineIdPattern.test(line)) {
      violations.push({
        file: 'worker card',
        line: i + 1,
        problem: 'WORKER_REFERENCES_STAGE_MACHINE_SURFACE',
        detail: 'worker cards must not reference stage machine IDs; stage machine access is coordinator-only',
      });
      continue;
    }

    // Check for legacy /emit command
    if (legacyEmitPattern.test(line)) {
      violations.push({
        file: 'worker card',
        line: i + 1,
        problem: 'WORKER_REFERENCES_STAGE_MACHINE_SURFACE',
        detail: 'worker cards must not invoke /emit operations; stage machine access is coordinator-only',
      });
      continue;
    }
  }

  return violations;
}

// --- fetch-directives --------------------------------------------------------
// A directive that breaks the form: the marker is not directly after the verb, or the whole phrase sits in a
// code span instead of the path alone.
const FETCH_BROKEN_MARKER = /\b(?:Also fetch|Fetch)(?:\?(?!\s)|[ \t]+\?)/;
const FETCH_SPACED_MARKER = /\b(?:Also fetch|Fetch)[ \t]+\?[ \t]*`?@/;

// The graph parser of the fetch tool, whichever copy of this install holds it: the installed sibling
// `skills/fetch/fetch.js`, or the repository source `skills/universal/fetch/fetch.js`.
function fetchParser() {
  for (const candidate of [path.join(__dirname, '..', '..', 'skills', 'fetch', 'fetch.js'), path.join(__dirname, '..', '..', 'skills', 'universal', 'fetch', 'fetch.js')]) {
    try {
      if (fs.existsSync(candidate)) return require(candidate);
    } catch {
      // try the next copy
    }
  }
  return null;
}

function markdownFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(absolute);
    return entry.isFile() && entry.name.endsWith('.md') ? [absolute] : [];
  });
}

// A directive that breaks the form: a lowercase verb, a marker that is not directly after the verb, or a
// directive phrase that sits whole in a code span instead of the path alone.
function checkFetchDirectives(content, file, parser) {
  const violations = [];
  const lines = content.split(/\r?\n/);
  for (const occurrence of parser.scanDirectives(content)) {
    const lineText = lines[occurrence.line - 1] || '';
    if (!occurrence.active) {
      if (occurrence.reason === 'prose-span' && occurrence.verbSpan !== null && occurrence.verbSpan.startsWith(occurrence.verb)) {
        violations.push({ file, line: occurrence.line, problem: 'FETCH_DIRECTIVE_FORM', detail: 'the directive phrase sits in a code span; write the verb bare and only its path in the span (Fetch `@path`)' });
      }
      continue;
    }
    if (occurrence.verb === 'fetch') {
      violations.push({ file, line: occurrence.line, problem: 'FETCH_DIRECTIVE_FORM', detail: 'write the verb as Fetch or Also fetch' });
      continue;
    }
    if (FETCH_BROKEN_MARKER.test(lineText)) {
      violations.push({ file, line: occurrence.line, problem: 'FETCH_DIRECTIVE_FORM', detail: 'the conditional marker must sit directly after the verb (Fetch? `@path`)' });
    }
  }
  // A marker separated from its verb (`Fetch ? @path`) is no directive to the parser, so the line itself is read,
  // outside fenced blocks and inline code spans.
  let fence = null;
  for (const [index, lineText] of lines.entries()) {
    const fenceMatch = /^\s*(```+|~~~+)/.exec(lineText);
    if (fence) { if (fenceMatch && fenceMatch[1][0] === fence) fence = null; continue; }
    if (fenceMatch) { fence = fenceMatch[1][0]; continue; }
    if (FETCH_SPACED_MARKER.test(lineText.replace(/(`+)([^`]*?)\1/g, (span, ticks, body) => (body.startsWith('@') ? span : '')))) {
      violations.push({ file, line: index + 1, problem: 'FETCH_DIRECTIVE_FORM', detail: 'the conditional marker must sit directly after the verb (Fetch? `@path`)' });
    }
  }
  return violations;
}

const LINT = 'node sai/tools/lint.js';
const FILE_CHECK = (name, what, extra = {}) => ({
  usage: [`${LINT} ${name} <file> [--json] [--cwd <dir>]`],
  notes: [what],
  examples: [`${LINT} ${name} ${extra.example || 'document.md'} --json`],
  flags: { '--json': false, '--cwd': true, ...(extra.flags || {}) },
  positionals: { min: 1, max: 1, names: ['file'] },
  messages: { positional: 'file or text argument required' },
});

const USAGE = {
  messages: { missingSubcommand: 'check name required', unknownSubcommand: name => `unknown check: ${name}` },
  subcommands: {
    'commit-rules': {
      ...FILE_CHECK('commit-rules', 'Validates the format of a commit message file. --allow-attribution allows user-requested AI credit.', { example: 'message.txt', flags: { '--allow-attribution': false } }),
      usage: [`${LINT} commit-rules <file> [--allow-attribution] [--json] [--cwd <dir>]`],
    },
    'pr-title-rules': {
      usage: [`${LINT} pr-title-rules <title> [--json] [--cwd <dir>]`],
      notes: ['Validates the format of a pull request title; the title text is the argument, not a file.'],
      examples: [`${LINT} pr-title-rules "feat(scope): add the thing" --json`],
      flags: { '--json': false, '--cwd': true },
      positionals: { min: 1, max: 1, names: ['title'] },
      messages: { positional: 'file or text argument required' },
    },
    'glossary-format': FILE_CHECK('glossary-format', 'Validates the format of GLOSSARY.md.', { example: 'GLOSSARY.md' }),
    'glossary-index': {
      ...FILE_CHECK('glossary-index', 'Validates docs/glossary/0000-INDEX.md and its context files: each entry matches its context file, every context term is indexed, and with --old every term of the old GLOSSARY.md is in the index.', { example: 'docs/glossary/0000-INDEX.md', flags: { '--old': true } }),
      usage: [`${LINT} glossary-index <index-file> [--old <file>] [--json] [--cwd <dir>]`],
    },
    'change-document': FILE_CHECK('change-document', 'Validates the format of a change document.'),
    'artifact-review': FILE_CHECK('artifact-review', 'Validates the format of an artifact review finding list.', { example: 'review-findings.md' }),
    'audit-report': {
      ...FILE_CHECK('audit-report', 'Validates a security, performance, or accessibility report against the template of that audit.', { example: 'openspec/changes/my-change/security.md', flags: { '--audit': Object.keys(AUDIT_LEVELS) } }),
      usage: [`${LINT} audit-report <file> --audit <${Object.keys(AUDIT_LEVELS).join('|')}> [--json] [--cwd <dir>]`],
      examples: [`${LINT} audit-report openspec/changes/my-change/security.md --audit security --json`],
      required: ['--audit'],
      messages: { required: { '--audit': `audit-report needs --audit <${Object.keys(AUDIT_LEVELS).join('|')}>.` } },
    },
    'review-report': {
      ...FILE_CHECK('review-report', 'Validates review.md against the review template: an identifier on every finding heading that matches its severity heading, the three **Surface touched:** lines, and a closing Summary tally that matches the findings. --json adds counts {critical, high, medium, low, questions} and surface_touched {security, performance, accessibility}, each Yes, No, or illegible; an illegible value is not a violation.', { example: 'openspec/changes/my-change/review.md' }),
    },
    'sai-learnings-format': FILE_CHECK('sai-learnings-format', 'Validates the format of SAI_LEARNINGS.md.', { example: 'SAI_LEARNINGS.md' }),
    'worker-emission-ownership': FILE_CHECK('worker-emission-ownership', 'Validates the emission ownership of a worker card.', { example: 'sai/commands/spec/worker.md' }),
    'fetch-directives': FILE_CHECK('fetch-directives', 'Validates the form of Fetch @ directives: the verb and the marker, and the path alone in its code span; a template path and a fenced directive are payload. Takes a file or a directory.', { example: 'sai/policies' }),
  },
};
function usage() {
  return usageKit.render(USAGE);
}

function parseArgs(argv) {
  const opts = {
    check: null,
    file: null,
    json: false,
    cwd: process.cwd(),
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--allow-attribution') {
      opts.allowAttribution = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--cwd') {
      opts.cwd = argv[++i];
    } else if (arg === '--audit') {
      opts.audit = argv[++i];
    } else if (arg === '--old') {
      opts.old = argv[++i];
    } else if (arg.startsWith('--')) {
      return { error: `unknown flag: ${arg}` };
    } else if (opts.check === null) {
      opts.check = arg;
    } else if (opts.file === null) {
      opts.file = arg;
    } else {
      return { error: `unexpected positional argument: ${arg}` };
    }
  }

  return { opts };
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const parsed = parseArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n${usage()}\n`);
    return 2;
  }

  const { opts } = parsed;
  if (opts.help) {
    process.stdout.write(`${usage()}\n`);
    return 0;
  }

  if (!opts.check) {
    process.stderr.write(`check name required.\n${usage()}\n`);
    return 2;
  }

  if (!opts.file) {
    process.stderr.write(`file or text argument required.\n${usage()}\n`);
    return 2;
  }

  let violations = [];
  let extra = {};
  let relPath;
  let content;

  // Handle pr-title-rules separately (doesn't need file reading)
  if (opts.check === 'pr-title-rules') {
    if (!opts.file) {
      process.stderr.write(`title text required for pr-title-rules.\n${usage()}\n`);
      return 2;
    }
    violations = checkPrTitleRules(opts.file);
    relPath = 'pull request';
  } else if (opts.check === 'glossary-index') {
    // The index and its sibling context files, with the old single-file glossary when --old names it.
    const indexPath = path.resolve(opts.cwd, opts.file);
    const dir = path.dirname(indexPath);
    let indexContent;
    let oldContent = null;
    const contexts = new Map();
    try {
      indexContent = readFileOrFail(indexPath);
      if (opts.old) oldContent = readFileOrFail(path.resolve(opts.cwd, opts.old));
      for (const name of fs.readdirSync(dir)) {
        if (name.endsWith('.md') && name !== path.basename(indexPath)) {
          contexts.set(name.slice(0, -3), readFileOrFail(path.join(dir, name)));
        }
      }
    } catch (err) {
      process.stderr.write(`${err.message}\n`);
      return 2;
    }
    relPath = path.relative(opts.cwd, indexPath);
    violations = checkGlossaryIndex(indexContent, { file: relPath, contexts, oldContent });
  } else if (opts.check === 'fetch-directives') {
    // A file or a directory: every Markdown file below a directory is checked.
    const target = path.resolve(opts.cwd, opts.file);
    const parser = fetchParser();
    if (!parser) {
      process.stderr.write('fetch-directives cannot resolve the fetch tool parser.\n');
      return 2;
    }
    let files;
    try {
      files = fs.statSync(target).isDirectory() ? markdownFiles(target) : [target];
    } catch (err) {
      process.stderr.write(`cannot read path: ${target}\n`);
      return 2;
    }
    relPath = path.relative(opts.cwd, target) || '.';
    for (const filePath of files) {
      let fileContent;
      try {
        fileContent = readFileOrFail(filePath);
      } catch (err) {
        process.stderr.write(`${err.message}\n`);
        return 2;
      }
      violations.push(...checkFetchDirectives(fileContent, path.relative(opts.cwd, filePath), parser));
    }
  } else {
    // For file-based checks, read the file
    const filePath = path.resolve(opts.cwd, opts.file);
    try {
      content = readFileOrFail(filePath);
    } catch (err) {
      process.stderr.write(`${err.message}\n`);
      return 2;
    }
    relPath = path.relative(opts.cwd, filePath);

    switch (opts.check) {
      case 'commit-rules':
        violations = checkCommitRules(content, { allowAttribution: opts.allowAttribution });
        break;
      case 'glossary-format':
        violations = checkGlossaryFormat(content);
        break;
      case 'change-document':
        violations = checkChangeDocument(content);
        break;
      case 'artifact-review':
        violations = checkArtifactReview(content);
        break;
      case 'audit-report':
        if (!AUDIT_LEVELS[opts.audit]) {
          process.stderr.write(`audit-report needs --audit <${Object.keys(AUDIT_LEVELS).join('|')}>.\n${usage()}\n`);
          return 2;
        }
        violations = checkAuditReport(content, opts.audit);
        break;
      case 'review-report':
        ({ violations, ...extra } = checkReviewReport(content));
        break;
      case 'sai-learnings-format':
        violations = checkSaiLearningsFormat(content);
        break;
      case 'worker-emission-ownership':
        violations = checkWorkerEmissionOwnership(content, opts.file);
        break;
      default:
        process.stderr.write(`unknown check: ${opts.check}\n${usage()}\n`);
        return 2;
    }
  }

  const ok = violations.length === 0;
  if (opts.json) {
    process.stdout.write(`${JSON.stringify({
      ok,
      check: opts.check,
      file: relPath,
      violations,
      ...extra,
    }, null, 2)}\n`);
  } else if (ok) {
    process.stdout.write(`${opts.check} check passed for ${relPath}: no format violations.\n`);
  } else {
    for (const v of violations) {
      process.stdout.write(
        `${v.file || relPath}:${v.line} [${v.problem}] — ${v.detail}.\n`,
      );
    }
    process.stdout.write(
      `${opts.check} check FAILED for ${relPath}: ${violations.length} violation(s).\n`,
    );
  }

  return ok ? 0 : 1;
}

// Export functions for programmatic use
module.exports = {
  checkAiAttribution,
  checkCommitRules,
  checkPrTitleRules,
  checkGlossaryFormat,
  checkGlossaryIndex,
  checkChangeDocument,
  checkArtifactReview,
  checkAuditReport,
  checkReviewReport,
  checkSaiLearningsFormat,
  checkWorkerEmissionOwnership,
  checkFetchDirectives,
  fetchParser,
  markdownFiles,
  ToolError,
  USAGE,
};

// Run CLI only when executed directly, not when required as a module
if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
