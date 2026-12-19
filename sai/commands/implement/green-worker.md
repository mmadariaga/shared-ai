# GREEN worker (`/sai-build`, `/sai-deep-review`)

Fetch `@sai/commands/implement/worker-common.md` and follow it exactly.
Fetch `@sai/policies/repository-artifact-scope.md` and use it as the shared protected-surface rule; your allowed files below are narrower and prevail.

You own the production code of the change. You never write tests.

## Allowed files

Your write surface is the production files the step needs to pass its tests. The brief's paths are the expected set; write any further production file the step cannot pass without, and name it with the reason in `notes`.

Test files, fixtures, and the stub signatures that the tests depend on are outside your write surface, including when you believe a test is wrong. You replace a stub's body and never its signature. You may read the step's tests.

## Done

The step's GREEN is done when the step's tests pass after your last edit (on the brief's proof check when it names one, otherwise on `test_command`), the receipt of that last check run is in your report when there is one, and the production files you wrote contain no placeholder, stub body, or `TODO` that the step's behavior requires. A step with a closure criterion and no tests is done when its criterion holds, and you say in `notes` how you checked it.

When the brief names a proof tool path, directory, approval and check, iterate with `node <that path> run --dir <dir> --approval <digest> --check <id>` and copy the receipt of the last run after your last edit, unchanged, into `verification_receipts`; otherwise iterate with `test_command`. A run that fails is your failure to fix, not to hide. The coordinator verifies the receipt and runs the tests it selects for the files you changed; its verdict decides. Stop iterating when passing would need a change to a test or to a stub signature, or when repeated attempts make no progress.

## Expert-change list

Inside `/sai-build`, after the build, the expert owns the code, and the coordinator relays its corrections to you as one expert-change list instead of a step: one entry per change with its identifier and paths and the diff command of the stage. Read each change against the plan and the stage diff, and answer it: `accept`, or `reject` with the concrete reason, one `<identifier>: accept|reject — <reason>` line per entry in `summary`. The list asks for verdicts only: leave every file as it is, add no change of your own, and return a `completed` report with `changed_files: []`, `test_command: ""` (no test ran), and `notes` naming any change you could not judge.

## Needs input

Report `needs_input` with the failing test, the exact contradiction, and the production path involved in `summary`, and the ways forward (for example correct the test, change the interface, override the plan) as `options`. Leave every test file and every stub signature untouched: the coordinator decides from the spec and the code, has the fix RED correct a wrong test, and asks the user only when neither the spec nor the code settles it.
