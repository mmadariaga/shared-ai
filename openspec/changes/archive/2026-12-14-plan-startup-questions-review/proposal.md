> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the corrections approved in a second-pass review of section 2 (Questions before the first worker) of the `/sai-plan` diagram against `872ba1be`. It describes decisions already made, not ones being proposed. Sections 1 and 3 were not walked.

## Why

The review found prose in the plan cards that restated what a tool, a policy, or a later card already owns, and one gap. Opening the run told the agent to keep one writer per change, which the agent cannot enforce: `plan-open` recovers a second concurrent invocation as an interrupted run. Opening the run, Start 5, Start 6, Pending escalation, Branch, the Assignment bullet, and § Publication answer repeated `plan-open --help`, `obstacle-escalation.md`, the recorded-answer rules, and `plan/publication.md`. The answer timing was stated in three places. The Assignment bullet asked for `inspect-assignment` without naming the request or the registry, and the composed import result carried no provider id, so the agent had to guess it or spend extra calls. The diagram's expert box read as an expert pass over the input, while it only resolves `no|auto|ask`.

## What Changes

**Prose pruning (no behavior change)**

- R2.1, R2.2: `plan/cycle.md` § Run state › Opening the run keeps the `plan-open` call, the stop before dispatch on failure, and the emitter fallback boundary. The one-writer clause, the returned-field list, and the `fresh`/`recovered` outcomes are removed; the user page states the one-invocation-per-change constraint.
- R2.3: Start 5 of `plan/coordinator.md` no longer restates what recovery preserves (base, dirty baseline, answers, confirmed commits); it keeps the new stage cursor and review-round record set for a new invocation.
- R2.4: Pending escalation defers the unanswered case to `obstacle-escalation.md`.
- R2.5: Start 6 drops the sentence on URL origin with feedback; `invocation.js plan` already returns `form: url` for it.
- R2.6: `issue-import.md` Branch ends with one success-only base write and one failure line.
- R2.8: the Assignment bullet names `to-backlog.js inspect-assignment`, the installed `to-backlog/providers/registry.json`, and the `{provider, reference}` request built from the import result; a conflict asks again with the current assignees before any write; inspection and assignment failures share one nonblocking line.
- R2.9: the answer timing lives only in § Segments 1 (after the spec card's Start step 4, before any worker); § Expert agent answer and § Publication answer start with their fetch.
- R2.10: § Publication answer drops the restated publication scope; `plan/publication.md` applies it at close and the question states it to the user.

**Tool completion (R2.7)**

- `issue-import.js plan` adds `provider`, the registered provider id the read resolved, to its `composed` result; its help note lists the field.

**Diagram fidelity (F5 in R2.9)**

- Section 2 of the `/sai-plan` flow diagram and the plan coordinator page label the expert box as the `no / auto / ask` question; the inspection box names its `{provider, reference}` request.

## User-visible differences

- `docs/commands/sai-plan.md` asks for one `/sai-plan` per change at a time.
- `issue-import.js plan` prints `provider` in its composed result and help.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. `plan-issue-url-entry` names the fields Plan continues with, not the full result, and stays true.

## Impact

- Cards: `sai/commands/plan/{cycle,coordinator,issue-import}.md` (shared by both harnesses).
- Tool: `sai/tools/issue-import.js`.
- ADR 0283: one consequence sentence on the user constraint.
- Docs: `docs/commands/sai-plan.md`, and the flow diagrams.
- Tests: `test/issue-import.test.js`.
- No installed file is added or retired: `sai/install-manifest.json` is unchanged.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
