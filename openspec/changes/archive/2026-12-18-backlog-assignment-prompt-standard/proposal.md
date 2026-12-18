> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `sai/policies/backlog-implementation-start.md`, decisions BIS.1–BIS.13 and editorial notes E.1–E.6, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-build`, `/sai-plan`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), and `/to-pr` (TP.1–TP.17) passes. Specs were edited in place; ADRs 0337–0339 record the qualifying decisions.

## Why

The assignment-start policy (11.5k) had two loaders. `/sai-plan` used about five of its lines and already overrode its failure rule; the Direct Build overlay of `/sai-explore` used the rest, in a text that still carried the legacy build family's provenance list, child-selection question, `lookup-slice` recovery, and branch rules, a per-issue advance approval that no caller produced any more, and provider acceptance rules the tools already enforce. Its held-answer application was a fixed compare-then-call sequence written in prose, with a verification after `assign` that `assign` had already run, and a retry after `uncertain` that required the model to copy four fields by hand. Replacing an assignee took two questions, and the set-level rule offered "skip" where the step offered "stop".

## What Changes

**Tool (`sai/tools/`; BIS.2, BIS.3, BIS.9)**

- New verb `to-backlog.js apply-assignment`, implemented once in `backlog-apply-assignment.js` over each provider's `inspect-assignment`, `propose-assignment`, `assign`, and `verify-assignment`, exposed in the GitHub, GitLab, and Azure DevOps operation maps and in every registry entry's `capabilities`. Input `{provider, reference, answer, expected_actor?, expected_assignees, verify_only?}`, closed and validated; output `{status, outcome: started|ask|uncertain|rejected, verified, reason, issue, actor, assignees, parent}`. A mismatch returns `ask` with no write; `keep` and the actor already alone are verified read-only; without `expected_actor` the inspected actor is bound and returned; `verify_only` never writes; `uncertain` is never replayed.
- `inspect-assignment-set` rows gain `provider` (the resolved registry id, `null` when resolution failed); `ASSIGNMENT_SET_NOTE` documents it.
- Tests: `apply-assignment` per provider (match → one write and `verified`; actor as sole assignee → read-only keep; mismatch → `ask`, no write; `verify_only` never writes, including after a simulated `uncertain`; `rejected` passthrough; intent binds the actor; a parent is rejected), the closed request format, help drift for `apply-assignment` and `inspect-assignment-set`, and the set rows' `provider`.

**Prompts (BIS.1, BIS.4–BIS.8, BIS.10–BIS.13, E.1, E.4, E.6)**

- New `sai/commands/explore/steps/backlog-assignment.md` (4.1k): objective and completion criterion; § Slice scope (an answer, Skip included, holds for the slice through a restart or resumption); § Resolution (`inspect-assignment-set` on the slice's exported document, `unlinked` → no remote operation); § Set-level answer (source, lifetime, forms, per-slice application, and the question when no answer is held); § Question (one question on `ask`); § Failure handling (`verify_only` Retry after `uncertain`, Skip recommended after `rejected`); § Consent (route selection, unattended run, continuation `yes`, and `publication.autoApprove` never approve or choose Skip; native questions; `safe-operations` before a call that may write); the assignees-only scope line; § Close.
- Removed, by decision: the provenance list, child-selection question, `lookup-slice` and `resolve-origin` text (BIS.2); the step-4 verification after `assign` and the field-level keep and verification mechanics (BIS.3, BIS.9); Plan's re-ask clause (BIS.4); the per-issue advance approval and the separate no-op keep and intent paragraphs (BIS.5); the retention exposition (BIS.6); provider acceptance rules (BIS.7); the separate Approve question (BIS.8); the `--fast-track` mention (BIS.10); timing, sibling, and branch text (BIS.11); the input-file paragraph (BIS.12).
- `sai/policies/backlog-implementation-start.md` deleted (BIS.13).
- `direct-build-explore.md` Step 1 fetches the new step; `route-selector.md` cites `backlog-assignment.md` § Set-level answer; `plan/issue-import.md` ¶ Assignment calls `apply-assignment` and loads no policy (BIS.1).

**Manifest, specs, docs, flow pages, and records**

- `sai-policies` and the explore steps projection carry the change for both harnesses; a `managedHashes` retirement of `sai/policies/backlog-implementation-start.md` lists the sha256 of its thirteen committed versions.
- Specs: `backlog-implementation-assignment` rewritten (set-level answer through `apply-assignment`, one question, read-only retry); `backlog-slice-lifecycle` (assignment authorization and verification), `plan-issue-url-entry` (Plan's own apply), `explore-route-close` and `explore-pipeline-selector` (new step path), `to-backlog-operation-inputs` (help of `apply-assignment`).
- User docs (E.5): `docs/backlog.md` describes the single question and when Skip is offered. `docs/backlog-commands.md`, `docs/commands/sai-explore.md`, `docs/commands/sai-plan.md`, and the README state no changed mechanics.
- Flow pages (E.2, E.3): the satellite now has one caller, so per the flow README's location rule its redrawn flow (resolution, set-level answer, `apply-assignment`, one question, `verify_only` Retry) is subsection 2.1 of the Direct Build coordinator page and `shared/backlog-implementation-start.md` is removed; `/sai-plan` pages show ¶ Assignment calling `apply-assignment` with no policy load; the `/sai-explore`, `/sai-direct-build`, `to-backlog`, and `safe-operations` pages and the index link the new location; `test/helpers/flow-diagrams.js` registers the new file and edge.
- ADR 0337 (Plan owns its apply; the contract is an explore step), ADR 0338 (`apply-assignment` and the set-level answer), ADR 0339 (one question on a changed context).

**Measured loads (assignment contract characters, SAI tool calls apart from provider-CLI calls, questions)**

- Direct Build first slice, concrete `assign`: 11.5k → 4.1k; `resolve-origin`, `inspect-assignment`, `propose-assignment`, `assign`, `verify-assignment` (5) → `inspect-assignment-set`, `apply-assignment` (2); no question either way.
- Later slice of a set: same as the first slice.
- `omit-keep` slice: 11.5k → 4.1k; 4 calls → 2; no question.
- `ask` path ending in a replace: 11.5k → 4.1k; 5 calls and 2 questions → 3 calls (`inspect-assignment-set`, `apply-assignment` twice) and 1 question.
- `uncertain` Retry: one `verify-assignment` call built from four hand-copied fields → one `apply-assignment` call with `verify_only: true` and the held answer.
- `/sai-plan` `Yes`: 11.5k policy plus a fetch → no policy (`issue-import.md` 2.9k → 3.0k); `inspect-assignment` twice, `propose-assignment`, `assign`, `verify-assignment` (5) → `inspect-assignment`, `apply-assignment` (2).

## Shared callers

- `/sai-plan`: the branch question, the inspection, the silent sole-self-assignee keep, the `Yes`/`No` question and options, the one-line failure report, and the conflict re-ask are unchanged; only the apply changed.
- `/sai-explore` round (`route-selector.md`): `inspect-assignment-set` keeps its output plus the additive `provider`; the question, forms, options, and recording rules are unchanged; only the section references moved.
- Direct Build overlay: Step 1 timing unchanged; only the `Fetch?` target moved. `/sai-direct-build` (its card skips assignment) and `/sai-build` (never loads it) stay non-callers. `question-rounds.md` unchanged.
- `inspect-assignment`, `propose-assignment`, `assign`, `verify-assignment`, `resolve-origin`, and `lookup-slice` keep their contracts and outputs for the `to-backlog` skill and the round.

## Guardrails

- No assignment without an explicit answer for that exact issue, user, and assignee context, or a held set-level answer (or the verified sole-self-assignee no-op keep, ADR 0239) whose recheck in `apply-assignment` matches; the no-op keep mutates nothing.
- Selecting Direct Build, its unattended run, and a continuation `yes` never approve assignment or choose Skip; `publication.autoApprove` does not cover assignment (ADR 0223).
- Skip comes only from a user answer, holds for that slice only (restart and resumption included), and never for a new slice or invocation unless the set-level answer is `skip`.
- A changed identity, actor, or assignee set asks again before any write; a parent never receives an assignment and never selects a child.
- After `uncertain`, verify (`verify_only`), never replay; `rejected` is never retried blindly; Retry / Skip / Stop after any failed or unverified assignment.
- The issue comes only from the slice document's tool-written `Backlog origin:`, never a title; no provenance → no remote operation.
- Native closed-choice questions; `safe-operations` before a call that may write.
- No branch switch, closure, label change, state transition, or parent assignment.
