# ADR 0367: Workers fix what follows from approved decisions and delegate changes of approved behavior

## Status

Accepted.

## Context

In `/sai-plan` and `/sai-build`, a worker that finds an error outside its own scope could not fix it. It handed the error to the coordinator, which passed it to the agent that created the artifact. Those round trips added latency and cost that were often unnecessary.

## Decision

A plan or build worker decides, for each out-of-scope error, whether to fix it or to delegate it. The rule lives in `sai/policies/out-of-scope-fixes.md`, loaded by the spec, design, plan RED, GREEN, and fix RED worker cards.

- A worker fixes the error when the fix follows from the approved `proposal.md`, `specs/**`, and design decisions and changes no approved behavior. It declares the fix in the report field `out_of_scope_fixes` (`path`, `change`, `reason`); each declared path also appears in `changed_files`.
- A worker delegates the error through the coordinator when the fix would change a behavior approved in `proposal.md` or `specs/**`.
- Only the RED workers write tests and fixtures. GREEN fixes a wrong stub signature only when no test needs to change. No plan worker writes production logic.
- `worker-report-validator.js` validates `out_of_scope_fixes` on the spec, design, and implement reports. `plan-git.js` scope admits a declared path that is not a test, fixture, or audit report, and reports it as `fixed`. The final closing report gains an `Out-of-scope fixes` block when any fix was declared.
- Review and audit workers keep only reporting. Published specifications, existing ADR and DDR records, checkboxes, and audit reports stay closed to workers. `/sai-direct-build` is unchanged.

## Alternatives Considered

- **Let workers fix any error, `proposal.md` and `specs/**` included.** Rejected: a worker could change something the user already approved.
- **Limit fixes to `design.md`, `tasks.md`, and stubs.** Rejected: even a typo in `proposal.md` or `specs/**` would still need a round trip.

## Consequences

- Most round trips for out-of-scope errors disappear without changing anything the user approved.
- A change of approved behavior still costs a round trip.
- The GREEN and RED worker startup loads grow by about 4.2k characters each, because they now load the policy.

## Provenance

Change `allow-out-of-scope-fixes`, decision "Workers fix what follows from approved decisions and delegate changes of approved behavior".
