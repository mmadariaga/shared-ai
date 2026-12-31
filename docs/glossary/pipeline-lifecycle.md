# Pipeline lifecycle

The lifecycle phases, command roles, segments, and routing vocabulary of the sai-* pipeline.

## Language

**Backfilled Change**: "An OpenSpec change reconstructed post-implementation by `/sai-backfill`, with `backfilled: true` written to `.openspec.yaml` and contractually forbidden from producing `design.md`, `tasks.md`, or `implementation.md`."
*Avoid*: post-hoc change, retroactive change, reconstructed change

**Build Command**: "The un-numbered `/sai-build` command (cards at `sai/commands/build/`) that chains the implement segment, the expert stage, the review stage in patch mode, a final verification, and one squash commit, in one session for a disk-resolved change name, with no approval between segments. Not the explore crystallization-close **Direct build** lane (`direct-build` / `sai-direct-build-worker`)."
*Avoid*: sai-9-build, implement-apply macro, batch apply, build worker, Direct build, direct-build, sai-direct-build-worker

**Plan Command**: "The un-numbered `/sai-plan` command (cards at `sai/commands/plan/`) that chains the spec segment and the design segment as **Segments** in one session from a change document or a change that already has its specs, with no approval between segments; the spec segment and the design segment are always unattended goal-driven commands outside the shared orchestration."
*Avoid*: plan pipeline, sai-0-plan, interactive spec, supervised spec phase

**Segment**: "One phase run inside a composition, such as the spec or design segment of `/sai-plan`, whose coordinator card is followed in the composing session and whose artifacts on disk are its only interface to the next segment."
*Avoid*: sub-command, stage, step

**Start check**: "The step of an unattended `/sai-plan` or `/sai-direct-build` start that compares the current branch with its freshly fetched upstream before any agent starts, so that a branch that is only behind gives the change the upstream commits, and that reports a base it could not update or confirm (`unattended-run.md` § Start check)."
*Avoid*: upstream check, base check, pre-start sync

**Assumption**: "An answer the coordinator of a plan **Segment** gives to a worker question, recorded with its source in the run directory and the closing report only."
*Avoid*: auto-answer, decision record, persisted note

**Direct build**: "The explore crystallization-close selector lane with route id `direct-build`, visible label `Direct build`, and managed implementer `sai-direct-build-worker` (matrix phase/binding `direct-build`); code-first unattended implementation from a change document, followed by backfill and archive under `--direct-build-prepare` / `--direct-build-execute`. It is the only unattended route of `/sai-explore`, distinct from `/sai-build` / `meta-build`."
*Avoid*: Auto, autofast, auto-fast, Direct Build - Unattended, direct-build-unattended, Build - Unattended, build-unattended, sai-build

**Dirty baseline**: "The paths already modified before a run starts, which the run does not stage."
*Avoid*: none

**Chained Phase Composition**: "Retired with `sai/orchestration/composition.md` (ADR 0200): the **Orchestration Core** rule set that once let one supervising invocation run an ordered sequence of **Phase Adapter**s. No command chains phase adapters any more; `/sai-plan`, `/sai-build`, and `/sai-deep-review` follow coordinator cards as **Segment**s of one session."
*Avoid*: pipeline supervisor, explore Auto chain, multi-command batch, phase pipeline (unqualified)

**Command Card**: "The self-contained source folder for one `/sai-*` command, shaped as a routed card or a utility card and extending shared root protocols without duplicating them."
*Avoid*: command bundle, command package, command body tree

**Closure Reminder**: "The concise, stage-aware actionable closure line that a successful `sai-explore` turn appends while the current idea's **Closure State** is `active-uncrystallized` and no genuine unresolved question remains — naming the token that advances the staged pre-crystallization progression from the user's current stage (`next-step` at stages 1–2, `next-step` and `crystallize` at stage 3) and never emitted at the `Crystallize` stage, whose entry is the crystallization itself."
*Avoid*: fallback reminder, crystallize reminder, closing line, closure message

**Command Bootstrap**: "Retired: the per-command card at `sai/commands/{name}/command-bootstrap.md` that once held the behaviour-skill loads and worker binding, loaded after a **Harness Boot Adapter**. No command folder has one; each `coordinator.md` or `body.md` loads for itself what the bootstrap used to load."
*Avoid*: launcher card, boot card, wrapper body, phase launcher

**Closure State**: "The chat-scoped lifecycle classification of an explored idea as active-uncrystallized, crystallized, or discarded, used to determine whether a successful `sai-explore` response requires an actionable ending."
*Avoid*: response state, closure status, idea status

**First Filed Step**: "The first step of a linear step machine whose `follow` is a file — the second step in every current machine — whose **Next Pointer** `sai-state reset` returns and the coordinator sends as the first line of the post-ready task disclosure."
*Avoid*: first step, first real step, startup step

**First Segment**: "The part of a slash-leading reference token before its second slash, or the whole token when it has no second slash, without a trailing line suffix such as `:12`; `/zone` in `/zone/pantry`, `/search?q=x` in `/search?q=x`."
*Avoid*: root segment, leading segment, path prefix

**Machine Registry**: "The code registry of hosted state machines backing the stage machine platform, where each entry defines `initialState`, `transition`, and `project` and adding a machine is a module plus one registration line."
*Avoid*: machine list, model registry, machine catalog

**Next Pointer**: "The pointer-only transition output (`{follow, hint}`) naming the step file the caller must fetch next, under a fixed minimal template with path interpolation."
*Avoid*: active step line, instruction block, rendered step

**Phase Adapter**: "Retired with the **Orchestration Core**; no card declares one. Historically: the per-routed-phase field set consumed by the shared command runner — initial worker envelope, dispatch and continuation operations, permitted nonterminal extensions and handlers, replacement-reconstruction fields, `terminal_navigation`, and optional static `progress_plan`, `step_machine`, and `recovery_policy` — that supplies phase-specific behavior without reimplementing lifecycle mechanics. `progress_plan` controls visual task-list rendering; `step_machine` independently controls just-in-time worker instruction routing."
*Avoid*: harness boot adapter, command card, standalone invocation shell, phase shell

**Phase Policy**: "Retired with the **Orchestration Core**: the design-only or implementation-only rules once layered by a phase worker contract over its shared lifecycle. Each worker card now states its own rules."
*Avoid*: lifecycle core, shared phase logic, conditional worker branch

**Pipeline Selector**: "The two-option `Direct build` / `Plan` native picker emitted in the shared batch of every `sai-explore` crystallization turn — the explicit user act that authorizes the selected route, and, after a clean Direct build slice completion while pending slices remain, re-presented as a per-slice authorization gate rather than a one-time authorization for the entire crystallized set."
*Avoid*: start-pipeline, start-pipeline token, pipeline token, auto picker, pipeline prompt

**Progress Event**: "An additive, non-terminal lifecycle event a routed planning worker returns to report completed step ids, carrying exactly `step_ids: string[]` and `changed_files`, with no time field, structurally modelled on the design notice."
*Avoid*: progress payload, status update, tick, notice variant

**Proof Channel**: "The approval and the broker process that let checks be signed: the Plan approval of the exact check commands and the broker started in the background, whose key fingerprint binds the receipts of a Plan run."
*Avoid*: proof pipe, signing channel, approval channel

**Receipt**: "The signed result of a check that a producer ran, carried in `verification_receipts` of a completed Plan producer report and verified by the coordinator against the approval."
*Avoid*: proof result, check result, verification output, evidence record

**Received At**: "The ISO-8601 instant `received_at` — local wall-clock time with its numeric UTC offset, read once per invocation — emitted as the first key of every JSON response of `sai-state` and `worker-report-validator.js validate`, recording when the CLI received the invocation."
*Avoid*: timestamp, emitted time, event time

**Readiness Statement**: "The one-line maturity judgment that an explored idea is solid enough to crystallize on request — emitted at most once per stable idea, folded into the **Closure Reminder** line rather than emitted separately, and never satisfying the actionable closure on its own."
*Avoid*: readiness signal, solidity line, maturity notice

**Later Selector**: "Retired: the native picker that once followed the implementation-details question with `next-step` and `discuss-ideas-feedback`. The implementation-details question is answered in text only, and a bare `next-step` in text advances the stage."
*Avoid*: later native stage selector, implementation-details selector

**List Stage**: "An explore stage that agrees a numbered list with the user in text: the edge-case review (`Review edge cases`) or the implementation-details stage (`Implementation details`), each closed only by confirming its displayed list."
*Avoid*: list step, agreement stage, list question

**Maturity Selector**: "The optional native picker that follows the maturity question offering to move to `Review edge cases`, with `review-edge-cases` and `keep-iterating`; the only stage-navigation selector left after the **Later Selector** was retired."
*Avoid*: maturity picker, review-edge-cases picker, maturity native selector

**Ready**: "The trivial first worker return reporting availability to receive the task, carrying no expensive work."
*Avoid*: handshake, acknowledgement, progress event

**Closure Criterion**: "The checkable completion condition of a `tasks.md` step that has no meaningful test (documentation, prompts, configuration); GREEN satisfies it and the review checks that it holds."
*Avoid*: acceptance note, done condition

**Routing Category**: "One of the seven tokens (`frontend-ui`, `frontend-code`, `backend`, `data`, `infra`, `docs`, `other`) on a step's `**Routing**` line naming the kind of work the step performs, judged by its purpose; `other` is used only when no category fits and carries a parenthetical note."
*Avoid*: routing layer, routing discipline, step layer

**Routing Context**: "One of the three tokens (`small`, `medium`, `large`) on a step's `**Routing**` line stating how much the implementer must load: instructions, files to read or touch, and prior information."
*Avoid*: context window, step size, routing scope

**Routing Difficulty**: "One of the three tokens (`low`, `medium`, `high`) on a step's `**Routing**` line stating how hard the step is for the implementer to finish from its plan, its tests, and the signatures of `design.md` `## Target State`; the implement segment uses it to decide how much production code to write, and an unsure design chooses the higher value."
*Avoid*: routing complexity, effort estimate, step complexity

**Routing Line**: "The per-step `**Routing**: category=<category> · context=<context> · difficulty=<difficulty>` keyword line on `tasks.md` (key=value tagged, not positional) that records the step's kind of work, the context the implementer must load, and how hard the step is for the implementer, judged by purpose at design time."
*Avoid*: routing metadata, dispatch hint, step routing, positional routing tuple

**Session File**: "The client-side discovery copy (`$TMPDIR/sai-state/<chatId>.json`) carrying a stage machine's port and token, never the server's authoritative store."
*Avoid*: state file, server store, snapshot store, state database

**Stage Machine**: "The deterministic per-session Node service (`sai-state`) that owns session-scoped state for SAI flows behind a uniform envelope, hosting `explore-idea@1` (pre-crystallize) and `explore-slice@1` (post-crystallize inventory plus the Plan / Direct Build route)."
*Avoid*: sidecar dotfile, owner-hash file, shared daemon, ephemeral app

**Tracked Crystallized Set**: "The chat-scoped, in-conversation-only list of every `**Change name**` value that this `sai-explore` chat's crystallization turns emitted, held in first-emission order and never derived from repository state."
*Avoid*: crystallized changes, change list, session changes, active changes

**Transfer File**: "A temporary file a worker creates with `sai/tools/subagent-reports.js put` inside the coordinator's per-invocation transfer directory under the harness temp root, outside the repository, and identifies to its coordinator by a `{path, sha256, destination}` reference instead of returning the content in a message; verified before every use and copied byte-for-byte to its destination by `subagent-reports.js materialize`."
*Avoid*: draft scratch file, temp draft, inline draft transfer

**Write-back**: "The deterministic write, by `file-manifest.js writeback`, of `**Tests**`, `**Test Command**`, and `[regression guard]` marks into each `tasks.md` step with tests from the accepted plan RED report, so no model copies test facts by hand."
*Avoid*: test sync, manual guard marking, report copy

## Relationships

- A **Command Card** belongs to exactly one `/sai-*` command and is either routed, with coordinator and worker surfaces, or utility, with a body-only surface.
- A **Phase Adapter**, a **Phase Policy**, and the **Orchestration Core** are retired: each goal-driven card states its own lifecycle, and harness-specific dispatch lives in the standalone worker bindings.
- The **Build Command** orders the implement segment, the expert stage, the review stage, and the final verification in one session; it is not a distinct worker identity. `/sai-deep-review` orders the review segment, the activated audits, an Assessment pass, and a run of the implement segment the same way.
- The **Plan Command** orders the spec segment and the design segment in one session, runs both **Segments** unattended through the shared plan cycle, records its **Assumptions** in its run directory and closing report only, and is what the explore `Plan` hand-off invokes in another chat.
- A **Backfilled Change** is archived via `/sai-archive` (the same command that archives non-backfilled changes).
- A **Backfilled Change** is produced only by `/sai-backfill`; no other `sai-*` command writes `backfilled: true`.
- A **Progress Event** reports completed step ids from a worker to the coordinator.
- A **Pipeline Selector** closes every crystallization turn and, after a clean Direct Build (unattended) slice completion while pending slices remain, is re-presented for the next per-slice authorization; `Plan (unattended)` follows the **Plan Command**, `Direct Build (unattended)` starts the direct implementation lane, and `Manual` starts none and leaves later execution to an explicit request.
- A **Tracked Crystallized Set** gains a name only when a crystallization turn emits one, ignores duplicate later emissions, and starts empty in every new chat.
- A **Routing Line** contains exactly one **Routing Category**, one **Routing Context**, and one **Routing Difficulty** token, in that order, each emitted as a `key=value` pair separated by middle dots.
- A **Routing Line** is judged by purpose, not derived from paths; its **Routing Difficulty** is measured against the implementer.
- A **Closure Reminder** belongs to one **Closure State** and is emitted only while the state is `active-uncrystallized`, naming the token that advances the staged pre-crystallization progression from the user's current stage.
- A **Readiness Statement** is folded into a **Closure Reminder** at most once per stable idea and is never emitted as a separate closing line.
- A **Stage Machine** hosts one session's machines through its **Machine Registry** and reports each transition's **Next Pointer**; its **Session File** carries only discovery coordinates, never authoritative state.
- A **Next Pointer** generalizes the coordinator-delivered `Active step:` pointer for stage-machine-hosted machines; the stage machine never renders the named file.

## Example dialogue

> **Dev:** I implemented this feature directly on main and forgot to run `/sai-plan` first. How do I document it now?
> **Domain expert:** Run `/sai-backfill my-feature` against the diff. It will write `proposal.md`, `specs/**/*.md`, and a `.openspec.yaml` with `backfilled: true`. The flag tells `/sai-archive` to skip the `design.md`/`tasks.md` check, since you never produced them.

## Flagged ambiguities

- **"Change type" vs "OpenSpec change"** — "change" already names the OpenSpec change object, so a bare "change type" (e.g. "tipo de cambio") is ambiguous between the file-level token and the change-level object. **Resolution:** the four per-file tokens are always called **File Change Type**; "change" alone always means the OpenSpec change, and the file-level term is never shortened.
- **"Files Affected" vs "File Manifest"** — the per-step `tasks.md` field and the aggregated `design.md` subsection both describe the change's file surface. **Resolution:** **Files Affected** names the per-step field on `tasks.md` that only a step without tests carries (authoritative per step);  **File Manifest** names the aggregated, net-folded subsection on `design.md` (derivative target-state view) — the two are never synonyms, and `tasks.md` remains the authority.
- **"Finding" across surfaces** — artifact reviews and the audit commands (`sai-5`/`sai-6`/`sai-7`/`sai-8`) both produce "findings". Artifact reviews use `H1`/`M1`/`L1` identifiers on the closed `High`/`Medium`/`Low` set (no `Critical`), while all four audit commands share one `Critical`-based severity vocabulary — `Critical`/`High`/`Medium`/`Low`, plus the review-only `Question` category and the `sai-7`/`sai-8`-only `Informational` level — with severity-prefixed identifiers (`C`/`H`/`M`/`L`, plus `Q`/`I`) and a closing `Summary:` tally line per report. **Resolution:** **Review Finding** names the artifact-review item only; audit findings use the shared audit severity vocabulary and are never called Review Findings.
- **Schema template vs instruction output template** — both families are "the template" for the same report artifact: `openspec/schemas/sai-workflow/templates/{artifact}.md` is the CLI scaffold served by `openspec instructions`, while `sai/commands/{phase}/{artifact}-report.template.md` is the write-time contract fetched by the phase instruction. **Resolution:** schema scaffolds are descriptive under **Schema Template Authority** and point at the command-owned contract via a Write-time authority comment — they are not a second write-time contract and are not pinned to content parity.
- **"ADR/DDR" as an undecided pair vs a resolved family** — the criteria surfaces (`design.md`'s `## Decisions`, `spec.propose.md`'s ADR/DDR Proposal Check, the schema's design instruction) use "ADR/DDR" as one phrase without resolving a family, and a bare "family" is ambiguous between the record families and the report template families. **Resolution:** "ADR/DDR" names the two-family evaluation surface only; the ordered routing test resolves the family, recorded in `design.md` as `**Record family**: adr|ddr`; **Decision Record Family** names the `adr`/`ddr` families and the qualified term is always used.
- **Worktree vs worktree name triple** — bare "worktree" names the git object (a linked checkout), while the convention's naming scheme is the triple of directory suffix, branch, and counter slot. **Resolution:** "worktree" alone always means the git worktree; **Worktree Name Triple** is used when referring to the naming convention.
- **"Effort" vs "Model Variant"** — the retired combined-frame customizer treated `effort` as a shared UI concept mapped to opencode's `variant` key, while the real opencode CLI exposes model-specific variants; a bare "effort" is ambiguous between Claude Code's tunable key and opencode's per-model variant. **Resolution:** **Model Variant** names the opencode model-specific settings modifier selected per model through the dependent provider → model → variant flow; `effort` remains Claude Code's tunable key; the shared UI concept is retired and the two harnesses use separate selector sequences.
- **Readiness Signal vs Readiness Statement** — the old wording "readiness signal" described the once-per-stable-idea one-liner naming the crystallize action; the stage-aware reframing folds the maturity judgment into the **Closure Reminder** and stops treating it as navigation. **Resolution:** **Readiness Statement** names the folded maturity judgment carried inside the reminder line; "readiness signal" survives only in test-pinned source sentences that must keep the old noun, and new writing uses the qualified term.
