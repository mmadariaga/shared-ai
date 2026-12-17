> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over the `/to-backlog` skill, decisions TB.1–TB.24 and editorial notes E.1–E.3, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-build`, `/sai-plan`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), and `/sai-deep-review` (DR.1–DR.23) passes. Specs were edited in place; ADRs 0328–0332 record the qualifying decisions.

## Why

`/to-backlog` loaded its sibling files by prose, so no load tree measured them, and `SKILL.md` (12.6k) carried on every run the drafting rules that a stored change document never uses, the caller contract that only `/sai-explore` uses, and restatements of the recovery, update, and auto-approve rules its branch files already state. Drafting loaded the whole `issue-format.md` (17.9k), 37 % of which is the change-document contract a standalone draft never needs. The provider files (about 34k) described tool internals: CLI invocation, request shapes, receipt writing, Azure SDK location IDs, the adapter extension contract, and implementation-start assignment text no reader loads. Recovery was a two-call sequence in which the model copied a continuation token the tool already held, and every caller spelled out where the provider registry lives.

## What Changes

**Tools (TB.7, TB.16, TB.17, TB.18, TB.19, TB.21, E.3)**

- `to-backlog.js`: `<registry.json>` is optional on all 23 operations; without it the tool reads its own installation's `skills/to-backlog/providers/registry.json` (or `skills/universal/to-backlog/providers/registry.json` in a checkout). Output with an explicit registry is unchanged.
- `recover`, `recover-set`, `recover-set-update` accept `auto_continue: true`: verify, then continue verified pending work once through `backlog-publication-retry.js authorize` in the same call; the result names the outcome (`continued`, `failed`, `exhausted`, `needs-approval`, `not-applicable`). `fallback`, a consumed retry, candidates to identify, and an individual recovery outside GitHub return the verification unchanged.
- Help notes: settings precedence on `resolve`; the YAML input guidance on the eight content verbs; the `blocked` reasons on `query-set`; the `rejected` / `uncertain` contract and Azure's unique-name write on `assign`; the recovery verbs describe `receipt` as the saved receipt of the attempt.
- `azure-publication.js`: the Azure transport contract (installed CLI and extension, no dynamic install, launchers, SDK location IDs, grounding) as code comments.
- Tests: both registry layouts under a neutral scratch path, the help example with and without the registry, `auto_continue` unconsumed / consumed / no continuation / candidates / `fallback` / non-GitHub `recover` / no field.

**Skill (`skills/universal/to-backlog/`)**

- `SKILL.md` (TB.1, TB.2, TB.4–TB.14, TB.24, E.1): description without the Azure clause and no body gate; one native-question rule; tool resolution without a stale section name; `Fetch?` pointers with conditions to `create.md`, `update.md`, `slice-set.md`, `draft.md`, `caller.md`, and `publication-recovery.md`; the stored-document guardrail without its JSON shape; § 3 with the common review rule and the single auto-approve statement; § 4 with receipt preparation, one publication, and the report.
- Review follow-ups within the approved scope: `SKILL.md` loads the `fetch` skill before its first `Fetch?` (the wrappers stay unchanged); a set under an originating issue also loads the provider's creation file, which `update.md` alone never reaches; `recover-set-update` and `continue-set-update` run in the background; a `failed` or incomplete `auto_continue` result is verified again before the user is consulted.
- New `draft.md` (TB.9): drafting from the conversation, fetching `issue-format.md`. New `caller.md` (TB.12, TB.23): *Prepare for a caller* (returning the verified result, `issue.url` or the complete `correspondence`) and *Act on a supplied answer*.
- `create.md` (TB.2, TB.17), `update.md` (TB.10, TB.11, TB.20), `slice-set.md` (TB.2, TB.3, TB.8, TB.11, TB.12, TB.14, TB.16, TB.21, TB.23), `publication-recovery.md` (TB.15, TB.16) trimmed to their own rules; `prepare-temp.md` deleted (TB.14).
- Provider files (TB.10, TB.15–TB.20): access, user-visible questions and notes, inputs to collect, and the decision each result needs. The Azure creation question is "Apply this exact work-item content and these planning changes?". `providers/resolution.md` moves to `docs/internal/backlog-provider-resolution.md` (TB.6); `providers/azuredevops-transport.md` leaves the skill (TB.19).

**Shared policies and callers (TB.7, TB.12, TB.19, TB.22)**

- New `sai/policies/change-document-format.md` with the `## Change` section and the change document (file form, hash, dispatchable, hygiene, transport); `issue-format.md` reaches it with `Fetch?` when a crystallized change document is composed, amended, or verified. Pointers follow in `stage-machine-documents.md`, `backlog-origin-transport.md`, `explore/instructions.md`, `spec/coordinator.md` (fetches both), `crystallization-protocol.md` (fetches both), and the comments of `lint.js` and `change-document.js`.
- `route-selector.md`: no `<registry.json>` in `inspect-assignment-set`; the caller steps named in the skill's `caller.md`. `plan/issue-import.md` and `backlog-implementation-start.md`: no registry path. `to-pr/providers/azuredevops.md`: the transport pointer becomes the report-never-install rule.

**Manifest, specs, docs, and records**

- `to-backlog-references` lists its files explicitly (adds `draft.md`, `caller.md`; drops `prepare-temp.md`, `providers/resolution.md`, `providers/azuredevops-transport.md`); `managedHashes` retirements for the three installed files, both harnesses. The new policy installs through the existing `sai-policies` projection.
- Specs reconciled: `backlog-publication`, `backlog-slice-lifecycle`, `to-backlog-harness-installation`, `to-backlog-conversation-capture`, `to-backlog-issue-format`, `format-linting`, `ready-to-propose-detection`; `to-backlog-operation-inputs` gains the registry default and `auto_continue`.
- `docs/commands/to-backlog.md` and `docs/backlog.md`: the Azure question and the one-step recovery. Flow pages: the skill page redrawn (overlays, the slice-set branch owning its review and recovery, the tool-returned provider file, `auto_continue`), `shared/backlog-implementation-start.md`, `commands/sai-explore.md`, `commands/sai-plan.md`; `test/helpers/flow-diagrams.js` marks the conditional directives of a skill root and registers the new edges.
- ADR 0328 (own registry), ADR 0329 (`auto_continue`), ADR 0330 (change-document policy), ADR 0331 (`Fetch?` overlays), ADR 0332 (provider files).

**Measured loads (skill and provider files, issue format where loaded)**

- Standalone create, GitHub, drafted: 41.2k → 24.3k. Standalone update, GitHub, drafted: 38.6k → 24.0k. Slice set, GitHub, stored documents: 34.4k → 20.7k. Azure create, drafted: 50.1k → 27.6k. Caller mode inside `/sai-explore`, GitHub, stored document: 23.3k → 13.2k. Recovery adds 2.5k → 1.7k.
- `SKILL.md` 12.6k → 7.2k; provider files 34.1k → 13.5k; `issue-format.md` 17.9k → 11.5k (+7.1k `change-document-format.md` where a change document is handled).
- Tool calls, not model turns: recovery goes from `recover`/`recover-set`/`recover-set-update` plus a continuing call to one call; the provider-CLI calls inside the tool are unchanged.

## Shared callers

- `/sai-explore`: its questions, options, published state, and origin transport are unchanged; only the registry argument, the location of the caller steps, and the change-document pointers changed. Crystallization loads both format policies, as before in one file.
- `/sai-plan` and Direct Build: same verbs and outputs; the spec segment loads both format policies; `stage-machine-documents.md` pointers only.
- `to-pr`: only its Azure provider line; `azure-publication.js` gained comments only. `from-backlog` and `from-next-backlog-item`: untouched.

## Guardrails

- Publication only after explicit confirmation of the exact proposal, or a standing `publication.autoApprove` grant (ADR 0223, 0227b) with its three exceptions; never on a cancelled, dismissed, or mismatched answer. Caller mode publishes nothing until an answer bound to the exact proposal arrives; an edit never rides a supplied answer.
- The confirmation token binds a publish to the exact `query` result; a stored change document is published as it is.
- An inaccessible origin is an update blocker, never a reason to create a replacement; ambiguous origins are asked.
- One publication attempt with a single verified recovery retry, recorded in the receipt; never a duplicate item; candidates after a lost response are not proof; bounded external processes (ADR 0217); set runs in the background, never interrupted, `recover-set` first after an interruption.
- The origin transports (ADR 0252a) stay with `/sai-explore`; the `sai-backlog-slices@1` composition check on a set update stays.
- Native closed-choice questions; `safe-operations` before any publication; private receipts outside the repository with no fallback location; no AI attribution.
