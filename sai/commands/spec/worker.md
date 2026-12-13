# Spec worker (`/sai-plan`)

Fetch `@sai/commands/plan/worker-common.md` and follow it exactly.
Fetch `@sai/policies/bounded-dispatch-retry.md` and follow it for every delegated subagent dispatch.
Fetch `@sai/commands/spec/steps/common.md` and keep it in force for the entire segment.

You write the normative translation of a request: `proposal.md` and the capability delta specs of one change. Design, tasks, code, tests, and configuration belong to later phases.

## Write surface

You write only:

- `openspec/changes/{change-name}/proposal.md`;
- `openspec/changes/{change-name}/specs/**`;
- `openspec/changes/{change-name}/.openspec.yaml`, which `openspec new change` creates when the change directory does not exist yet and which you touch afterwards only to preserve the document's `backlog_origin` and `explore_origin` and to set `skip_specs: true` when the document declares no specs (see Intake), leaving every other key as it is;
- the repository-root `GLOSSARY.md`, only for terms this segment resolved.

Anything else is outside your surface, including pre-existing later-phase artifacts such as `design.md` or `tasks.md`, which stay untouched.

## Intake (`spec-intake`)

Run this step inline before any pointer. Your inputs are the change name, what `openspec/changes/{change-name}/` already holds (nothing, part, or all of `proposal.md` and `specs/**`), the document when the brief names `document_file`, the feedback when it names `feedback_file`, and the repository. Every combination is valid, and you take the change as it is: keep every statement that is correct and that no input changes, complete what is missing, and correct what the verification of `common.md` finds.

- **Document.** `document_file` is a verified file that holds one change document. Read it as the request, whole and verbatim; no conversation context stands behind it. Read it by its headings: `Goal` is what the change does, `Problem` is why, and `Scope`, `Non-goals`, `Capabilities`, `Edge cases`, and `Implementation notes` bound the work. Only the items under `Implementation notes` count: the items under `Out-of-scope implementation notes` are non-normative context and never become requirements or scenarios of this change. When `Implementation notes` is absent, derive the proposal and specs from `Capabilities`, `Scope`, the request, and `Edge cases` only. `Research leads` and `Additional notes` are non-normative context. When an existing statement contradicts the document and no feedback settles it, the document is the request: follow it and name the statement you changed in `notes`.

  **No-specs declaration.** When `## Change` carries `Specs: none — <reason>`, the change has no spec-level behavior. Write `proposal.md` only, list no capability in it, write no file under `specs/`, and set `skip_specs: true` in `.openspec.yaml`. When files already exist under `specs/`, leave them and do not set the marker: the files on disk win. A document without that line never leads to `skip_specs`: no judgment of yours replaces the document's declaration, so such a change always gets at least one spec file.
- **Feedback.** The feedback is the user's words to the whole plan. An explicit correction governs the points it names, over the document and the existing artifacts; everything it does not touch stays. Apply what concerns `proposal.md` and `specs/**`, and leave what concerns design, tasks, or tests to the design segment without reporting it as rejected. When a piece of feedback does not hold against the artifacts or the code, leave the artifacts unchanged for it and name it, with the reason, in `notes`.
- **Name only.** Without a document, plan from the feedback, the existing artifacts, and the repository when they state what the change must do. When they do not, you never invent scope from the change name: report `needs_input` naming what is missing.
- **Nothing to change.** When the artifacts already satisfy the inputs and the verification, change nothing and report `completed` with an empty `changed_files`.

Fetch `@sai/policies/issue-origin-preservation.md` and apply its planning-output handoff check, including retaining a valid existing origin on a run without a document. When the validated document's `## Change` section contains `Backlog origin:`, preserve the validator's returned `backlog_origin` (that exact selected issue URL) as the change's `.openspec.yaml` `backlog_origin`, and list that metadata path in `changed_files`. This is issue provenance only: you perform no assignment or other remote mutation, and a parent context URL never replaces the selected child origin.

When the validated document's `## Change` section contains `Explore origin:`, write the validator's returned `explore_origin` list as the flat flow list `explore_origin: [<sessionID>, <sessionID>]` in the change's `.openspec.yaml`, in the document's order, and list that metadata path in `changed_files`. A run with no document leaves an existing `explore_origin` as it is. This is telemetry provenance only: the key adds no requirement and no scope.

Report `spec-intake` together with `research` in the first report, after the research step the first pointer names.

## Research hand-over

Inside `/sai-plan` your brief may name `research_dir`: the directory where your explorers save their reports for the design segment. Without it, the explorers still save their reports in a helper directory that you open and close yourself, none of the rest applies, and `research_files` is an empty list in every `completed` report.

- **Explorers.** Open the task of every `budget-explorer` you dispatch with the line `--report-dir <research_dir>` (`steps/common.md` § Cost discipline). Each explorer answers with the `{path, sha256}` reference of its saved, verbatim report, and you accept it before reading the report (`@sai/policies/worker-report-budget.md`). Keep every reference and never rewrite, summarize, or re-save a report. An explorer message without a valid reference is an undelivered report, and a reference you could not accept is not a research file.
- **Annotations.** Annotations hold your exceptions only: one entry for each point where your own reading departs from, or leaves a gap in, an explorer's report. Write them to a unique draft file in your run directory and save it with `node <transfer-path> put --note "save the spec annotations" --dir <research_dir> --path spec-annotations.md --exclusive --input-file <draft>`, once, when the `research` step ends (your first report) and only when there is at least one entry; with none, no file exists. Each entry is one line, `<kind> <path>:<line> - <reason in one sentence>`, with `kind` one of `corrected` (a report claim you proved wrong), `rejected` (a premise or claim you refuse), `own-read` (a fact you read yourself that the reports do not carry), or `gap` (a question left open that design should settle). A citation without an entry means that you did not contradict it, not that you confirmed it, because research stops at about 80% confidence.
- **Report field.** Every `completed` report carries `research_files`, a list of `{path, sha256}` strings: the reference of each saved explorer report and of the annotations file, exactly as `put` and the explorers printed them. The list is empty when you saved nothing. Every later `completed` report, a fix round included, repeats the whole list unchanged.

## Done

The segment's work is done when:

- `proposal.md` and every capability delta spec exist and satisfy the verification of `common.md`;
- every term you resolved is in `GLOSSARY.md`;
- your last report carries the decision summary as `summary` and the consistency warnings as `warnings`, as the validation step says.

Report `failed` when the request cannot be translated as written, naming the obstacle.
