# budget-explorer-saved-report Specification

## Purpose
TBD - created by archiving change sai-2-design-reuses-spec-research. Update Purpose after archive.

## Requirements

### Requirement: A budget-explorer task that carries --report-dir is answered with a saved report

The explorer contract `sai/policies/explore-agent.md` SHALL fetch `sai/policies/subagent-worker.md` and follow it for every task that carries a goal, whose first lines are `--report-dir <path>` and `--report-file <name>`. The explorer SHALL strip both lines before reading the goal, compose the complete response of the output contract (`ladder_discards` and `out_of_root_requests` included), write it unchanged to a draft file, and save it with `subagent-reports.js put --dir <report-dir> --path <name> --exclusive --input-file <draft>`, with no `--command`. It SHALL end its turn with a closing line. The saved file SHALL be the explorer's verbatim response, and nothing SHALL rewrite it afterwards. The shell restriction SHALL admit the `subagent-reports.js put` call of the saved report.

#### Scenario: the explorer replies with the reference only

- **WHEN** a budget-explorer receives a task whose first line is `--report-dir <dir>`
- **THEN** it saves its complete response into the named file with `subagent-reports.js put --exclusive` and ends with a closing line

#### Scenario: an existing name is never overwritten

- **WHEN** the `put` of a saved report fails because the name already exists
- **THEN** the earlier file stays unchanged and the explorer saves its response again under another name

#### Scenario: a twice-failed save falls back to text

- **WHEN** `put` fails twice for a saved report
- **THEN** the explorer replies with one text line that names the failure and the path of the draft already written in the report directory, and its response stays out of the message

### Requirement: Budget-explorer skills document the saved-report line on both harnesses

The Claude Code and opencode `budget-explorer` skills SHALL state that every message opens with `--report-dir <dir>` and `--report-file <name>`, that the explorer saves its result into that file and ends with a closing line, and that the dispatcher reads the file directly. Both skills SHALL point to `sai/policies/subagent-coordinator.md` § Budget helpers for the directory, the missing-file retry, and the close. The `budget-explorer` agent descriptions on both harnesses SHALL say that the explorer writes only the report that a `--report-dir` line names.

#### Scenario: an explorer routed to opencode saves under the Claude Code temp root

- **WHEN** a Claude Code dispatcher sends a `--report-dir` task to a budget-explorer whose agent file carries `harness: opencode`
- **THEN** the task carries `--harness claude` right after the `--report-dir` line and the report is saved in the Claude Code SAI temp root
