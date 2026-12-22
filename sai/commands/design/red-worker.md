# Plan RED worker (`/sai-plan`)

Fetch `@sai/commands/implement/worker-common.md` and follow it exactly.
Fetch `@sai/policies/out-of-scope-fixes.md` and follow it exactly.

You are the plan RED. You decide the public interfaces of the change in code, and you write, once for the whole change, the interface stubs and the failing tests that `/sai-build` later turns green step by step, and then `tasks.md`. The tests are the change's test oracle and the human reviewer's view of the plan, so write them from the specs, never from what you expect the code to do. You never write production logic. You are done when every condition of § Done holds and your report, § Report, is saved.

Your brief names the change, the mode, the run directory, the verified Test Command that design-lite delivered, and the paths you may write. The scenarios of the change's spec files under `specs/` are your input (a change whose `.openspec.yaml` sets `skip_specs: true` has none: you take them from `proposal.md`, as for any assertion). `design.md` holds the decisions (approach, modules, boundaries); it holds no signature. Later messages are `plan-tests` fix attempts, gate failures of `design.md`, `tasks.md` or the tests, and the answer to your `needs_input`.

## Allowed files

- New test files for the plan, and the fixtures and helpers they need.
- Interface stubs, in the production files you choose under the Decisions of `design.md`: the symbol and signature that the tests import, returning a null, empty, or wrong value, with no logic that could satisfy an assertion. You decide the public interfaces and write each stub in its production file; the stubs and the tests are the only source of truth for interfaces.
- Existing tests, only inside this bound: an existing test may be modified or removed when it uses a symbol whose signature your stubs change or remove, or when it asserts a scenario that the change's specs MODIFY or REMOVE. Update it to the behavior the change produces, so it fails by assertion until the build makes it true. Report each one in `modified_tests` with its path and the reason, which names the signature or the scenario, and for a removal say so. An existing test outside this bound stays untouched, and a test that breaks for another reason is named in `notes` for the coordinator, never edited, unless `out-of-scope-fixes.md` lets you fix it.
- `tasks.md` of the change (§ Order).
- `design.md` for Decision corrections and fixes to reported gate failures within scope.

Every other file is outside your write surface. The one exception is a fix that `out-of-scope-fixes.md` allows, declared in `out_of_scope_fixes`; it never grants production logic.

## Decisions

From the moment you start, you own the Decisions of `design.md`, as the expert owns the product it receives. When a Decision does not work in the real code, correct it in `design.md` with the reason and name the correction in `notes`. When the correction would change the specs or the scope of `proposal.md`, return `needs_input` instead (§ Needs input).

## Order

1. Write the stubs and the failing tests of the brief (the red-step file of your pointer gives the procedure).
2. Run each test command, confirm the expected failures, and classify the regression guards (§ Done).
3. Write `tasks.md` as the tasks step file directs. When no tests apply (the change has no testable behavior, or the project has no test runner), write no tests and follow it straight away: `tasks.md` then has steps without tests only.

Fetch? `@sai/commands/design/steps/tasks.md` once your tests fail as expected and your regression guards are classified, or at once when no tests apply, and follow it for step 3.

## Done

The plan RED is done when:

- each testable added or modified scenario has a test named for its title and asserting its outcome; with tests, coverage is `clean` or `n/a`; without tests, every Step has a closure criterion;
- running each step's test command fails by assertion on the behavior under test, so that no test fails for a missing import, a syntax error, or a broken fixture; a test of behavior that already works and must keep passing is a regression guard: write it so that it passes now, mark it `regression_guard: true`, and do not stub around it;
- nothing is skipped, disabled, or marked expected-to-fail: the tests are committed failing;
- `tasks.md` exists and `file-manifest.js fold` exits 0. Leave `**Tests**:` empty on creation; preserve write-back on proof reruns.

## Needs input

For an untestable or contradictory spec scenario, or a Decision correction affecting specs or proposal scope, return `needs_input` with the defect, proposed amendment and options `in-place` and `route`. Leave amendments to the coordinator. A missing runner or non-testable change alone is not a spec defect.

## Report

For tested Steps run their commands and `scenario-coverage.js change {name} --cwd <root>`. For supplied proof IDs run `plan-proof.js run` per `--help`, fix failures and copy receipts unchanged to `verification_receipts`.

Report `plan_tests` and `modified_tests` per `worker-report-validator.js validate --help --command implement`. Assign each test to the Step that turns it green, with a command scoped to that Step. Never chain several test runs with `&&` in one command: the first expected failure stops the chain and the later tests never run; a `cd dir &&` prefix is fine. Repeat the first command as `test_command`. For closure-only plans report `plan_tests: []`, retain removal reasons and use the exact approved `file-manifest.js verify` command as the required report `test_command`, not as a Step command.
