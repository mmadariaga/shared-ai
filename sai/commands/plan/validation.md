# Plan validation

Accept an artifact only with current proof of its applicable checks. The producer executes; the coordinator verifies the evidence, scope and receipt before advancing.

Resolve `sai/tools/plan-proof.js` per `tool-resolution.md`; its `--help` owns the check plan and receipt format.

The Plan producers (`spec`, `design`, plan RED as `implement`, and `expert`) use `verification_receipts` on completed validation reports only. For expert test facts, the closed `plan_tests` and `modified_tests` fields travel together. The validator's help owns their shape.

1. **Approve.** Open proof under `--run-dir`. For an accepted Plan RED report, run `plan-proof.js build` with the report file and gate input (`build --help`). Supply stages, roles, shared inputs, companion checks and each step's expectation: `success` for guards only, `assertion-failure` otherwise. Use your guard decisions, including `--guard` additions; omit expectations for closure-only. Review the resulting plan before `approve`: check the exact commands, stages, roles, expected outcomes and inputs at the project root. Include the artifacts, runner inputs and applicable sources, fixtures and configuration. Launch `broker start` in the coordinator's background shell; keep its readiness result (including the key fingerprint) with the approval and proof directory in the run directory. The worker receives the directory, approval, role, stage, and check IDs.
2. **Run.** The producer calls `run` for the supplied check IDs and copies the tool's receipts, unchanged, to `verification_receipts` of its completed report.
3. **Verify.** Use `plan-proof.js verify` with the held approval and broker key, expected checks, current root, and the accepted report reference. Review plan tests as below before `--accept`. Reuse receipts only while their bindings still match. When execution or inputs cannot reliably be established, independently run the check with the current inputs and inspect its evidence. Missing, stale, failed or insufficient proof never passes a gate. Report a genuinely unavailable check as skipped under the existing skip rule; a tool that ran and failed is not skipped.

**Missing receipts.** `subagent-reports.js receive` answers `receipts: "absent"` for an accepted `completed` report that carries no receipts. A step has checks when **Gate inputs** below lists any for its current gate, or when its report introduces commands. Handle each marked report by its case:

- **Its step has checks:** open the proof channel if it is not open, as Approve does, then send the same producer one request, spending no attempt, with the proof tool path, directory, approval, role, stage and check IDs. Note the request beside the recorded approval, so a compaction does not repeat it.
- **It is a Plan RED or expert report that introduces commands,** in any step turn: approve those commands from its `plan_tests` facts first, as the hand-off below says, then request.
- **Its step has no checks** (an intermediate step, a hand-off, or the design contrast of the expert): continue, with no request and no reason.

An unmarked report can carry only some receipts: request those that Verify lists as missing, in the same way and with the same limit of one request per report. Then:

- **The receipts arrive:** go to Verify, whose rules for a receipt that fails stay the same.
- **The reply lacks all or part of them, whatever its status, or the producer is gone:** run each check still without a receipt yourself and record the reason. The reply belongs to the report it answers, so its own mark starts no request.
- **The proof channel cannot be opened:** skip the request, run the checks yourself and record the reason.

Your own run is the evidence that passes the gate, and a check that fails in it is a failed check like any other. Record each reason, with its check and producer, as one line appended to `receipt-gaps.md` in the run directory as soon as you know it. At close, read that file before `plan-close` removes the run directory, and list each reason as a warning of the closing report. A missing receipt never aborts the run and, under `--unattended`, asks nothing and stops nothing.

On compaction, keep the recorded proof channel and accepted evidence. Stop each coordinator-owned broker at its last use (including on stop); Plan close handles its directory as part of the run. A changed recipe needs a new approval; never accept a worker-supplied broker key or approval.

**Expert brief template.** At the Plan stage with an expert, fill this after the report envelope. Include the validation procedure in the message.

```
Mode: mutations
Product: {whole plan paths}
Approved scope: {change agreement and review criteria}
Allowed write paths: {Plan stage bounds}
Transfer path: {absolute subagent-reports.js path}
Run-logged path: {absolute run-logged.js path}
Chat language: {run language}
Procedure: {expert mutations procedure and Plan validation instructions}
Proof: {tool path, directory, approval, role, stage and check IDs}
```

**Design contrast brief template.** For the fresh design worker after expert corrections, send after the envelope:

```
Expert contrast: {change-name}
Run directory: {absolute plan run directory}
Corrections: {expert report and changed paths}
Review each correction against {approved scope}. Return agreement or objections with reasons. Edit nothing.
```

**Gate inputs.** Use the applicable rows for the current gate.

| Producer and gate | Required checks |
|---|---|
| Spec, before Spec close | `openspec validate {name}`, `check-delta-headers.js {name}`, `check-cited-paths.js sai-1 {name} --cwd <root>` |
| Design (design-lite), before delivery | OpenSpec, delta headers, `check-cited-paths.js sai-2 {name} --cwd <root>` over `design.md` |
| plan RED tasks, and later fixes | The Design checks, plus `file-manifest.js verify` and `format` (`current`), with `{name} --json --cwd <root>`; the coordinator reruns them after write-back |
| plan RED, before write-back | Each accepted step's test command and `scenario-coverage.js change {name} --cwd <root>` |
| Plan RED under `no`, or expert when enabled, integrated final gate | Spec and Design checks, applicable plan RED checks against current tests, and the whole-solution `build_command` from `test-select.js command --cwd <root>` (`null` skips compile) |

With `skip_specs: true` and no spec files, omit delta headers. Coverage accepts `clean` or `n/a`; tool errors differ from `missing` or `ambiguous`. For closure-only plans verify each criterion instead of test coverage and approve manifest verification as RED's required report command.

When RED creates a command the coordinator did not know at dispatch, first receive the closed `plan_tests` facts as proposed inputs. Approve the exact commands against the plan, then obtain current execution evidence from the same RED worker or run independently where proof cannot be established. Accept the facts for write-back only after the test and scope gates pass. Use the same hand-off for an expert's revised commands.

For each `plan_tests[].tests[]` entry, use its step command's check: `plan-proof.js evidence --dir <dir> --approval <digest> --key <fingerprint> --check <id> --test-path <path> --test <name>`. Page with `--offset <next_offset>` as needed. The path label and `verify` name cross-check are not proof of the outcome. Confirm the actual named test ran at the listed path, contains its scenario's literal title, and failed by assertion on the behavior, or passed as an accepted regression guard. Reject ambiguous, missing, skipped, disabled or expected-to-fail tests and compile, import, syntax or fixture errors. Only then pass `--accept <id>=<output_digest>` for an expected failure, using the digest reviewed for every test of that check. Use the same rule after write-back, expert corrections and reverts. Design owns the modified-test bound and deterministic write-back; bind final proof to the resulting `tasks.md`, using its current test commands and guard marks.
