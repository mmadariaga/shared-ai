'use strict';

// `apply-assignment`: one call matches a held assignment answer against the issue's current state and applies it.
// It runs over a provider's own `inspect-assignment` / `propose-assignment` / `assign` / `verify-assignment`, so every
// provider check (parent refusal, verified correspondence, identity) stays where it is. A mismatch writes nothing.

const ANSWERS = ['assign', 'keep', 'replace'];
const FIELDS = ['provider', 'reference', 'answer', 'expected_actor', 'expected_assignees', 'verify_only'];
const validId = id => (typeof id === 'string' && id.length > 0) || (Number.isSafeInteger(id) && id > 0);
const sorted = ids => ids.slice().sort();
const same = (left, right) => JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));

// The closed request format; the help example passes it.
function validate(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('The request must be an object');
  const unknown = Object.keys(request).filter(key => !FIELDS.includes(key));
  if (unknown.length) throw new Error(`Unknown request field: ${unknown.join(', ')}`);
  for (const key of ['provider', 'reference']) if (typeof request[key] !== 'string' || !request[key].trim()) throw new Error(`${key} must be a non-empty string`);
  if (!ANSWERS.includes(request.answer)) throw new Error(`answer must be one of ${ANSWERS.join(', ')}`);
  if (request.expected_actor !== undefined && !validId(request.expected_actor)) throw new Error('expected_actor must be the assignee ID that was shown');
  const expected = request.expected_assignees;
  if (!Array.isArray(expected) || !expected.every(validId) || new Set(expected).size !== expected.length) throw new Error('expected_assignees must list distinct assignee IDs');
  if (request.answer === 'assign' && expected.length) throw new Error('assign approves an issue without assignees: expected_assignees must be []');
  if (request.verify_only !== undefined && typeof request.verify_only !== 'boolean') throw new Error('verify_only must be a boolean');
  return request;
}

function outcome(name, state, reason, verified = false) {
  return {
    status: 'complete', outcome: name, verified, reason: reason ?? null,
    issue: state?.issue ?? null, actor: state?.actor ?? null, assignees: state?.assignees ?? null, parent: state?.parent ?? null,
  };
}

// The state the answer leaves: the actor alone after assign or replace, the approved set after keep.
function targetOf(request, actor) {
  return request.answer === 'keep' ? request.expected_assignees : [actor];
}

// Read-only: inspect and compare with the answer's target. Never writes, so it is the only retry after `uncertain`.
async function verifyOnly(ops, request, io) {
  let current;
  try { current = await ops['inspect-assignment']({ provider: request.provider, reference: request.reference }, io); }
  catch (error) { return outcome('uncertain', null, `inspection-failed: ${error.message}`); }
  if (request.expected_actor !== undefined && current.actor !== request.expected_actor) return outcome('uncertain', current, 'actor-changed');
  const target = targetOf(request, current.actor);
  return target.length && same(current.assignees, target) ? outcome('started', current, null, true) : outcome('uncertain', current, 'not-verified');
}

// Keep is read-only: the keep proposal's token and the verifier confirm the set is unchanged.
async function keep(ops, request, io, approved, proposed) {
  const base = { provider: request.provider, reference: request.reference };
  const ready = proposed || await ops['propose-assignment']({ ...base, choice: 'keep' }, io);
  if (ready.status !== 'ready' || !same(ready.proposal.target, approved)) return outcome('ask', ready.proposal || ready, 'assignees-changed');
  const checked = await ops['verify-assignment']({ ...base, choice: 'keep', expected_parent: ready.proposal.parent, expected_assignees: ready.proposal.target, confirmation: ready.confirmation }, io);
  return checked.verified === true ? outcome('started', checked, null, true) : outcome('ask', checked, 'assignees-changed');
}

async function apply(ops, request, io) {
  validate(request);
  if (request.verify_only === true) return await verifyOnly(ops, request, io);
  const base = { provider: request.provider, reference: request.reference };
  let first;
  try { first = await ops['propose-assignment']({ ...base, choice: request.answer }, io); }
  catch (error) { return outcome('rejected', null, `inspection-failed: ${error.message}`); }
  const current = first.status === 'ready' ? first.proposal : first;
  // Without `expected_actor` (an intent answer) the inspected actor is bound and returned.
  if (request.expected_actor !== undefined && current.actor !== request.expected_actor) return outcome('ask', current, 'actor-changed');
  const selfOnly = current.assignees.length === 1 && current.assignees[0] === current.actor;
  try {
    // Keep and replace approve a shown assignee set; an empty one approves nothing, so the user is asked.
    if (request.answer !== 'assign' && !request.expected_assignees.length) return outcome('ask', current, `nothing-to-${request.answer}`);
    if (request.answer === 'keep') {
      if (!same(current.assignees, request.expected_assignees)) return outcome('ask', current, 'assignees-changed');
      return await keep(ops, request, io, request.expected_assignees, first.status === 'ready' ? first : undefined);
    }
    // The actor already alone: assigning or replacing changes nothing, so the no-op is verified read-only.
    if (request.answer === 'assign' && selfOnly) return await keep(ops, request, io, current.assignees);
    if (!same(current.assignees, request.expected_assignees)) return outcome('ask', current, 'assignees-changed');
    if (selfOnly) return await keep(ops, request, io, current.assignees);
    if (first.status !== 'ready') return outcome('ask', current, first.reason || 'assignees-changed');
  } catch (error) {
    return outcome('rejected', current, `inspection-failed: ${error.message}`);
  }
  let result;
  try { result = await ops.assign({ ...base, choice: first.proposal.choice, confirmation: first.confirmation }, io); }
  // `assign` throws only before its write: the responsibility changed between the calls, or the inspection failed.
  catch (error) { return outcome('rejected', current, `not-applied: ${error.message}`); }
  if (result.status === 'rejected') return outcome('rejected', current, result.message);
  if (result.status === 'uncertain') return outcome('uncertain', current, result.message);
  return result.verified === true ? outcome('started', result, null, true) : outcome('uncertain', result, 'not-verified');
}

// Adds the verb to a provider's operation map built from the four assignment verbs.
function withApply(operations) {
  return { ...operations, 'apply-assignment': async (request, io) => await apply(operations, request, io) };
}

module.exports = { apply, validate, withApply, ANSWERS };
