> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` turn-check diagram. It describes decisions already made, not ones being proposed.

## Why

The `/sai-explore` turn check and the rules it reaches carried copies of other files, explanations that change no behavior, and one stale sentence: the turn check restated the recovery load, `steps/resume.md` copied the recognition paragraph that loads it, rule 2 restated the stage machine and the route selector, rule 3 named an `openspec-explore` reminder that nothing loads and restated the store effects of pause and close, and the pre-crystallization closure said its navigation rule three times. The wrapper `Receipt:` line covered a load interrupted before `body.md`, now a residual case. About 7k characters left the always-loaded set. The questions, pickers, routes, and stage endings stay as they were.

## What Changes

- **Turn check** (`body.md` § Load receipt): ordered steps (state, paused or closed, receipt); the cause list, the copied recovery-load rule, and the reopen restatement are gone; a paused or closed exploration still answers a resume request (`steps/common.md` ¶ Resume (`resume-explore` recognition)).
- **Wrappers** (`commands/{claude,opencode}/sai-explore.md`): the `Receipt:` line is removed (ADR 0271).
- **Resume** (`steps/resume.md`): only what follows recognition remains; the copied recognition paragraph, the redundant re-fetch, and two default-behavior sentences are gone.
- **Rule 2** (`instructions.md`): reduced to the classification and the context-preservation sentence.
- **Rule 3** (`instructions.md`): the scope sentence, the `openspec-explore` sentence, the "never advise leaving" restatement, the store-effect descriptions of Pause and Close, and the ¶ While paused or closed bullet are gone; the selector drops "in the chat language" and keeps its native-picker clause (ADR 0272).
- **Callers**: `steps/route-selector.md` § Leave selector (`Parar`) points to rule 3 and keeps its own Stay; `sai/policies/stage-machine-explore.md` § close-explore points to the card for the reset commands.
- **Closure** (`steps/common.md` ¶ Pre-crystallization closure): the Closure State is defined in one line and the rule in three bullets; the term and its three values stay (DDR 0123a).

## User-visible differences

- A `/sai-explore` load interrupted before `body.md` is fetched is no longer recovered on the next turn; run `/sai-explore` again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `explore-load-receipt`: the turn check names the resume exception; the wrapper-pointer requirement is removed.
- `command-wrapper-body`, `thin-wrappers`, `legacy-orchestration-retirement`: no wrapper carries a `Receipt:` line.
- `explore-direct-input`: the maturation and handoff requirements name their sources.
- `explore-leave-confirmation`: the `openspec-explore` and "never advise" clauses are replaced by the own-proposal leaving rule.
- `explore-pre-crystallization-closure`: the reminder's admission cites `remember.md` § Scope instead of a stale line number.

## Impact

- `sai/commands/explore/{body,instructions}.md`, `steps/{common,resume,route-selector}.md`, `sai/policies/stage-machine-explore.md`.
- `commands/{claude,opencode}/sai-explore.md`.
- ADRs 0271–0272; `docs/internal/flow-diagrams/commands/sai-explore.md` and regenerated flow diagrams; `test/fetch-tool.test.js`, `test/claude-default-preset-alignment.test.js`.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
