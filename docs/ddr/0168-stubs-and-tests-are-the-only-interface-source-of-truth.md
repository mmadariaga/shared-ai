# DDR 0168: Stubs and tests are the only interface source of truth; no Target State

<!-- ddr-index: supersedes 0117b -->

## Status

Accepted. Supersedes DDR 0117b, whose persisted `## Target State` snapshot in `design.md` it retires.

## Context

DDR 0117b made `## Target State` the authoritative snapshot of the finished shape, with the `path :: signature` entries from which plan RED wrote its stubs. A model imagining the final interface picture is less efficient than plan RED deciding it while it writes the tests, and the snapshot split the source of truth between the document and the code.

## Decision

No artifact carries `## Target State`.

- `design.md` holds no signature. Plan RED decides the public interfaces and writes the stubs and the failing tests straight from the scenarios of the change's spec files (or `proposal.md` under `skip_specs: true`). The stubs and the tests are the only source of truth for interfaces.
- No artifact carries a written summary of the signatures after RED. The reviewers read the stubs and the tests.
- `/sai-build` passes GREEN the stub and test paths of the step, and ignores `## Target State` when a change of the earlier format carries one. A stub signature change accepted as a deviation is declared in the step's report.
- `file-manifest.js` writes the File Manifest into `tasks.md` and still accepts the earlier location under `## Target State` of `design.md`.

The code matches the planned decision.

## Alternatives Considered

- Plan RED writes a `## Target State` summary at its end: rejected in favor of a single source of truth in code.
- A simplified Target State in design listing only modules or files: rejected because design would still imagine the final picture and the source of truth would split.

## Consequences

Reviewers have no written signature summary; plan RED's context decides the interfaces without an upfront design, and the Decisions of design-lite name the modules and boundaries to bound that risk.

## Provenance

Change `simplify-plan-design-phase`, decision "`## Target State` is removed entirely".
