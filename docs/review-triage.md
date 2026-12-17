# Review, audit scope, and findings

Use `/sai-deep-review <change-name>` for a review plus the audits you select and
the fixes it judges justified. The same options work in Claude Code and opencode.

## Choosing audit scope

| Option | the review segment | Security | Performance | Accessibility | `/sai-deep-review` |
|--------|:--------------:|:--------:|:-----------:|:-------------:|:-------------:|
| `--parent-branch <branch>` | Yes | Yes | Yes | Yes | All segments |
| `--full` | Whole tree of the branch, no diff | Whole repo | Whole repo | All UI files | All segments |
| `--path <dir>` | That directory, no diff (with `--parent-branch`: the diff limited to it) | One path | One path | One path | All segments |
| `--tier backend\|frontend\|db\|queue` | No | No | One tier | No | Performance only |
| `--runtime` | No | No | Runs diagnostics | Runs browser checks | Performance and accessibility |
| `--url <url>` | No | No | No | Dev-server URL | Accessibility |

The default scope is the committed branch diff against the parent branch. If
you omit `--parent-branch`, the command uses the repository's default branch
when available, otherwise tries `master`, then `main`. The branch is resolved
once at Start and shared by the review and every audit; a `--parent-branch` that
does not resolve, or a diff scope with no candidate that resolves, stops the
command before anything runs. Write the branch with the
flag, not as a second positional argument. Without a change name, the commands
use the only active change that has a `proposal.md`; with none or several, they
print the candidates and stop so you can name one. Scope options do not remove
the need for a change and its proposal.

```text
/sai-deep-review my-change --parent-branch main
/sai-deep-review my-change --path src --runtime
/sai-deep-review my-change --full --tier db
```

`--runtime` is the whole authorization for diagnostics and browser checks: a tool
that is not installed, or a URL that does not respond, is marked unavailable in the
report and the static audit goes on. The dev-server URL is an input, so with
`--runtime`, an accessibility audit that runs, and no `--url`, `/sai-deep-review`
asks for it once, before the audits start, so no question pauses the parallel
audits; under `--unattended` the URL is declined.
Each audit commits its own report locally (when the project does not ignore it) and
never fixes a finding. Security has no runtime option.

## Which audits run

The review segment does not perform deep SAST, profiling, or axe analysis. It detects the touched surface and recommends the specific audit:

- **Security surface** (auth, input parsing, dynamic queries, crypto, HTTP boundary, deps, logging) → the security segment
- **Performance surface** (new queries, endpoints, consumers, hot components, deps, loops over unbounded input, caching) → the performance segment
- **Accessibility surface** (`.tsx`/`.jsx`/`.astro`/`.html`/`.vue`/`.svelte`/`.css`, plus component-bearing markdown) → the accessibility segment

Those recommendations are the three `**Surface touched:**` fields in `review.md`. At its start, `/sai-deep-review` asks one multi-select of the audits to run (`security`, `performance`, `accessibility`); on a rerun that reuses `review.md`, the audits its triage activates are marked recommended, and selecting none ends the command with nothing written. It then runs review first, and dispatches an audit only when you selected it and its field is exactly `Yes`. Under `--unattended` nothing is asked and every audit the triage activates runs. `No` leaves the audit inactive; any other value is illegible, so the audit does not run and the summary carries a warning. When `review.md` is missing or no field is legible, the command reports the gap and ends with no assessment and no fix.

The review, the triage, and the audits of one `/sai-deep-review` run share one scope. The default is the diff against the parent branch. Pass `--full` for the whole tree of the branch, or `--path {dir}` for that directory, with no diff; `--path` with `--parent-branch` limits the diff to the directory. `--full` with `--parent-branch` is an argument error. Performance also accepts `--tier` and `--runtime`, accessibility also accepts `--runtime` and `--url`. The parent branch is accepted only as `--parent-branch <branch>`.

`/sai-deep-review` accepts the union of those options and passes each segment only the options that segment accepts. The triage runs on every scope and reads the same `Surface touched` values. An empty diff (`No changes detected`) ends the run with no audits and no fix, and only a diff scope can be empty. An option aimed at an audit that did not run has no effect, and the summary says so. An option no segment accepts stops the command before any dispatch.

Audits run concurrently after review. A failed audit, or one that runs out of
attempts, does not stop the others; the final summary reports each outcome, and
the findings of a failed audit are neither judged nor fixed. Active audits regenerate
their reports; inactive audits leave their existing reports untouched.

## Reading reports

Reports live under `openspec/changes/{change-name}/`. General review contains a
provenance line, the three triage fields, severity-grouped findings, Questions,
and a closing tally. Security contains SAST/dependency findings and optional
acknowledged trade-offs. Performance contains audited tiers, baseline, findings,
and optional acknowledged trade-offs. Neither is a remediation-plan document.
Empty sections are omitted in security/performance reports; when no relevant
surface exists, they write `## Not Applicable` with a justification instead of
findings and a tally.

Performance numbers are measured or explicitly marked
`estimated — verify with {method}`. A High/Critical finding may still contain
estimates: severity describes impact, not measurement status. Accessibility
checks WCAG 2.2 AA across the frameworks in scope; screen-reader claims are
prefixed `Inferred:` rather than presented as observed behavior.

## Findings the run fixes

After the audits, `/sai-deep-review` runs an **Assessment pass**. Under an expert
agent answer of `auto` or `ask` the expert performs it; under `no`
the coordinator does. With `ask`, you are asked once after the pass whether to keep
the expert's exclusions. The pass judges each fixable finding of `review.md` and of the reports of
the audits that finished in this run, and either leaves it to fix or appends
` (EXCLUDED: <reason>)` to its heading. The reason is concrete and one line. Impact,
the cost of the correction, and its risk are things the pass may weigh; no severity
cutoff applies, so a High finding may be excluded and a Low one fixed. Questions
stay open for you and never carry the mark. Each report that received a mark gets
a temporary commit. Reports of audits that did not run, or failed, stay untouched.

The pass requires `proposal.md`, `tasks.md`, and either at least one file under
`specs/` or `.openspec.yaml` with `skip_specs: true`. Otherwise the command prints
which items the implement segment is missing and stops after the review and audits.
When every fixable finding is excluded, no fix runs.

Otherwise the implement segment fixes the findings left to fix through
RED → GREEN, reviews each step, makes a temporary commit per step (never a push),
and appends ` (FIXED)` to each resolved finding heading in the same commit. Under
`auto` or `ask` the expert then takes over those fixes and corrects them in an
expert stage of at most three feedback rounds. The final verification runs the full suite once, when the
run changed a production file. Finding bodies and the
original tally remain unchanged. The implement segment acts only on **open** findings that carry no excluded mark. Regenerating a report
replaces its findings and marks, so the next review checks the current code afresh.

To apply a finding the pass excluded, remove its ` (EXCLUDED: …)` mark from the
report and run `/sai-build <change-name>`. A Question needs your answer; it is
not sent to another command, and the fix segment applies only fixable findings.

The run makes temporary commits of `review.md`, each verified audit report, each
report the Assessment pass marked, each fix step, and the expert stage, and
creates the design's qualifying ADR/DDR records when any are needed. At the end,
one final local commit squashes every commit of the run and carries the reports,
the inherent-risk ratings in `review.md`, and the decision records. A report your
project ignores stays on disk uncommitted, and a change you had staged that the run
did not make stays staged and out of the final commit. A rerun of an interrupted run (one that
stopped before its final commit) reuses a `review.md` whose three triage fields are
legible, keeps the existing report of each activated audit, and judges only the
findings that carry no mark, so the earlier marks stand; delete `review.md` to
review from scratch. To fix findings later, leave them
open and run `/sai-build`, whose implement segment applies them before its
expert and review stages.
