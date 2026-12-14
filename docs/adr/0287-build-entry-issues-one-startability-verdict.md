# ADR 0287: Build entry issues one startability verdict

<!-- adr-index: refs 0282, 0284 -->

## Status

Accepted.

## Context

Build parsed invocation options, then rebuilt an argument string for Implement. Implement picked the change, checked its artifacts in prose, and used a separate format CLI. The format verdict detects obsolete fields but also calls empty and partially classified tasks current. The whole Implement card had to load even when the change was refused or the user stopped at ownership or answers.

## Decision

`invocation.js build` resolves exactly one change and calls a shared read-only startability check before returning. Selection uses the explicit name or the sole non-archive directory with `tasks.md`, regardless of startability. `file-manifest.js` owns the check and shares its step parser and legacy-format rules; its `startable` entry lets Deep Review check its already resolved change before Assessment. Build consumes the verdict before state inspection. After ownership and answers permit work, Build loads Implement and supplies the resolved identity, optional coverage branch, and held session id directly. Implement opens or recovers the run; the caller records the answers at that boundary.

## Alternatives Considered

- Keep selection and validation in Implement: this loads execution instructions before refusal and leaves input rules split between prose and code.
- Call separate selection and validation CLIs from Build: they are different checks, but Build always needs both and only acts on their combined result.
- Require Plan execution proof: that would reject otherwise startable existing plans and bind Build to a particular producer.

## Consequences

Build uses one entry CLI call with internal selection and validation, with no worker for either. Deep Review retains its own review scope and uses the same plan rules only for the fixing tail. Build's publication and expert choices remain separate from entry validation. Implement reads the accepted plan at the points where its run needs it.

The shared check returns only the refusal detail, and each caller heads it with its own command: `invocation.js build` with `/sai-build`, `file-manifest.js startable` with the change Deep Review cannot fix. Build reads the cache-warming policy only after an accepted verdict, so a refused entry neither reads it nor touches the warming chain.

## Provenance

Change `build-invocation-and-start`, decisions 1.2–1.5 of the `/sai-build` walk. Consequences amended by change `build-invocation-and-start-review`, decisions RB1.1 and RB1.5.
