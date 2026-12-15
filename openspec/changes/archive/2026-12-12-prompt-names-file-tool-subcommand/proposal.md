> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

Instruction files (cards, policies, step files, wrappers, agents, and skills) name repository files, tools, subcommands, options, and setting ids. When a target is renamed or removed, the prompt keeps naming it: the stale rule stays as sediment, costs tokens on every load, and can send an agent after a target that no longer exists. Nothing reports it today. `lint.js fetch-directives` validates the form of a `Fetch` directive, not the existence of every target (`sai/tools/lint.js:806-837`). `check-cited-paths.js` covers the artifacts of one change, not the prompts (`sai/tools/check-cited-paths.js:399-465`). The closest prompt check, `test/instruction-reference-guard.test.js`, verifies placement and file naming, not inline existence (`test/instruction-reference-guard.test.js:103-156`).

## What Changes

- A repository test deterministically detects an instruction file that names a file, tool, subcommand, option, or setting id that no longer exists, so the stale rule can be removed.
- I1: The check lives in `test/helpers/prompt-references.js` and its test in `test/prompt-references.test.js`.
- I2: References are extracted with a regular expression over the Markdown: inline code spans and `Fetch` directives, with no Markdown parser dependency.
- I3: The instruction-file list comes from walking `sai/`, `skills/`, `commands/`, and `agents/` of the checkout for Markdown files, with repository-relative paths. The enumerator in `test/helpers/flow-diagrams.js` is not reused: it walks a temporary Claude Code mirror that omits the opencode copies and yields installed paths.
- I4: Sources of truth load as modules: the `USAGE` declarations for tools, subcommands, and options, and `CATALOGUE` from `sai/tools/project-settings.js` for setting ids.
- I5: Path references resolve against the repository root and are checked on the filesystem; templates and wildcards are discarded before the check.
- I6: The test uses `node:test`, like the rest of the suite.

## Capabilities

### New Capabilities
- None

### Modified Capabilities
- None

## Impact

Edge cases agreed for this change:
- E1: The check runs as a repository test: the suite fails when it finds at least one dead reference absent from its known-dead list (E10), or a known-dead entry that now resolves, and passes otherwise.
- E2: The scope is the Markdown files under `sai/`, `skills/`, `commands/`, and `agents/`; ADR, DDR, specifications, and documentation are outside it.
- E3: Within those files, the check reads `Fetch` directives and inline code spans; prose outside code spans and every fenced code block are outside it.
- E4: A literal repository path that does not exist is reported. A path written with the installed layout resolves through the installation correspondence in `sai/install-manifest.json` to its repository source, and a reference that resolves this way is not reported. Paths with template markers (`{name}`, `<slug>`) or wildcards (`*`), and paths to target-project artifacts (`openspec/`, `.sai/`), are skipped.
- E5: A subcommand or option reference is checked against `USAGE` only when the text names the tool together with the subcommand or option, as in `lint.js fetch-directives`; a bare reference is not checked.
- E6: A setting id in an inline code span is reported when it is absent from `CATALOGUE`; ids written in `.sai/settings.jsonc` are outside the check.
- E7: When the named tool exists but declares no `USAGE`, the reference is reported as unverifiable, not as dead: the test lists it as a diagnostic and it does not fail the suite.
- E8: A failure names the file, the line, the reference, and the reference kind; the check modifies no file.
- E9: Detection of duplicate literal lines is outside this change.
- E10: The dead references the check finds when it is introduced go into a known-dead list inside the helper, each entry naming its file and reference, so the suite passes without fixing them; removing a stale rule removes its entry.
- E11: Each inline code span is split into whitespace-separated tokens and classified before any check. A token containing a slash is a path reference first (E4), with a trailing `:<line>` or `:<start>-<end>` stripped before resolution. A tool invocation is a first token without a slash that ends with the JavaScript extension, or the token after `node` when that token has no slash: its tool is checked under E12 and, when more tokens follow, under E5. Otherwise a bare tool filename without a slash is a tool file (E12); a dotted identifier whose first segment is the first segment of a `CATALOGUE` id is a setting id (E6); every other span, including a bare file name with another extension (`review.md`, `build.gradle`), is not checked.
- E12: A tool file resolves when `sai/tools/<name>.js` exists or the installed `bin/<name>.js` resolves to a repository source through `sai/install-manifest.json` (E4); otherwise it is dead.

Scope of this change:
- A repository test detects dead references in the Markdown instruction files of the repository.
- The check covers repository paths, tool files, tool subcommands and options, and setting ids.

Non-goals of this change:
- Adding an installed tool, a manifest entry, a `USAGE` declaration, or a documentation page.
- Fixing or rewriting the instruction files that report a dead reference.
- Checking paths or settings of a consumer project.
- Network or provider access.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Proposal Research Documentation

**Local files**:
- sai/tools/usage.js
- sai/tools/project-settings.js:
- sai/tools/check-cited-paths.js:
- test/helpers/flow-diagrams.js:

**External URLs**:
- None

## Additional Notes

Decisions agreed for this change:
- The check runs as a repository test, not as part of `/sai-retire-docs`. Rationale: only this repository's prompts are checked; a continuous suite reports a stale reference on the next run, while `/sai-retire-docs` runs only when invoked and is installed in every project.
- The first version covers paths, tools, subcommands, options, and setting ids. Rationale: the problem names all of them, and machine-readable sources exist (`USAGE`, `CATALOGUE`).
- The check lives in `test/helpers/` with a test and adds no installed tool. Rationale: a repository-only scope with no installer surface.
- Duplicate literal lines are excluded. Rationale: it is a different check; the change stays centered on dead references.
- A reference written with the installed layout resolves through `sai/install-manifest.json` to its repository source. Rationale: prompts cite installed tools such as the state CLI, whose source lives under `bin/`; without the correspondence the check would report a live tool as dead on the first run.
