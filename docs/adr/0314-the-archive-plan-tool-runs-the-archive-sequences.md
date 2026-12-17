# ADR 0314: The archive plan tool runs the archive sequences

<!-- adr-index: refs 0228; refs 0273; refs 0288 -->

## Status

Accepted.

## Context

ADR 0228 made the archive plan a tool result, but the `/sai-archive` coordinator still spelled six fixed sequences in prose around it, each run by a haiku coordinator: the token parse of `arguments_value` (`--push`, `--fast-track`), the push destination and answer (three or four git and settings calls plus a decision table), the retirement-declaration write (insert one key, re-parse, read it back, name the remedy), the content-correction write (read `corrected_specs`, copy the delta tree to OS-temp, run `check-delta-headers.js`, write, plan again), the gate's pathspec staging and empty-index check, and the origin comparison after the move. They loaded `instructions.md`, `retirement-declaration.md`, and `issue-origin-preservation.md` to do it. ADR 0273 puts a machine contract in the tool's help, and ADR 0288 makes the declared notes part of every help.

## Decision

`sai/tools/archive-plan.js` gains the subcommands `args` (parse the invocation string: push answer, fast-track flag with its one notice line, cleaned request, the exact `--push` refusal), `push` (read-only destination and answer from `--push`, `archive.pushAfterRun`, and the change-branch classification, reusing `project-settings.js` and `new-change-branch.js` as modules, plus the `push_argv`), `declare` (compute the plan again and write `retire_capabilities: true` only on `write`, re-parsed, with the `declaration-broke-file` stop and its remedy), `correct` (check the correction worker's `corrected_specs` in an OS-temp copy, then write them and plan again), `stage` and `origin` (stage the plan's owned paths and compare the origin after the move, both from the plan file that `plan --output` wrote before it). `plan --help` lists every refusal reason, and `declare --help` holds the definition of a capability-emptying delta and the out-of-scope note. `instructions.md` and `retirement-declaration.md` are retired with `managedHashes` entries, and the archive files no longer load `issue-origin-preservation.md`. The cards keep the timing, the user-facing questions, the guardrails, and the failure handling; the gate selector, the push question, the CLI archive, and the commit stay with the coordinator.

## Alternatives Considered

- Keep the sequences in prose and only trim restatements: the haiku coordinator would still assemble git and YAML edits by hand, with each sequence's failure modes left to the model.
- One `archive-plan.js run` that drives the whole route: the gate selector, the push question, and the CLI archive need the coordinator between steps, so a single call cannot hold them.

## Consequences

The coordinator's always-loaded tree drops `instructions.md`, `retirement-declaration.md`, and `issue-origin-preservation.md`; each sequence is one tool call with a JSON verdict, covered by `test/archive-plan.test.js` and its help-example tests. The run makes one extra call to create the plan file's temp directory and removes it at close. The Direct Build callers keep `plan`, `order`, and `footer` unchanged.

## Provenance

Change `archive-prompt-standard`, decision "A.7 — `archive-plan.js args` parses `arguments_value`", decision "A.11 — `archive-plan.js push` settles the push destination and answer", decision "A.12 — `archive-plan.js declare` writes the retirement declaration; `retirement-declaration.md` is deleted", decision "A.13 — `archive-plan.js correct` applies the correction worker's `corrected_specs`", decision "A.15 — `archive-plan.js stage` and `origin` absorb the gate's staging, empty-index guard, and origin check", and decision "A.23 — `instructions.md` is dissolved: refusal reasons to `plan --help`, the rest to the card".
