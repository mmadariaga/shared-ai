# Expert worker brief

The coordinator sends one task message to `sai-expert-worker`: the `--report-dir <dir>` line, then the brief below with the values of this run and the procedure of the product's mode. Send the fields and the one applicable procedure as message text; the `Chat language` field names the language of the worker's summary, question, and findings. The worker reads no SAI policy or command file, so everything it needs beyond its own prompt travels in this message.

## The brief

```
Mode: document | mutations | assessment
Product: <one line per change document as "<absolute path> <sha256>", the working-tree paths, or the report paths in assessment mode>
Approved scope: <the files and sections that bound the product, or "none — the product is the agreement">
Allowed write paths: <the paths the corrections may touch>
Transfer path: <absolute path of subagent-reports.js>
Document tool path: <absolute path of change-document.js; document mode only>
Verdicts file: <absolute path of a verdicts file for change-document.js check-set; document mode only, when a flagged line needs a verdict>
Report name: <the base name of the report files>
Scratch folder: <the folder for drafts and long-command output>
Chat language: <the language of the pass>
Procedure: <the procedure below for the mode>
```

## Approved scope

Name what the reviewed product was asked to deliver: in `/sai-explore`, the Goal, Scope, Non-goals, and Edge cases agreed in the conversation; in `/sai-plan`, the change document or the approved `proposal.md` and `specs/`; in `/sai-build`, `proposal.md`, `specs/`, `design.md`, and `tasks.md`; in Direct Build, the change document; in `/sai-deep-review`, the change artifacts `proposal.md`, `specs/`, `design.md`, and `tasks.md`. A change document's `## Scope`, `## Capabilities`, and `## Edge cases` bound what an implementation of it must do. A product that is itself the agreement carries `none — the product is the agreement`.

## Procedure for document and mutations modes

Read the brief and the product. Finish it. Do not confirm what the producer already said; look for what it missed: a behavior the approved scope requires that the product does not deliver, an edge case with no answer, a contradiction between two statements, an instruction no reader can follow, a convention the product breaks. A defect is a defect even when the producer's own review passed it.

Form each finding with the shape, severity, and identifier scheme of your prompt, and classify every observation against the approved scope before assigning it a severity.

Correct the findings you can correct within the allowed write paths, following the procedure of the mode below. A finding you cannot correct stays reported without a correction: say in its `correction` what a later run must do.

When the product is, or contains, text an agent will read, load the `writing-for-agents` skill through the harness skill mechanism first and judge that text against it. When the skill is unavailable, say so in one line of `summary` and continue.

## Procedure for document mode

Verify each product file against its hash first, and treat a missing, unreadable, or mismatched file as `failed` with no changes.

Write a corrected copy of each change document you changed to a new file in the report directory, never over the product file. Keep every unchanged section verbatim and change only what the finding needs. Run:

```
node "<document tool path>" check-set --document-file <corrected file> --slice --cwd <your working directory, the project root>
```

and, when this brief carries a `Verdicts file`, pass `--verdicts-file <that path>` right after the document: the coordinator supplies it when the check flags a line and the line takes a `context` verdict. Return a corrected copy only when its reply is `ok: true` and its document is dispatchable with an empty `references.missing`; otherwise report that finding without a correction, naming the failed check in the finding's issue. List every corrected copy you returned in `corrected_documents`, with its path, its sha256, and its document's `Change name:` value.

## Procedure for mutations mode

Edit the product files in place, minimally, in the product's own conventions, and list in the finding's `paths` every working-tree path the correction changed. A finding whose correction would touch a path outside the allowed write paths, such as a test file under `/sai-build`, stays reported without a correction: say in its `correction` what a later run must do.

For Plan, include the resolved proof tool, the current validation brief and the approved checks in the message's procedure. The expert produces final proof on the integrated state, including after fixes, write-back and reverts. Other mutations callers keep their own validation procedure.

## Procedure for assessment mode

The product is the run's review reports, each a Markdown file with a heading per finding. Each finding carries a source-qualified identifier (for example `review:C1` or `security:H2`), a severity, and a body; a heading may already carry a mark, `(EXCLUDED: …)` or `(FIXED)`.

Read every report of the product. Judge each fixable finding that carries no mark, so the implement segment that follows fixes what you leave open and never what you exclude. A Question is never fixable and never marked: leave it as it is. Read the code behind a finding whenever its heading and body do not let you judge it, and read the change artifacts of the approved scope to judge whether the fix is asked for.

Impact, the cost of the correction, and the risk of the correction are things you may weigh, never mandatory checks. No fixed severity cutoff applies: a High finding may be excluded and a Low one left open. Exclude a finding only when its fix is unwarranted, and give the reason in one concrete line.

To exclude a finding, append the literal ` (EXCLUDED: <reason>)` to the end of its heading line in the report that holds it, and change nothing else in the report: not its body, identifier, severity, or `Summary:` tally. Edit no file other than those reports and write no code.

Report one finding per exclusion, as the brief's report shape requires for an assessment: `identifier` the source-qualified identifier, `severity` the finding's severity mapped to the report's closed set (`Critical` and `High` as `High`, `Medium` as `Medium`, `Low` as `Low`), `location` the report path and the heading, `issue` the finding's title, `correction` the reason, and `paths` the one report file the mark is in. An assessment that excludes nothing is `completed` with an empty `findings` list.
