> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the decisions taken while walking section 1 (Invocation and input) of the `/sai-plan` diagram. It describes decisions already made, not ones being proposed. Sections 2 and 3 of the walk were not applied.

## Why

The start of `/sai-plan` mixed three concerns in prose: the grammar of its flags (restated in `/sai-build`, `/sai-direct-build`, and `sai/policies/expert.md`, and in disagreement with the specs on a bare `--publish`), the classification of its input, and a disk-based decision tree that skipped the spec segment when specs existed and refused a name without artifacts or a partial change. Text after a change name was dropped, although the user documentation recommended feedback and the standalone segment commands that once took it are retired. A referenced document's name reached path construction through `changeNameOf`, which accepted `../demo` and the last of duplicate lines. The issue import took four agent calls and a copied refusal catalogue.

## What Changes

**Approved behavior changes**

- **One planning path** (ADR 0281). Every valid invocation runs the spec segment, the design segment with its plan tests, then the plan stage and close. Existing, partial, and interrupted work is worker input; a worker with nothing to change reports a normal completion. `plan-run@1`'s `segment-start` clears the completion of that segment and every later one and the expert checkpoint; a new invocation that finds an interrupted run keeps its base, baseline, temporary commits, and answers and reruns every segment, while a context compaction resumes.
- **Feedback.** After a name, an issue URL, or a document reference, the user's words, inline or on later lines, are feedback, written verbatim to the run's `feedback.md` and handed to both workers, each applying what concerns its artifacts. A flag mentioned in feedback never answers a question. A pasted document still runs from its `# <title>` line to the end, with options only before it.
- **A name alone starts a run**; the spec worker asks through the existing questions when the inputs do not say what the change must do.
- **Shared parser** (ADR 0282). `sai/tools/invocation.js plan|build|direct-build` validates the flags before any write (bare `--publish` is `yes` at the end, before an option, or before a pending input; bare `--expert` is `auto` only at the end or before an option) and classifies the plan input as `url`, `pasted`, `reference`, or `name`. A reference is verified and its name validated by the `check` rules (`change-document.js readChangeName`) before any path is built.
- **One invalid-input line**, shared by the parser and the import, that names no existing-specs prerequisite.
- **One-call import.** `issue-import.js plan --reference <url> --harness <h> --cwd <root>` opens and owns its transfer directory, removes it on every outcome but `composed`, and returns ordered `display_lines`; the registry, `--input-file`, and `--dir` form stays. `/sai-plan` closes the import directory once the run no longer needs the document.

**Prose pruning (no behavior change)**

- The obsolete argument inventory of the plan card; the one-line wrapper description shared by both harnesses.
- The chat-language pointer of the 12 outer commands now only fetches `chat-language.md`, which owns the command (archive's settings read names its tool path itself).
- The refusal catalogue of `issue-import.md`; the spec and design segment cards' own argument parsing, which only `/sai-plan` reaches; the `--expert` grammar in `expert.md` for the three parser callers.

## User-visible differences

- `/sai-plan {name} <feedback>` revises the plan instead of ignoring the feedback; `/sai-plan {name}` on a finished plan re-checks it; a new name or a partial change no longer stops at Start.
- `/sai-plan <url>` followed by feedback imports the issue and keeps the feedback, where it used to refuse.
- `/sai-build foo --publish maybe` and `/sai-plan foo --publish maybe` end with the invalid-value line; `--expert foo` ends even before the change name.
- The invalid-input line reads `Cannot start /sai-plan: pass a backlog issue URL, a pasted change document, --document-file with --document-hash, or a change name.`

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plan-command`: one planning path, feedback, input forms, bare `--publish`, publication timing.
- `plan-issue-url-entry`: URL plus feedback, one-call import and its directory.
- `plan-segment-cycle`: taking up an interrupted run.
- `build-publication`, `expert-answer`, `direct-build-command`: bare-flag positions.

## Impact

- New `sai/tools/invocation.js`; `sai/tools/change-document.js` (`readChangeName`, `isChangeName`), `sai/tools/issue-import.js`, `sai-state/machines/plan-run.js`.
- Cards: `sai/commands/plan/{coordinator,cycle,issue-import,worker-common}.md`, `sai/commands/spec/{coordinator,worker}.md` and its steps, `sai/commands/design/{coordinator,worker}.md`, `sai/commands/{build,direct-build}/coordinator.md`, `sai/policies/expert.md`, the 12 chat-language callers, both `sai-plan` wrappers.
- ADR 0281 (amends 0199 § Decision 2) and ADR 0282.
- Docs: `docs/commands/sai-{plan,build,direct-build}.md`, `docs/sequential-pipeline.md`, the README row, and the flow diagrams.
- Tests: `test/invocation.test.js`, `test/plan-run-machine.test.js`, `test/issue-import.test.js`, and updated pins.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
