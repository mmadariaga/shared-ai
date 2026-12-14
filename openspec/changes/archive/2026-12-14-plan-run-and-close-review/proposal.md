> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the corrections approved in a second-pass review of section 3 (Run and close) of the `/sai-plan` diagram against `317e5d30`. It describes decisions already made, not ones being proposed. Sections 1 and 2 were reviewed separately.

## Why

The review found prose in the plan cards that restated what a loaded policy, a worker binding, a tool's help, a skill, or the Plan coordinator already owns: the worker handshake and continuation, the report receipt, the step-machine pointer loop, the warm and dispose mechanics, the obstacle approaches, the specs approval, the segment frame, and the `to-pr` unattended rules. `cache-warming.md` was fetched in full on top of the cycle's selective read, and the segment cards re-fetched the files Plan had already loaded. It also found three correctness gaps: Design kept an unreachable startable check whose exit would bypass Plan's close; the plan RED's modified-test check (E5) took a snapshot but named no `scope` call to classify the delta; and the cycle's authorization line excluded the telemetry commit that `change-telemetry.md` makes. The verdicts and sub-command semantics of `plan-git.js` lived only in its header comment, so the cards restated them and no test kept them in step with the tool. The section 3 diagram drew telemetry only on verified runs and did not show what the coordinator loads.

## What Changes

**Prose pruning (no behavior change)**

- R3.1, R3.11: the segment cards no longer restate the specs approval, the no-review/no-commit frame, or force majeure; Plan and the cycle state them once.
- R3.2: Plan drops its compaction and research hand-over pointers; Design drops the restated feedback source.
- R3.3, R3.4: the cycle's § The worker keeps creation through the segment's binding and the no-ready obstacle. The bindings carry creation and continuation, and the worker's own rules (`worker-common.md` § Lifetime) carry the ready reply; the `worker-common.md` § Messages read is gone, and the design brief names the report, the run directory, and the scratch folder itself.
- R3.5: ¶ Pointers defers to `stage-machine-steps.md` and keeps only Plan's `--add step_ids` emit form.
- R3.6: ¶ Reports and ¶ Undelivered reports point to `worker-report-receiver.md` and keep the `--report-dir` line, the unused report name, the status meanings, and the watch's writable paths.
- R3.7, R3.8: `cache-warming.md` is loaded only by the cycle's selective read; the segment cards drop their `public-chat.md`, `tool-resolution.md`, `cache-warming.md`, and `cycle.md` fetches, which Plan's preamble already made.
- R3.10: assumptions keep one rule in the cycle and one list in Plan's report.
- R3.12, R3.18: worker lifetime keeps only Plan's Spec, plan RED, and Design timings; the bindings and `expert.md` carry the switch and disposal.
- R3.13: the research hand-over drops the worker side and the restated pointer rule.
- R3.15: Design phase 2 and the cycle drop the restated no-commit, receiver command, and `no` final-check stop.
- R3.17: `validation.md` drops three no-op sentences.
- R3.19, R3.20: § Obstacles keeps the policy pointer, Plan's identifiers, the mechanical-repair examples, the hand-over file, Plan's force majeure, and `escalation.md`; force majeure is defined once.
- R3.21: the cycle drops "Keep it across recovery": `plan-git.js baseline` is idempotent per run.
- R3.23–R3.26: plan stage steps 1, 2, 3, and 5 defer the checkpoint contract and verdicts to `plan-git.js --help` and drop restatements of `expert/brief.md`, `validation.md`, and `expert.md`.
- R3.28: `plan/publication.md` keeps only Plan's own rules and defers the unattended publication rules to the `to-pr` skill.
- R3.29, R3.30: § Close and the cycle drop order and ownership restatements.

**Correctness fixes**

- R3.14: Design's unreachable startable check is removed. Design runs only after Spec completed, which guarantees `proposal.md` and `specs/` or `skip_specs: true`, so every exit goes through Plan's close.
- R3.16: E5 calls `plan-git.js snapshot` before and `scope` after each plan RED intervention, passing the report's `changed_files` and, as allowed paths, the stubs, new tests, fixtures, helpers and the existing tests `modified_tests` lists, so an unlisted existing-test edit comes back out of scope.
- R3.27: the cycle's authorization line admits the one telemetry commit of `change-telemetry.md` and still forbids any push and any other path outside the plan list.

**Tool help**

- R3.22: `plan-git.js --help` carries what each sub-command does and the closed verdict table with each verdict's exit code and the caller's action. The header comment points to the help. A test pins that the help lists exactly the verdicts the tool emits and that its exit-code line matches the implementation; another runs `snapshot` and `scope` around a plan RED intervention, with a listed and an unlisted existing-test edit. The `checkpoint` help also states that T1 stacks on proven temporaries inherited from an interrupted run.

**Diagram fidelity**

- R3.31: the section 3 diagram records telemetry with the run's outcome on every exit and publishes only on a completed run with `yes`, before `plan-close`.
- R3.32: the section 3 diagram names, in notes, the files the coordinator loads at each point with their conditions. The worker participants keep their cards, because the flow-diagram README names a sequence diagram's prompt files in its participant labels.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plan-spec-design-segments`: the design segment starts only after the spec segment completed; the missing-specs scenario is removed.

## Impact

- Plan, cycle, stage, validation, publication, Spec, and Design cards, shared by Claude Code and opencode.
- `sai/tools/plan-git.js` help and header, with tests in `test/plan-git.test.js`.
- Flow diagrams of `/sai-plan`, its coordinator, the cycle, and both segments.
- ADR 0286 § Consequences amended. No installed file is added or retired.

No design or task artifacts were generated for this post-hoc record.
