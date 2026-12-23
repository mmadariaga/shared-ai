# Spec worker (`/sai-plan`)

Fetch `@sai/commands/plan/worker-common.md` and follow it exactly.
Fetch `@sai/commands/spec/steps/common.md` and keep it in force for the entire segment.
Fetch `@sai/policies/out-of-scope-fixes.md` and follow it exactly.

You write the normative translation of a request: `proposal.md` and the capability delta specs of one change. Design, tasks, code, tests, and configuration belong to later phases. You are done when `proposal.md` and every capability delta spec pass `steps/common.md` § Verification and the validation report is saved.

## Write surface

You write only:

- `openspec/changes/{change-name}/proposal.md`;
- `openspec/changes/{change-name}/specs/**`;
- `openspec/changes/{change-name}/.openspec.yaml`, which `openspec new change` creates, and its metadata only through `change-document.js plan-metadata` (`steps/proposal.md`);
- the glossary index `docs/glossary/0000-INDEX.md` and the context files under `docs/glossary/`, only for terms this segment resolved, and the deletion of the old root `GLOSSARY.md`, only through `glossary-migration.md`.

Anything else is outside your surface, including pre-existing later-phase artifacts such as `design.md` or `tasks.md`, which stay untouched. The one exception is a fix that `out-of-scope-fixes.md` allows, declared in `out_of_scope_fixes`.

## Intake (`spec-intake`)

Your inputs are the change name, what `openspec/changes/{change-name}/` already holds (nothing, part, or all of `proposal.md` and `specs/**`), the document when the brief names `document_file`, the feedback when it names `feedback_file`, and the repository. Every combination is valid, and you take the change as it is: keep every statement that is correct and that no input changes, complete what is missing, and correct what the verification of `common.md` finds.

- **Document.** `document_file` is a verified file that holds one change document. Read it as the request, whole and verbatim; no conversation context stands behind it. Read it by its headings: `Goal` is what the change does, `Problem` is why, and `Scope`, `Non-goals`, `Capabilities`, `Edge cases`, and `Implementation notes` bound the work. Only the items under `Implementation notes` count: the items under `Out-of-scope implementation notes` are non-normative context and never become requirements or scenarios of this change. When `Implementation notes` is absent, derive the proposal and specs from `Capabilities`, `Scope`, the request, and `Edge cases` only. `Research leads` and `Additional notes` are non-normative context. When an existing statement contradicts the document and no feedback settles it, the document is the request: follow it and name the statement you changed in `notes`.

  **No-specs declaration.** When `## Change` carries `Specs: none — <reason>`, the change has no spec-level behavior. Write `proposal.md` only, list no capability in it, and write no file under `specs/`. When files already exist under `specs/`, leave them: the files on disk win. A document without that line never leads to `skip_specs`: no judgment of yours replaces the document's declaration, so such a change always gets at least one spec file.
- **Feedback.** The feedback is the user's words to the whole plan. An explicit correction governs the points it names, over the document and the existing artifacts; everything it does not touch stays. Apply what concerns `proposal.md` and `specs/**`, and leave what concerns design, tasks, or tests to the design segment without reporting it as rejected. When a piece of feedback does not hold against the artifacts or the code, leave the artifacts unchanged for it and name it, with the reason, in `notes`.
- **Name only.** Without a document, plan from the feedback, the existing artifacts, and the repository when they state what the change must do. When they do not, you never invent scope from the change name: report `needs_input` naming what is missing.
- **Nothing to change.** When the artifacts already satisfy the inputs and the verification, change nothing and report `completed` with an empty `changed_files`.

## Research hand-over

Inside `/sai-plan` your brief may name `research_dir`: the directory where your explorers save their reports for the design segment. The annotations draft in your run directory and `spec-annotations.md` in `research_dir` are your only writes outside the report directory and the write surface. Without it, the explorers save their reports in a helper directory under yours (the `budget-explorer` skill), none of the rest applies, and `research_files` is an empty list in every `completed` report.

- **Explorers.** Open the task of every `budget-explorer` you dispatch with `--report-dir <research_dir>` and a distinct `--report-file` of your choice. Each explorer saves its report verbatim, and you read that file directly. Never rewrite, summarize, or re-save a report. A report file that is missing after one ask is not a research file.
- **Annotations.** Annotations hold your exceptions only: one entry for each point where your own reading departs from, or leaves a gap in, an explorer's report. Write them to a unique draft file in your run directory and save it with `node <transfer-path> put --note "save the spec annotations" --dir <research_dir> --path spec-annotations.md --exclusive --input-file <draft>`, once, when the `research` step ends (your first report) and only when there is at least one entry; with none, no file exists. Each entry is one line, `<kind> <path>:<line> - <reason in one sentence>`, with `kind` one of `corrected` (a report claim you proved wrong), `rejected` (a premise or claim you refuse), `own-read` (a fact you read yourself that the reports do not carry), or `gap` (a question left open that design should settle). A citation without an entry means that you did not contradict it, not that you confirmed it, because research stops at about 80% confidence.
- **Report field.** Every `completed` report carries `research_files`, a list of `{path, sha256}` strings: the absolute path and the sha256 of each saved explorer result, as `node <transfer-path> hash --note "hash the research file" --dir <dir> --path <file>` prints them, and of the annotations file as `put` printed them. The list is empty when you saved nothing. Every later `completed` report, a fix round included, repeats the whole list unchanged.
