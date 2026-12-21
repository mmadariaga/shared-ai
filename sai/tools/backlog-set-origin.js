'use strict';

const identity = require('./backlog-slice-identity');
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

// The origin keeps its earlier link to the set it belongs to, in the marker and as readable lines.
function upperLinks(upper) {
  const own = identity.slicesOf(upper, upper.parent).find(slice => slice.change_name === upper.change_name);
  return [`Parent: ${upper.parent}`, ...own.depends_on.map(name => `Depends on: ${upper.slices.find(slice => slice.change_name === name).issue}`)];
}

// Bodies the origin (or any item) may legitimately hold while a set is published or resumed.
const bodies = (row, ...current) => [...current, row.description, row.previous_body, row.previous_relation_body, row.baseline_body];

// Re-reads the destination of an origin set against the one approved.
async function checkDestination(receipt, query, io) {
  const { request, proposal } = receipt;
  const fresh = await query({ ...request, title: proposal.title, repository: proposal.repository, ...(proposal.format ? { description_format: proposal.format } : {}) }, io);
  if (fresh.status !== 'ready' || digest(fresh.proposal) !== proposal.origin.destination) throw new Error('Publication destination, content, type or authenticated identity changed; renew review');
}

const RELATIONS = 'Reuse the originating issue as the parent: create and link the children, then rewrite its description with the agreed objective, Child lines and the sai-backlog-slices@1 marker. Its title and state are unchanged and it is never closed; assignment is unchanged';

module.exports = { prepare, item, upperLinks, bodies, checkDestination, RELATIONS };
