# ADR 0360: The Direct Build worker start runs through one facade, and the store enforces the backlog assignment

<!-- adr-index: refs 0294; refs 0321; refs 0338 -->

## Status

Accepted. Refs ADR 0294, whose rule that a worker starts with its task and after its guard window opens the facade keeps; ADR 0321, which made `invocation.js direct-build` the verified entry of `/sai-direct-build`; and ADR 0338, whose `apply-assignment` stays with the model.

## Context

Between the start of the Direct Build route and the implementer dispatch, the coordinator ran about 18 actions, and only the expert question and the backlog assignment needed model judgment. A recorded `/sai-explore` session spent about 20 turns and 26 shell commands there: block export, `verify-file`, `get expert.build`, `mkdtemp`, two snapshots, the dirty baseline, the report directory, about 8 `direct-build-run@1` emits, `wait.js begin`, four path resolutions, and four `--help` calls for emit forms the cards described only in prose. Every turn carries the whole context, so the cost grew with the number of turns. In the same session the implementer started without the assignment the user had answered, because the assignment was a conditional `Fetch?` in prose and nothing blocked the dispatch without it.

## Decision

`sai/tools/direct-build.js` groups the deterministic mechanics of a worker start in single calls around the steps that need model judgment. The implementer slice delivers `prepare` and `launch`; the backfill worker start extends the same tool with `backfill-prepare` and `backfill-launch`.

- `prepare` exports the change document (explore caller), runs `verify-file`, opens the run directory, records `start`, and reads `expert.build`. It returns the document pair, the run directory, and the expert value, or `needs: expert-question` when the setting is absent or invalid. It is split from `launch` because the backlog assignment reads the exported document and may ask the user.
- `launch` takes the slice snapshot and the dirty baseline, opens the report directory, records the fields, the `expert_answer`, and the `build-implement` checkpoint, writes the creation message to `message-1.txt` in the report directory, and takes the no-commit-guard snapshot as its last action. It returns the message ready to send, and builds the warming switch line itself, only for a native route with warming on, so the dispatcher reads no part of `cache-warming.md` for the first message.
- The assignment is enforced by the store: `direct-build-run@1` gains the field `assignment` (`done`, `skipped`, or `n/a`), cleared at each `start` and required by the `build-implement` checkpoint, so `launch` refuses (`assignment-pending`) and the checkpoint is rejected until the record exists, `auto_continue` slices included. The assignment itself and its questions stay with the model (`backlog-assignment.md`), because `apply-assignment` calls the provider and its `uncertain` recovery belongs with the user.
- Both callers use the facade. `/sai-explore` names `--session` and `--change` and keeps its run state in the store. `/sai-direct-build` names the verified document pair, has no store, emits nothing, and requires no assignment; it carries the run directory and the completed-step references across retries.
- A second call after a partial failure skips each step whose fact the store already holds, keeps the stored `base_sha` and `slice_snapshot`, and retakes only the guard snapshot. `Resume Direct Build` and a worker replacement keep their current steps.
- The bindings gain an optional `warmingAddendum` in the worker matrix, so only the Direct Build binding states that the facade supplies the switch of the first message.

## Alternatives Considered

- One call that also assigns: rejected because it brings the provider network calls and the `uncertain` recovery into the start facade and makes idempotence harder.
- A mechanics-only facade with the export kept outside: rejected because it saves fewer calls and draws a less clear boundary than `prepare` and `launch`.
- Keeping the assignment as a prose step with stronger wording: rejected because the prose step is what the recorded session skipped.

## Consequences

The start needs far fewer turns and no `--help` discovery, at the price of cards that depend on a tool whose JSON contract they must follow. A checkpoint of an older run state that lacks `assignment` is refused until the record exists.

The backfill worker start joins the facade with the same guarantees (`backfill-prepare` and `backfill-launch`). `backfill-prepare` takes the implementer's owned paths as a `--paths-file` written by the coordinator, because the store holds no owned-path set and `/sai-direct-build` has no store. It validates the whole list against the slice snapshot and the dirty baseline before `git add` and refuses the whole list on one bad path. It returns the `no-specs|worker` decision as `backfill_route`, so `route` keeps its dispatch-route meaning from `launch` and the store field `route` of `direct-build-run@1` keeps its name. `backfill-launch` is refused until `backfill-prepare` succeeded and on the `no-specs` route, and takes the guard snapshot last. The backfill binding, shared with `/sai-backfill` and `/sai-archive`, carries a `warmingAddendum` paragraph that applies only to the worker that `backfill-launch` creates.

## Provenance

Change `direct-build-implementer-start-facade`, decisions "The implementer start is split into two calls, `prepare` and `launch`", "The assignment is enforced by the store", and "`launch` builds the warming switch line", and change `direct-build-backfill-start-facade`, decisions "The backfill start joins the facade", "`backfill-prepare` receives the implementer's owned paths as a `--paths-file`", "The `no-specs|worker` decision is returned as `backfill_route`", and "The facade-supplied warming switch reaches the backfill worker through a `warmingAddendum`".
