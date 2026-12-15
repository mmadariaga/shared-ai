> **POST-HOC RECORD** — This proposal records the approved agent ↔ subagent protocol decisions P.1, P.2 and P.4–P.8 (P.3 keeps subagent cache warming as it is), applied on top of `build-run-and-close-review`. Specs were edited in place; ADRs 0294–0297 record the qualifying decisions.

## Why

The protocol between a coordinator and its routed workers cost more calls, turns and rules than its guarantees needed. Every routed worker spent a first turn answering `event: ready` before receiving its task, although both harnesses return the handle at launch. Each coordinator card restated the same create, receive, watch, recover and dispose cycle, with drift between cards. The report watch was stopped and relaunched around every result. A worker learned that its report broke the closed schema only after a coordinator round trip that spent an obstacle attempt, and a separate `live` call ran before every save. Implement created `resume` workers after a compaction while the recorded old ones could still be alive. The report tool's name, `transfer.js`, did not say what it was for.

## What Changes

**Start with the task (P.1)**

- Every routed worker is created with its first task in the creation message; no `event: ready` turn, no ready-only prompt (the worker matrix rejects `dispatchPrompt`; bindings create with `prompt: "<first message>"`).
- The handle is held from launch on all four routes; `opencode-dispatch.js start` writes the first streamed `sessionID` to `<input-file>.session` while its turn runs.
- The no-commit guard snapshot precedes worker creation (`/sai-commit`, `/sai-backfill`, Direct Build's implementer at Step 1). Implement records `record ref=worker` right after creation.
- The failed-ready-turn fallback of both dispatch policies becomes a one-time native fallback for a first turn that never reached the other CLI; any other failed first turn is an ordinary failed turn.

**Report tool (P.2, P.5, P.7)**

- `sai/tools/transfer.js` is renamed `sai/tools/subagent-reports.js`; the installer retires the old installed copy on both harnesses.
- `put --command <name>` validates the draft with the same validator as `receive` and writes nothing when it is invalid; a `progress-*` target is always validated as a progress report.
- `put` answers `state: retired|gone` before validating; the worker liveness guard no longer calls `live` before a save.

**One cycle, one watch (P.4, P.6)**

- Both binding templates carry the generic coordinator cycle once and load the receiver policy before their first creation; the coordinator cards keep only their own data (commands, envelope lines, writable paths, report names, run-state records, hand-overs, dispose points, exceptions such as archive's correction backfill worker).
- One report watch per live report directory, launched with the first message, kept across results, stopped only in the dispose batch of its last worker; a silence with no message outstanding is no obstacle. A card whose writable paths change per message relaunches the watch with the new file.
- Load gaps closed: Deep Review's Assessment fetches the expert binding; Build's stage fetches the GREEN binding before creating a build worker.

**Expert and resume (P.5, P.8)**

- An invalid expert report goes back once to the same expert; a second one, or a missing or failed report, takes the caller's existing outcome.
- Implement's resume disposes the role's recorded handle (stop call and `retire-handle`) before creating the `resume` worker.

## Shared callers

- Every routed worker and its coordinator: spec, design, plan RED, fix RED and GREEN (Implement under `/sai-build`, `/sai-deep-review` and Direct Build), review (review segment and Build's patch-mode stage), security, performance and accessibility, commit, archive, backfill, merge, the Direct Build implementer, and the expert of Plan, Build, Deep Review, Explore and Direct Build.
- Budget agents keep their handshake-free start, their `put` without `--command`, and no liveness guard; only their dispatcher-side watch wording is aligned.
- Cross-harness routing in both directions and `dispose-shells.js` keep their behavior.

## Guardrails

- No worker runs before its guard window opens, and every handle used for continue, stop, `retire-handle` and the handle check comes from the tool or the harness.
- `put --command` never writes an invalid terminal report; the coordinator still validates every report in `receive`.
- Hung-worker and lost-report detection are unchanged while a message is outstanding; a watch is stopped before its directory closes.
- Subagent cache warming is unchanged (P.3); only its ready mentions are gone.
- The `/sai-build` section 3 decisions (3.1–3.16) stand, including the revert guardrail of a failed expert stage.
