> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the decisions taken while walking the `sai-state` policies (Block H of the `/sai-explore` section 3 pruning). It describes decisions already made, not ones being proposed.

## Why

The `sai-state` policies (`sai/policies/stage-machine*.md`, about 36k characters) carried the tool's own documentation — verb syntax, flag rules, response shapes, error codes, and every machine's intents, events, rejections, and store effects — next to the few rules a consumer acts on. Fourteen cards load `stage-machine.md` on every run and `/sai-explore` loaded `stage-machine-explore.md` on every session, so that documentation sat in the always-loaded context. Being prose, it drifted from the code. The tool now documents itself, once per machine, beside the code, and a test keeps the two in step.

## What Changes

- **Per-machine help**: each machine module exports a `HELP` descriptor (summary, stages, intents, events, rejections, warnings, notes); `node bin/sai-state.js --help <machineId>` renders it through the new `sai-state/help.js`. The step and run families build theirs in `linear-steps.js` and `run-core.js`; the run machines' header comments that listed their events are replaced by the descriptor. The general `--help` names the per-machine form.
- **Tool usage**: the `sai-state` usage notes gain the response shapes, the error codes, the store-failure and corrupt-file behavior, the flag rules, the input-file rules, and the `block` responses.
- **Anti-drift test** (`test/sai-state-machine-help.test.js`): every registered machine renders its help; every rejection or warning literal the machine or its factory can return, and every intent or event kind it accepts, appears in its help; every code the CLI answers itself is named by a machine help or by the usage.
- **Policies**: `stage-machine.md` keeps the one-writer rule, the key and close rules, the handling of a rejection, a conflict, and a corrupt session, event delivery, corrective retry, `next.follow`, and degraded mode, and points to `--help`; `stage-machine-documents.md` keeps the document delivery, the route selector after a `content` amendment, and `block` as the only document source; `stage-machine-steps.md` keeps the progress emit and the step-machine rules.
- **Retired**: `stage-machine-explore.md` and `stage-machine-direct-build.md` (their contract is the help of `explore-idea@1`, `explore-slice@1`, and `direct-build-run@1`), with install-manifest retirements; their fetches in `instructions.md`, `steps/slice.md`, and `direct-build-coordinator.md` are removed.

## User-visible differences

None. `node bin/sai-state.js --help <machineId>` is new.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stage-machine-common-policy`: the policy family owns consumer behavior; the tool's usage and each machine's `HELP` own the tool contract; two section files are retired.
- `stage-machine-emit-delivery`: the flag rules and the input-file rules are stated by the `emit` usage; the policy keeps the delivery procedure.

## Impact

- `bin/sai-state.js`, `sai-state/help.js` (new), `sai-state/machines/{linear-steps,run-core,implement-run,plan-run,merge-run,direct-build-run,explore-idea,explore-slice}.js`.
- `sai/policies/stage-machine{,-documents,-steps}.md`; retired `sai/policies/stage-machine-{explore,direct-build}.md`; `sai/install-manifest.json`.
- `sai/commands/explore/{instructions,direct-build-coordinator}.md`, `steps/slice.md`; `docs/doctor.md`.
- ADR 0273; regenerated flow diagrams; `test/{sai-state-machine-help,stage-machine-section-fetches,step-machine-wiring,build-load-cap,explore-load-cap}.test.js`, `test/helpers/flow-diagrams.js`.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
