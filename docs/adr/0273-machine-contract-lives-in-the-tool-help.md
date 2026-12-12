# ADR 0273: A machine's contract lives in the tool's per-machine help

## Status

Accepted.

## Context

The `sai-state` policies (`sai/policies/stage-machine*.md`, about 36k characters across five files) mixed two things: what a consumer decides and does with the store, and how the tool and each machine behave (verb syntax, flag rules, response shapes, error codes, intents, events, rejections, and their store effects). Fourteen cards load `stage-machine.md` on every run, and `/sai-explore` loaded `stage-machine-explore.md` on every session, so the tool's own documentation travelled in the always-loaded context of every command. Being prose, it also drifted from the code: `stage-machine-explore.md` described a What/Why reopen cascade that no shipped prompt ever triggers.

## Decision

The tool owns its contract. `bin/sai-state.js` declares its verb usage, response shapes, flag rules, and error codes in its `--help`, and each machine module exports a `HELP` descriptor beside its transitions (summary, stages, intents, events, rejections, warnings, notes), which `sai-state --help <machineId>` renders through `sai-state/help.js`. The step and run machine families build theirs from their factory options. A test (`test/sai-state-machine-help.test.js`) fails when a machine can return a rejection or warning literal, or accepts an intent or event kind, that its help does not name.

The policies keep only consumer behavior: the one-writer rule, how to derive the key and when to close, how to handle a rejection, a conflict, and a corrupt session, event delivery, corrective retry, `next.follow`, degraded mode, the document delivery and reading rules, and the step-machine rules. `stage-machine-explore.md` and `stage-machine-direct-build.md` had no consumer behavior left and are retired.

## Alternatives Considered

- **One Markdown help file per machine, printed by `--help`.** Rejected: still prose with nothing that keeps it in step with the code.
- **A new `sai-state machine <machineId>` subcommand.** Rejected: `--help <machineId>` sits where an agent already looks for usage.
- **Keep the contract in the policies.** Rejected: it costs every load and drifts.

## Consequences

- An agent that needs a form its card does not spell out runs one `--help` call, once per machine per session, instead of carrying the whole contract in every load.
- A change to a machine's vocabulary updates its `HELP` in the same file, or the test fails.
- About 23k characters leave the always-loaded policies; `/sai-explore` stops loading 6.2k per session.

## Provenance

Change `stage-machine-help`, decided while pruning `/sai-explore` section 3 (Block H).
