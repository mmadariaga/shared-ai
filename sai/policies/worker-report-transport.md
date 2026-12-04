# Worker Report Transport

Fetch `@sai/policies/tool-call-notes.md`

Fetch? `@sai/policies/stage-machine-steps.md` before passing a progress report to the stage machine.

Single source for how a routed worker returns its result and how its coordinator receives it: one closed report schema, one file-plus-hash transport, and one validator that decides whether a report is usable before the coordinator reads any field. It applies to the workers whose contract fetches it: the RED and GREEN workers of the implement segment, the spec and design workers of the plan segments, the review worker of the review segment, the audit workers of the security, the performance, and the accessibility segments, the commit, archive, backfill, and merge workers of `/sai-commit`, `/sai-archive`, `/sai-backfill`, and `/sai-merge`, the adversarial expert reviewer of `/sai-explore`, `/sai-plan`, and `/sai-build`, the implementation, backfill, and archive workers of the full Direct Build - Unattended route, and the plan coordinator of the `/sai-explore` **Plan - Unattended** route. The three budget agents (`budget-explorer`, `budget-subagent`, `budget-executor`) deliver through the same file-plus-hash transport under § Budget agents, with no schema and no validator. The initial `event: ready` return is unchanged for every worker. The `--no-specs` POC keeps its existing transport. Claude Code and opencode produce, validate, and recover reports identically.

Terms. **Report file**: the file a worker writes in the run's report directory, holding its complete message. **Report reference**: the report file's path plus its sha256, which the worker returns to its coordinator. **Outcome**: a field of a `completed` report that distinguishes successful results; the validator restricts it to the values each command admits. **Progress report**: a report file that carries `event: progress` instead of a terminal `status`; it tells the coordinator which plan steps the worker completed.

## Report schema

A report is YAML, closed to these shapes:

```yaml
status: completed|failed|cancelled
summary: string
changed_files: string[]
```

```yaml
status: needs_input
summary: string
changed_files: string[]
question: string
options: {label: string, value: string}[]
```

- A `completed` report may carry `outcome`. `worker-report-validator.js` is the single source of the values each command admits (`--command <name>`), so a coordinator decides on that field, never on summary text. A command that lists no value admits no `outcome`.
- A worker contract adds its own role fields to these shapes, listed per command in § Role fields. A role field never replaces a field above.
- A step that cannot finish reports `failed` with its reason in `summary`. The retired `done`, `blocked`, `step-done`, `question`, `notice`, and `conflict_detected` vocabularies are outside the schema, and a report that uses them is invalid.
- A `needs_input` question is shaped per `@sai/policies/question-context.md` at its source.

### Role fields

The validator closes each terminal report to its command's role fields (`COMMAND_FIELDS` in `sai/tools/worker-report-validator.js`, the single source this table mirrors; a test keeps the two in step). A key that is neither a base field above nor in the command's row is rejected, and so is a key of the other kind (`event` in a terminal report, `status` in a progress report). A field the table marks required must be present with its type on the statuses named; every other listed field is optional and typed when present. `--command` is mandatory for a terminal report.

| `--command` | Workers | Role fields | Shape |
|---|---|---|---|
| `implement` | RED, GREEN | `test_command`, `notes`, `plan_tests`, `modified_tests` | strings, both required on completed; the plan RED alone adds, on completed, `plan_tests` (a list of {step, test_command, tests: a list of {path, name, regression_guard}}) and `modified_tests` (a list of {path, reason} strings) |
| `spec` | spec | `step_ids`, `warnings`, `notes`, `research_files` | string list, list of {spec_assertion, other_side, disagreement} strings, string, list of {path, sha256} strings; all required on completed |
| `design` | design | `step_ids`, `warnings`, `notes` | the first three of spec |
| `review` | review | `review_path`, `counts`, `recommended_audits` | string, counts {critical, high, medium, low, questions}, string; all required on completed without outcome |
| `security` | security | `report_path`, `counts` | string, counts {critical, high, medium, low}; both required on completed |
| `performance` | performance | `report_path`, `counts` | string, counts {critical, high, medium, low, informational}; both required on completed |
| `accessibility` | accessibility | `report_path`, `counts` | as performance |
| `commit` | commit | none | no role field |
| `archive` | archive | `resolved_change_name`, `failure_class`, `unrecoverable` | string required on completed and needs_input; failure fields per § Direct Build role fields |
| `backfill` | backfill | `resolved_change_name`, `draft_references`, `corrected_specs`, `failure_class`, `unrecoverable` | optional string; list of {path, sha256, destination} and list of {destination, content}, completed only; failure fields per § Direct Build role fields |
| `merge` | merge | `strategy`, `decisions`, `escalations`, `analysis`, `corrections`, `applicability`, `renames`, `reference_updates`, `recipe` | all optional: the resolve step names decisions, escalations (and then strategy, with nothing written), and recipe, a list of {path, signature} on a completed report; the reuse step names decisions; test-correction and final-correction name analysis and corrections; renumbering-plan names applicability, renames, reference_updates, and escalations |
| `direct-build` | Direct Build implementer | `resolved_change_name`, `failure_class`, `unrecoverable` | optional string once the block has verified; failure fields per § Direct Build role fields |
| `adversarial-expert-review` | Adversarial expert reviewer | `findings`, `corrected_documents` | `findings` a list of {identifier, severity, location, issue, correction} strings with an optional `paths` string list, required on completed and possibly empty; `corrected_documents` a list of {path, sha256, change_name} strings, completed only, document mode alone |
| `build-review` | Review worker of the `/sai-build` review stage (patch mode) | `patches`, `counters` | `patches` a list of {identifier, paths, justification} strings, completed only, possibly empty; `counters` a list of {identifier, argument} strings, completed only, possibly empty and used by a continuation |
| `plan-coordinator` | Plan coordinator of the Plan - Unattended route | `closing_report`, `build_command` | strings, both required on completed; a run that ended on a segment failure prints the reports so far in `closing_report` and no `build_command` |

A `completed` review report that carries `outcome: no-changes` owes no role field. The counts of a Not Applicable audit report are all zero. The batch `questions` form of `needs_input` does not exist: a `needs_input` report carries one `question` and its `options`, and the integer `counts.questions` of a review report is a count, not a question list.

### Progress reports

A worker whose plan has several steps may report the steps it completed between terminal reports. A progress report is YAML with exactly these fields, and it is never a terminal result:

```yaml
event: progress
step_ids: string[]
changed_files: string[]
```

- `step_ids` lists the plan ids the message completed, in plan order. `changed_files` follows the rule of the terminal report.
- The worker saves a progress report like any other report, and names its file with the prefix `progress-`. The coordinator reads the kind from that name, never from the content: a file named `progress-…` is a progress report (validated with `--kind progress`, or by the `emit --progress` reference mode below), and any other report is validated with `--kind terminal --command <command>`. A report whose content does not fit the kind its name announces is invalid.
- A progress report advances the worker's step machine without a separate validation call: after `receive --kind progress` has recorded it, the coordinator passes its reference to `node <sai-state-path> emit --note "advance the step machine" <id> <machine> --progress --report-dir <report-dir> --report-file <path> --report-hash <sha256>`, which verifies the reference once (directory, containment, sha256), validates those same bytes with `--kind progress`, and derives the machine event from them. A report outside the directory or with a different hash is refused and the machine does not advance. `--input-file <report file>` and stdin stay accepted for a hand-composed payload and carry no hash check.

## Author boundary

Fetch? `@sai/policies/worker-report-author.md` when you save a report file as a routed worker, and again at the next report if the loaded copy has left your context.

## Direct Build role fields

A `failed` report of a Direct Build, archive, or backfill worker that carries `resolved_change_name` also carries `failure_class` and `unrecoverable`, exactly:

```yaml
status: failed
summary: string
changed_files: string[]
resolved_change_name: string
failure_class: blocking-contradiction|validation-failed|generation-error|dispatch-failed|envelope-contract-violation|unclassified-worker-fault
unrecoverable: boolean
```

`failure_class` is worker-authored evidence, not an eligibility gate: the coordinator decides what to do under `@sai/policies/obstacle-escalation.md`. Set `unrecoverable: true` only when your own evidence shows that continuing is unsafe. Neither field is ever written into a repository artifact. They are role fields of the workers that carry `resolved_change_name`, on every route they run, and no other worker carries them.

## Receiver boundary

Fetch? `@sai/policies/worker-report-receiver.md` before your first creation, continuation, or disposal of a subagent. Fetch it again before your next subagent operation, report receipt, report watch, or undelivered-report recovery if the loaded copy has left your context.

The receiver file also owns § Invalid reports and § Undelivered reports.

## Budget agents

Fetch? `@sai/policies/worker-report-budget.md` before your first creation, continuation, or disposal of a subagent, or at your first task if you are a budget agent. Fetch it again before your next such point, helper report acceptance, report watch, or undelivered-report recovery if the loaded copy has left your context.

## Recovery and lifetime

The goal is an accepted report of the work actually performed, with the ordinary step checks satisfied. Recover delivery or request a corrected report using the available evidence, as an obstacle under `@sai/policies/obstacle-escalation.md`. Choose an approach that can work; do not repeat a mechanism already shown to fail. Recoverable transport problems require no user instructions. Missing authority or facts needed for safe continuation require intervention.

Track delivery, report validity, and confirmed repository effects separately. Acceptance requires validation; an unaccepted report grants no status or changed-path claim. Independently confirmed archive moves and commits remain confirmed and consume their original authorization. A report-only correction or revalidation never resends an execute order. Stop at the existing exhausted budget, naming completed effects and unresolved checks rather than extending closing checks indefinitely or restarting completed operations.

Retain reports and draft evidence during validation, recovery, interruption, and an exhausted or otherwise unresolved close. Keep the references in retained execution state for same-conversation resumption. Close the report directory with `transfer.js close` only after accepted route closure and when no continuation or recovery needs it. Draft cleanup follows the same evidence retention condition. No timeout or additional mutation authority is introduced.
