# ADR 0262: Tests do not pin instruction prose

<!-- adr-index: supersedes 0149b -->

## Status

Accepted.

Supersedes [ADR 0149b](./0149b-structural-tests-co-land-with-instruction-sources.md).

## Context

ADR 0149b had each change extend a structural suite in the same step as the instruction edit it asserted. Over many changes this produced suites that read a card, policy, or step file and assert its wording, a section order, or the presence of a sentence. Changes to the installer added their own `Step N` suites for each retirement or migration. Each of those suites ran a full Claude Code and opencode install in a temporary directory for every test.

A measured run of the suite on 2026-12-11 had 3,990 tests. About 520 tests only matched literals in instruction files. They cost under 2 % of the run time, but every prose rewrite broke them, and they could not show that an agent follows the instruction. The per-change installer retirement and migration suites were about 200 tests and cost about 1,100 s of summed run time, the most per test in the repository.

## Decision

Tests do not pin the wording, section order, or sentence presence of instruction sources (`sai/commands/`, `sai/policies/`, step files, wrappers). An instruction edit needs no test edit.

Instruction sources are verified only by repository-wide structural guards, which detect breakage rather than wording:

- references and fetch targets resolve (`instruction-reference-guard`, `stage-machine-section-fetches`, `installable-spec-citations`, `tool-call-notes`),
- encoding and template authority hold (`mojibake-guard`, `report-template-authority`, `index-template-parity`, `schema-upstream-drift`),
- derived grants and prompt discipline hold (`worker-delegation-tools`, `explorer-prompt-discipline`).

Deterministic code keeps its behavioral tests: `sai/tools/`, the installer, doctor and uninstall in `bin/`, and the `sai-state` machines. Installer retirement and migration are covered by one consolidated suite, `test/install-upgrade.test.js`. It checks the retirement declarations as data, runs one upgrade over a legacy tree per harness, and runs the doctor inventory findings on one shared install. A new retirement adds a manifest record and no new suite.

## Alternatives Considered

| Option | Pro | Con |
|---|---|---|
| Structural guards plus code tests only (chosen) | Prose edits stay free; CI time goes to behavior | A wording regression in a card is not caught by a test |
| Keep co-landing literal suites (ADR 0149b) | Every pinned sentence is guarded | Tests break on every rewrite and prove no agent behavior |
| Per-change installer retirement suites | Each retirement has its own regression test | One full install per test; suites grow with every release |

## Consequences

- Removing or rewording a sentence in a card is caught only by review, not by `npm test`.
- RED tests for a change that edits only instruction files are not written: ADR 0064 already classifies such steps non-testable.
- A retirement record is protected by the declaration checks and the upgrade test in `test/install-upgrade.test.js`, which plants every declared retired file.
- Live specs no longer name the deleted literal suites as their verification.

## Provenance

Direct maintenance request of 2026-12-11, decision "Halve the test suite, keeping deterministic tool tests".
