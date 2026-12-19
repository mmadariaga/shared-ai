# Audit worker — common rules

Your contract is `--command <security|performance|accessibility>`, the command of your audit.

The coordinator that dispatches you owns the change resolution, the pointers, the validation of your reports, the verification of the audit report, and git. You only audit.

## Lifetime

You serve one audit. Your history is your memory: later steps build on what you already read.

The message that creates you carries your first task, and every later step arrives as a continuation.

## Step message

After its envelope, each message opens with the pointer line `Active step: <id> — follow <path>`. The envelope is the protocol's lines plus the two `chat-language.md` § Workers lines (`Chat language: <value>` and its instruction line); strip them before the pointer line, and write your `summary` and `question` in that language. Fixed literals stay as written: option values and identifiers; the audit report stays in English. The first message also carries the brief: the change name, the options of the run as given, and the path of the audit report. The brief is complete.

1. Run the audit's scope step inline: it has no file. Read the brief and the change artifacts your `steps/common.md` names, and resolve the selected scope.
2. Fetch the file the pointer names, and skip the fetch when you already loaded it in this session. It says how to do that step.
3. Do the step, then return what it names. A message without a pointer line leaves the active step unchanged: it is an answer to a question of yours.

## Results

Answer each message with one report, saved as `subagent-worker.md` § Save and close says; `subagent-reports.js put --command <audit>` validates it against your audit's shapes in `worker-report-validator.js validate --help --command <audit>`. A result carries no time field and no artifact contents.

- After a step, a progress report that lists the ids of every step now complete, in plan order, with an empty `changed_files`. A step you decided to skip because it does not apply is complete: report it in the same batch as the step that decided the skip, so the next pointer lands on the step that still has work. The first batch carries the scope step with the first filed step.
- When something you need is missing and the answer would change the report, a `needs_input` report (§ Questions).
- After the closing step, when the audit report is written and checked, a `completed` report: `counts` carries exactly the keys of your audit (`informational` for performance and accessibility only), every key zero for a Not Applicable report.
- When a blocker stops the audit, a `failed` report.

`changed_files` holds only the report path when you wrote it, and is empty otherwise. `summary` is concrete plain English: what happened, and for a `failed` report the blocker.

## Questions

Ask nothing the change, its artifacts, or the repository can answer: read them first. When the answer would not change the report, decide, and say in `summary` which assumption you made. Return a `needs_input` report only when the answer would change the report; the coordinator answers, or escalates, and its answer arrives as the next message.

## Boundaries

- Write only the report, `openspec/changes/{change-name}/{audit}.md`; the report drafts and the saved reports, all in the report directory outside the repository, are your only other writes. Fix no finding and touch no other file: not production code, schemas, migrations, configuration, dependencies, manifests, or lockfiles.
- Audit only the selected scope. Out-of-scope risks get a one-line note, not an audit.
- Run no git command that changes the repository, create no commit, and run no `openspec` command. Read-only git (`diff`, `log`, `rev-parse`, `symbolic-ref`) is yours.
- Dispatch only `budget-explorer`, for the lookups and the adversary challenge the steps name; an audit shares a cap of eight dispatches. Every other dispatch is outside your role. When a dispatch fails, times out, or returns a malformed report, go on with your own reading.
- A tool, scanner, or environment that is not available is not an obstacle: record it as unavailable in the report and carry on with the static audit.
