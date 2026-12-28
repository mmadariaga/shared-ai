# ADR 0379: Each next-step command is printed once, with an inert (--unattended) marker

<!-- adr-index: amends 0376 -->

## Status

Accepted. Amends ADR 0376, Decision 3 and Decision 4: the successful closes of `/sai-plan` and `/sai-build`, the `/sai-explore` hand-off, and its publish-and-stop close print one command each, ending in the marker `(--unattended)`, instead of an attended command beside an unattended variant. `plan-handoff` no longer returns an `unattended_block`. ADR 0376 otherwise stands, including Decision 1 and Decision 2 (the `/sai-direct-build --unattended` rules and its publication default), and the rule that each unattended run states its publication effect in one sentence.

## Context

ADR 0376 made each successful close and each hand-off print two commands, one attended and one with `--unattended`. Users read the pair as two alternatives to choose between, and the `/sai-explore` hand-off printed both routes even after the user had chosen one, so the choice had no visible effect. A copied unattended line also ran without a question, which made the printed pair easy to misread.

## Decision

1. Each next-step command appears once. The `/sai-explore` hand-off prints only the command of the chosen route, and Publish and stop prints `/sai-plan` and `/sai-direct-build`, each once. The successful `/sai-plan` close prints `/sai-build {name} (--unattended)`, and the successful `/sai-build` close prints one `/sai-archive {name} --push yes (--unattended)` or `--push no (--unattended)`, with the push answer of the run.
2. The marker `(--unattended)` is inert. `sai/tools/invocation.js` (for `plan`, `build`, and `direct-build`) and the `/sai-archive` argument parser in `sai/tools/archive-plan.js` drop the exact word `(--unattended)` before they read any other flag or value. A copied command therefore runs attended. Removing both parentheses leaves `--unattended`, which makes the run unattended. With both the marker and the flag present, the run is unattended and no repeated flag is reported.
3. The half-removed forms `(--unattended` and `--unattended)` are refused by the same parsers, with a message that names both valid forms.
4. `change-document.js plan-handoff` returns one `block`. For an eligible issue URL the block is `/<target> <url> (--unattended)`. For a placeholder the marker is on the first line of the block. The marker sits inside the copyable block, so the command is shown once, and copying it unedited runs attended.
5. The commands with the marker still state their publication effect in one sentence.

## Alternatives Considered

- **A clean command block with the flag described on a line below it.** Rejected: the user has to type the flag to use it, so the unattended route costs an edit that the hint should make unnecessary.
- **Keeping the attended and unattended pair and marking the attended one as the default.** Rejected: the two lines still read as alternatives, and the choice keeps no visible effect in the hand-off.
- **Replacing the attended command with the unattended one.** Rejected, as in ADR 0376: a user who copies the hint would publish without being asked.

## Consequences

Each hint is one line, so the user reads one command per route. The parsers of `plan`, `build`, `direct-build`, and `/sai-archive` gain one literal that means "not activated", and a half-removed parenthesis is a refusal, not a silent feedback word. Feedback that mentions the marker stays feedback, because the `/sai-plan` card passes to the parser only the words in option position. The hand-off prints one copyable block per target, not two.

## Provenance

Change `single-next-step-command`, decision "The `(--unattended)` marker sits inside the copyable block, so the command is shown once and copying it unedited runs attended". Change `single-next-step-command`, decision "The single-command form applies to the Explore, Plan, and Build next-step hints, so that they read the same way".
