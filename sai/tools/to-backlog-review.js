'use strict';

const fs = require('node:fs');
const path = require('node:path');

// The review of an update: the destination, the visibility, a unified diff of title and description, the planning changes,
// and the provider note. It shows what the token binds, so the agent repeats the file and never a full baseline.
const NOTE_HEADING = '## Required note before approval';
const CONTEXT = 3;

// Keep terminators in the comparison so even a final newline edit produces a hunk.
function lines(text) {
  return text ? text.split(/(?<=\n)/) : [];
}

// The edit script of two line lists: the common head and tail are kept, the middle follows a longest common subsequence.
function script(before, after) {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const a = before.slice(head, before.length - tail), b = after.slice(head, after.length - tail);
  const ops = before.slice(0, head).map(text => [' ', text]);
  const suffix = before.slice(before.length - tail).map(text => [' ', text]);
  // Bound memory for long, heavily edited descriptions. A replacement is still a valid unified hunk.
  if ((a.length + 1) * (b.length + 1) > 4000000) {
    return ops.concat(a.map(text => ['-', text]), b.map(text => ['+', text]), suffix);
  }
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { ops.push([' ', a[i]]); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) { ops.push(['-', a[i]]); i++; }
    else { ops.push(['+', b[j]]); j++; }
  }
  while (i < a.length) ops.push(['-', a[i++]]);
  while (j < b.length) ops.push(['+', b[j++]]);
  return ops.concat(suffix);
}

// Unified hunks with `CONTEXT` lines around each change; an identical pair yields no hunk.
function hunks(ops) {
  let oldNo = 1, newNo = 1;
  const rows = ops.map(([op, text]) => {
    const row = { op, text, oldNo: op === '+' ? null : oldNo, newNo: op === '-' ? null : newNo };
    if (op !== '+') oldNo++;
    if (op !== '-') newNo++;
    return row;
  });
  const ranges = [];
  rows.forEach((row, index) => {
    if (row.op === ' ') return;
    const start = Math.max(0, index - CONTEXT), end = Math.min(rows.length - 1, index + CONTEXT);
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1] + 1) last[1] = end;
    else ranges.push([start, end]);
  });
  return ranges.flatMap(([start, end]) => {
    const part = rows.slice(start, end + 1);
    const firstOld = part.find(row => row.oldNo !== null), firstNew = part.find(row => row.newNo !== null);
    const oldCount = part.filter(row => row.op !== '+').length, newCount = part.filter(row => row.op !== '-').length;
    const body = part.map(({ op, text }) => op + (text.endsWith('\n') ? text.slice(0, -1) : `${text}\n\\ No newline at end of file`));
    return [`@@ -${firstOld ? firstOld.oldNo : 0},${oldCount} +${firstNew ? firstNew.newNo : 0},${newCount} @@`, ...body];
  });
}

// A unified diff of one field, or nothing when the field does not change.
function fieldDiff(name, before, after) {
  const body = hunks(script(lines(before), lines(after)));
  return body.length ? [`--- ${name} (current)`, `+++ ${name} (proposed)`, ...body] : [];
}

// A planning value as the review shows it: an object by its URL or identity, an empty value as `none`.
function shown(value) {
  if (value === null || value === undefined) return 'none';
  if (typeof value === 'object') return value.url ?? value.id ?? JSON.stringify(value);
  return String(value);
}

// The planning fields the proposal changes. `baseline` is the verification record, never a change.
function planningChanges(proposal, current) {
  const planning = proposal.planning || {};
  const before = planning.baseline || current.planning_state || {};
  const changes = proposal.provider === 'azuredevops' && planning.baseline
    ? require('./to-backlog-azuredevops').pendingPlanning(planning, before)
    : Object.keys(planning).filter(key => key !== 'baseline' && shown(before[key]) !== shown(planning[key]));
  return changes
    .map(key => `- ${key}: ${shown(before[key])} -> ${shown(planning[key])}`);
}

// One item of a review: its destination and its own diff. `current` is the read state, `proposal` the outgoing content.
function section(heading, current, proposal) {
  const out = [`## ${heading}`, ''];
  if (proposal.repository) out.push(`Destination: ${proposal.repository}`);
  if (proposal.visibility !== undefined) out.push(`Visibility: ${proposal.visibility}`);
  out.push('', 'Title and description:', '');
  const diff = [
    ...fieldDiff('title', current.baseline.title, proposal.title),
    ...fieldDiff('description', current.baseline.description, proposal.description),
  ];
  if (diff.length) out.push('```diff', diff.join('\n'), '```');
  else out.push('Unchanged.');
  const planning = planningChanges(proposal, current);
  out.push('', 'Planning changes:', ...(planning.length ? planning : ['None.']), '');
  return out;
}

// The provider note: the section of the provider's update instructions, copied verbatim. Its absence fails the review.
function providerNote(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const start = text.findIndex(line => line === NOTE_HEADING);
  if (start < 0) throw new Error(`${path.basename(file)} has no "${NOTE_HEADING}" section; the update review cannot be shown`);
  const end = text.findIndex((line, index) => index > start && /^## /.test(line));
  const body = text.slice(start + 1, end < 0 ? text.length : end);
  while (body.length && body[body.length - 1].trim() === '') body.pop();
  while (body.length && body[0].trim() === '') body.shift();
  if (!body.length) throw new Error(`${path.basename(file)}: the "${NOTE_HEADING}" section is empty`);
  return body;
}

// The review text of a `ready` update (`query-update`) or set update (`query-set-update`).
function render(result, note) {
  const proposal = result.proposal;
  const out = ['# Update review', ''];
  if (proposal.operation === 'set-update') {
    for (const [index, item] of proposal.items.entries()) {
      if (!item.changed) continue;
      out.push(...section(`Item ${index + 1}: ${item.issue.url}`, item.current, item.proposal));
    }
    const unchanged = proposal.items.filter(item => !item.changed).map(item => item.issue.url);
    if (unchanged.length) out.push(`Unchanged items: ${unchanged.join(', ')}`, '');
  } else {
    out.push(...section(`Issue: ${proposal.issue.url}`, { baseline: proposal.baseline, planning_state: proposal.planning_state }, proposal));
  }
  out.push('## Provider note', '', ...note);
  return out.join('\n') + '\n';
}

// Replace the directory entry, never follow an existing link or reuse an existing file's permissions.
function write(inputFile, text) {
  if (!inputFile) throw new Error('The update review is written beside --input-file; pass the request in a file');
  const extension = path.extname(inputFile);
  const file = path.join(path.dirname(inputFile), `${path.basename(inputFile, extension)}.review.md`);
  const temporary = `${file}.${require('node:crypto').randomUUID()}`;
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try {
    try { fs.writeFileSync(fd, text); } finally { fs.closeSync(fd); }
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
  return file;
}

module.exports = { render, providerNote, write, script, hunks };
