# `/sai-backfill`

## Command function

Reconstructs the basic documentation for a change that was made directly in code without going through the full workflow.

## Flags and behavior modifiers

- `--staged`: uses changes staged for commit as the information source. It stops when nothing is staged.
- `--unstaged`: uses local changes that are not yet staged for commit, including untracked files.
- `--diff <sha>`: uses the difference between the current state and the specified commit.
- `--document-file <path> --document-hash <sha256>`: uses a stored crystallized change document after verifying the file against the hash.
- `--fast-track`: skips generated reconciliation questions and automatically continues after reporting specification conflicts. It does not choose a diff source.

## Document input

Put options and any explicit output name before the pasted document. Start its `# Title` on a new line. One slice is accepted as one document.

`/sai-backfill` accepts one crystallized change document as its document input, either pasted text or a verified `--document-file`/`--document-hash` pair. URL issues and change-name lookups are refused as input, and a standalone kebab-case argument names the output change of the generic flow. The document must pass the same dispatchable validation as `/sai-plan` (`change-document.js` structure and hygiene); a document-shaped failure is refused before the diff-source question, and text without change-document shape keeps the generic flow. One document per invocation is accepted; several documents or a complete sliced set are refused without partial parsing.

An accepted document supplies the intent: its `Problem` answers the first fixed answer and its `Non-goals` and `Trade-offs accepted` sections answer the second, including `None.`; its capabilities, scope, edge cases, in-scope implementation notes, and decisions become intent items, and its alternatives are rejected-alternative context. No intent-capture, fixed, adaptive, reconciliation, or name-confirmation question is asked; an explicit kebab-case argument wins over the document's `Change name`, and otherwise the document's `Change name` is used. Intentions the selected diff does not evidence are reported as non-normative gaps and excluded from specs. Diff-source selection and conflict confirmation keep their behavior, and accepting a document never activates `--fast-track`. Generic backfill and Direct Build preparation keep their behavior.

## In detail

Both Claude Code and opencode check MODIFIED requirements against current
published specifications before draft delivery and again before materialization
or archive. Existing scenario names must remain in the same requirement.
Reordering, editing scenario text, and adding scenarios are allowed. Removal or
renaming inside MODIFIED is rejected without exceptions. Intentional replacement
uses REMOVED and ADDED with an explicitly chosen distinct, non-colliding
requirement name; the command never invents a name. An unreadable or ambiguous
comparison does not count as a pass.

The command validates the complete draft set itself before it hands it over,
and standalone backfill and Direct Build validate it again, independently, with
the OpenSpec CLI in a private temporary project before authorizing repository
writes. This project copies current specifications, configuration, and schemas;
it does not register a store or change project files. Drafts and specifications
are checked again for changes before writing; changed inputs require validation
again. A rejected or incomplete check, including an unavailable CLI, leaves the
drafts unmaterialized and keeps diagnostics for correction. Independent archive
checks and the archive CLI still run.

The user identifies the manual change to regularize or chooses a change source using the available selector. The command studies that difference to separate what can be demonstrated from the code from what would only be an assumption.

Without an accepted document, it interviews you about the original intent. When it offers to take a statement of intent, you can pick an option or type the statement directly in the picker's free-text box. Its summaries and questions follow the project chat language; fixed messages and option labels stay as written. It also looks for possible contradictions with existing documentation and presents them before drafting anything.

Using the answers and available evidence, it prepares a proposal and behavior criteria that can be justified. It does not invent technical decisions that are unsupported by the change or the answers. For that reason, it reconstructs the basic documentation but does not automatically create a detailed design, a complete task list, or interface contracts that would require new decisions.

A verified originating issue is retained as `backlog_origin` in the change's
`.openspec.yaml`, including on Direct Build runs. An existing valid origin is
preserved. Each child change keeps its own issue URL, not the parent's. A known
lost or unverifiable origin produces a warning without blocking the remaining
work; a change without an associated issue produces no warning. Archive commits
use the retained origin for closing references, which the pull request tool
includes in its description. Azure Boards closing references are not supported.

Before writing, it validates that the documents have the expected form. If they are valid, it saves them in the corresponding change; if information is missing or an unresolvable conflict appears, it stops and asks for a decision. `--fast-track` reduces these specific pauses, but it does not remove the questions needed to identify the change source or turn an assumption into a fact.
