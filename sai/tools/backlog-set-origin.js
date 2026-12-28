'use strict';

const identity = require('./backlog-slice-identity');
const documents = require('./change-document');
const { matches: baselineMatches } = require('./backlog-baseline');

// An originating issue is item 0 of a slice set. This module holds the provider-neutral checks
// that run before any write; each provider supplies how to read the origin and its destination.
const digest = value => require('./to-backlog-github').digest(value);
const blocked = (reason, message, extra = {}) => ({ status: 'blocked', reason, message, ...extra });

/**
 * Reads and checks the origin, then prepares the destination derived from it.
 * `provider.origin(request, io)` returns { issue, repository, baseline, closed, children }, where `children()`
 * reads the existing children only once the origin is known to take a new set.
 * `provider.query(request, io)` is the provider's ordinary destination query; `origin.format`, when the origin has one,
 * reaches it as `request.description_format`.
 */
async function prepare(platform, request, io, provider) {
  if (identity.platformFor(request.origin) !== platform) return blocked('origin-destination-mismatch', 'Slices are published in the originating issue\'s own provider; nothing was written');
  let url;
  try { url = identity.normalize(request.origin, platform); } catch (error) { return blocked('origin-unavailable', error.message); }
  let current;
  try { current = await provider.origin({ ...request, origin: url }, io); } catch (error) { return blocked('origin-unavailable', error.message); }
  const { issue } = current;
  if (current.closed) return blocked('origin-closed', 'The originating issue is closed; it is not reopened and nothing was written', { issue });
  let marker;
  try { marker = identity.decode(current.baseline.description, issue.url); } catch (error) { return blocked('origin-already-published', error.message, { issue }); }
  // Only a parent marker means a set exists; a child marker keeps its earlier correspondence beside the new set (child_of).
  if (marker?.role === 'parent') return blocked('origin-already-published', 'The originating issue already carries a sai-backlog-slices@1 parent marker; no second set is written', { issue, children: identity.slicesOf(marker, issue.url).map(slice => slice.issue) });
  current.baseline_digest = digest(current.baseline);
  if (request.origin_baseline === undefined && request.origin_baseline_digest === undefined) return { status: 'needs_input', reason: 'origin-baseline-required', message: 'Read the originating issue with read-update and pass its baseline_digest as origin_baseline_digest', current };
  if (!baselineMatches(request, current.baseline, 'origin_baseline')) return { status: 'needs_input', reason: 'stale-baseline', current, message: 'Originating issue content changed; prepare and approve a new proposal from the current baseline' };
  const children = await current.children();
  // A provider whose descriptions have a format per issue reports the origin's, so the content is prepared in that format.
  const content = { title: current.baseline.title, description: request.description, ...(current.format ? { description_format: current.format } : {}) };
  const ready = await provider.query({ ...request, ...content, repository: current.repository }, io);
  if (ready.status !== 'ready') return ready;
  if (request.repository) {
    const configured = await provider.query({ ...request, ...content }, io);
    if (configured.status !== 'ready' || digest(configured.proposal) !== digest(ready.proposal)) return blocked('origin-destination-mismatch', 'The configured destination differs from the originating issue\'s; nothing was written', { issue });
  }
  return { status: 'ready', ready, origin: { issue, baseline: current.baseline, children, destination: digest(ready.proposal), ...(marker ? { child_of: marker } : {}) } };
}

// The first item of a receipt is the existing origin; its description is rewritten last.
function item(proposal) {
  return { title: proposal.title, description: proposal.description, issue: proposal.origin.issue, origin: true, baseline_body: proposal.origin.baseline.description };
}

// The Depends on URLs of an origin that is itself a published child: its names in the upper set, as issue URLs.
function upperDepends(upper) {
  const own = identity.slicesOf(upper, upper.parent).find(slice => slice.change_name === upper.change_name);
  return own.depends_on.map(name => upper.slices.find(slice => slice.change_name === name).issue);
}

/**
 * The relation lines of one published body, written inside its `## Change` list with URLs in every key. A part takes
 * its `Parent:` (the origin URL) and the URLs of the siblings it names; the parent takes its `Child:` URLs and, when it
 * is itself a published child, its upper `Parent:` and `Depends on:`, its other values kept. `slices` are the children
 * of the set, `index` 0 is the parent.
 */
function relate(description, { parent, slices, index, upper = null }) {
  const urls = new Map([...(upper ? upper.slices : []), ...slices].map(slice => [slice.change_name, slice.issue]));
  if (index) return documents.withRelations(description, { parent, urls });
  return documents.withRelations(description, { parent: upper ? upper.parent : null, children: slices.map(slice => slice.issue), urls, depends: upper ? upperDepends(upper) : [] });
}

/**
 * The importer's violations of the bodies of a set, `[{ title, description, issue }]` in receipt order (the parent
 * first): each description as it will be written, and the URL of its issue once it exists.
 */
function bodyProblems(rows) {
  return rows.flatMap((row, index) => documents.publishedBodyViolations(row.description, { title: row.title, part: index > 0, origin: index ? row.issue ?? null : null })
    .map(entry => ({ index, ...entry })));
}

/**
 * The check before the first creation. No issue URL exists yet, so each body carries the change names of the set in
 * their place, and `origin` stands for the parent. `items` hold each `source`, the Markdown the relations go into.
 */
function agreedProblems(items, slices, upper = null) {
  const named = slices.map(slice => ({ change_name: slice.change_name, issue: slice.change_name }));
  return bodyProblems(items.map((item, index) => ({ title: item.title, description: relate(item.source ?? item.description, { parent: 'origin', slices: named, index, upper }) })));
}

// Bodies the origin (or any item) may legitimately hold while a set is published or resumed.
const bodies = (row, ...current) => [...current, row.description, row.previous_body, row.previous_relation_body, row.baseline_body];

// Re-reads the destination of an origin set against the one approved.
async function checkDestination(receipt, query, io) {
  const { request, proposal } = receipt;
  const fresh = await query({ ...request, title: proposal.title, repository: proposal.repository, ...(proposal.format ? { description_format: proposal.format } : {}) }, io);
  if (fresh.status !== 'ready' || digest(fresh.proposal) !== proposal.origin.destination) throw new Error('Publication destination, content, type or authenticated identity changed; renew review');
}

const RELATIONS = 'Reuse the originating issue as the parent: create and link the children, then rewrite its description with the agreed objective, its relation lines inside ## Change when it has that section, and the sai-backlog-slices@1 marker. Its title and state are unchanged and it is never closed; assignment is unchanged';

module.exports = { prepare, item, relate, bodyProblems, agreedProblems, bodies, checkDestination, RELATIONS };
