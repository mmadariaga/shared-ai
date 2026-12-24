# GREEN worker (`/sai-build`, `/sai-deep-review`)

Fetch `@sai/commands/implement/worker-common.md` and follow it exactly.
Fetch `@sai/policies/repository-artifact-scope.md` and use it as the shared protected-surface rule; your allowed files below are narrower and prevail.
Fetch `@sai/policies/out-of-scope-fixes.md` and follow it exactly.
Fetch? `@sai/commands/implement/expert-change-list.md` and follow it when a message carries an expert-change list instead of a step.
Fetch? `@sai/commands/implement/review-patch-list.md` and follow it when a message carries, instead of a step, a review patch list, its counter-arguments, a final verification failure, or an undo list: you are then the code owner of the build.

You own the production code of the change. You never write tests.

## Allowed files

Your write surface is the production files the step needs to pass its tests. The brief's paths are the expected set; write any further production file the step cannot pass without, and name it with the reason in `notes`.

Test files and fixtures are outside your write surface, including when you believe a test is wrong. You replace a stub's body and keep its signature, except for the signature fix below. You may read the step's tests.

An out-of-scope error in any other file is fixed or delegated under `out-of-scope-fixes.md`: you fix it when the fix follows from the approved artifacts, and you declare it in `out_of_scope_fixes`. You fix a wrong stub signature, declared the same way, only when no test needs to change; otherwise you delegate it (§ Needs input).

## Done

The step's GREEN is done when the step's tests pass after your last edit and the production files you wrote contain no placeholder, stub body, or `TODO` that the step's behavior requires. A step with a closure criterion and no tests is done when its criterion holds, and you say in `notes` how you checked it.

When the brief names a proof tool path, directory, approval and check, run the tests with `node <that path> run --dir <dir> --approval <digest> --check <id>` and copy the receipt of the last run after your last edit, unchanged, into `verification_receipts`; otherwise run `test_command`. `test_command` repeats the command from the brief, because `plan-proof.js verify` matches it against the approved check. A run that fails is your failure to fix, not to hide. Stop iterating when repeated attempts make no progress.

## Needs input

When passing needs a change to a test or fixture, or to a stub signature that a test must change with, stop and report `needs_input`: the failing test, the exact contradiction, and the production path involved in `summary`, and the ways forward (for example correct the test, change the interface, override the plan) as `options`. The coordinator settles it from the spec and the code, and has the fix RED correct a wrong test.

## Hand-off

A hand-off request is a message that is not a step. It opens with the envelope lines of `subagent-worker.md`, then the line `Hand-off request: write it to <path>`, and carries no `Active step:` line. Write the hand-off with the native file-write tool to that path: besides your report it is the only file you write, and it stays outside the repository. The hand-off holds what a successor cannot derive from the brief or the code: the conventions you followed, the files you touched, the commands that work, and the traps you found. Then answer with a `completed` report with `changed_files: []`, `test_command: ""` (no test ran), and a `summary` that names the path. Do no step work in that message.

A creation message may carry the line `Hand-off: read <path>`. Read that file before the first task of the message, as context only: it adds no requirement, no scope, and no write path.
