# ADR 0252b: Retire the clean-start line

## Status

Accepted.

## Context

Every command wrapper carried the fixed clean-start line, and the repository enforced it
three ways: 40 wrappers under `commands/claude/` and `commands/opencode/` carried it byte
for byte, 13 normative specs stated it or grounded a rationale on it, and seven tests
asserted its presence, its absence from the exempt wrappers, or quoted the `AGENTS.md`
bullet. The line was an unenforced guarantee: no harness evaluates it, so command
self-sufficiency depended on prose in the map rather than on a mechanism. Publication and
agreed-source rules leaned on it as well: the `/sai-commit` AI-attribution request and the
`/sai-explore` agreed-source reading were justified by the premise that the invocation
started with no prior context.

## Decision

The clean-start line is retired from every command wrapper, from the normative spec
requirements that state it, and from the tests that enforce it. Each card keeps command
self-sufficiency instead of a wrapper preamble.

Historical ADR and DDR records that cite the mechanism are not edited; only index entries
whose own record decides the mechanism are marked superseded by this record. No existing
entry belongs to a record that decides the mechanism, so this record adds its own entry and
marks none superseded.

The AI-attribution request of `/sai-commit` and the agreed-source reading of `/sai-explore`
are restated to apply to the current invocation, without the clean-start premise: a request
made before the invocation authorizes nothing, and a list confirmed outside the current
invocation is not an agreed source.

## Alternatives Considered

- **Keep the `AGENTS.md` bullet and shorten it.** Rejected because the user judged the
  mechanism obsolete, and a shortened bullet would still document a requirement the specs
  drop.
- **Remove only the `AGENTS.md` paragraph.** Rejected because 13 specs and seven tests
  would keep enforcing a rule the map no longer states, and the cache-warmer test quoted
  the paragraph itself.
- **Widen AI attribution to any earlier request in the chat.** Rejected because it changes
  behavior and weakens the explicit request.
- **Annotate every ADR and DDR that cites the mechanism.** Rejected as history noise; the
  index and this record already state what is in force.

## Consequences

- Every command now sees the prior conversation. Self-sufficiency is a property of each
  card instead of a wrapper line.
- One broad mechanical sweep removed the line from 40 wrappers, 13 specs, and seven tests
  together. The diff is wide; the only behavior change is the removal.
- The AI-attribution request and the explore agreed-source reading become prose assertions
  over the visible conversation, because the clean-start premise no longer explains them.
- No replacement isolation mechanism exists: no substitute line, no per-card isolation
  block, and no runtime detection.

## Provenance

Change `retire-clean-start-and-correct-agents-map`, decision "Retire the clean-start mechanism".
