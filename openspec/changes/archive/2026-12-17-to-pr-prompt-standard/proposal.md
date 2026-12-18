> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over the `/to-pr` skill, decisions TP.1–TP.17 and editorial notes E.1–E.4, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-build`, `/sai-plan`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), and `/to-backlog` (TB.1–TB.24) passes. Specs were edited in place; ADRs 0333–0336 record the qualifying decisions, and TP.16 applies ADR 0332.

## Why

`SKILL.md` (21.1k) loaded on every run the unattended contract (§ 5, about 4.4k) that only `/sai-plan` and `/sai-build` reach, and it read `description-format.md` (5.3k) by prose, so no load tree measured it, although only an oversized description needs its overflow paragraph. The skill and its callers restated contracts the tool enforces: registry location, resolution precedence, the YAML request shape, the refusal list, field-name and digest checks, and the receipt creation that `prepare` returned only for the model to copy. Each run opened with a `collect {}` whose only use was `pending`, which `resolve` already computed. The provider files (8.2k) described adapter internals, and § 5 restated what each caller card states before loading the skill.

## What Changes

**Tool (`sai/tools/to-pr.js`; TP.5, TP.6, TP.9, TP.11, TP.13, TP.14, TP.17)**

- `<registry.json>` is optional on the eleven operation verbs; without it the tool reads its own installation's `skills/to-pr/providers/registry.json` (or `skills/universal/to-pr/providers/registry.json` in a checkout), as `target` and `authorization-target` already did. Output with an explicit registry is unchanged.
- `publish` takes `harness` and creates a new private `to-pr-` directory and receipt per call (`makeTempDir`, `wx`); a `receipt` field is rejected naming `harness`; `prepare` retires. `recover` and `resume` keep the receipt.
- `resolve` adds `pending` to its result.
- Help: resolution precedence and `pr.provider` on `resolve`; the YAML request note and YAML content examples on `query` and `publish`; the closing-origin rule on `query` and `publish`; the `refusal` values on `push`, `publish`, `plan-commit`; "a field named `unattended` never enables the mode" on the three `--unattended` verbs; `harness` on `publish`.
- Tests: both registry layouts under a neutral scratch path, the `resolve` help example with and without the registry and its `pending` field, the help notes, the publish-created receipt and its rejections; the existing publish tests hand the receipt directory through `io.makeTempDir`.

**Skill (`skills/universal/to-pr/`)**

- `SKILL.md`: description without the coordinator clause (TP.3); no PR/MR definition (TP.1); one consent sentence in the preamble (TP.2); `fetch` before the first `Fetch?`; a `Fetch?` pointer to `unattended.md` (TP.12); § 1 without registry location, resolution precedence, YAML block, or opening `collect` (TP.4–TP.6, TP.9, TP.17, E.2); § 2 with the description format inline, `Fetch?` pointers to `inherent-risk.md` and `risk-overflow.md`, and no retired-field or line-break no-ops (TP.7, TP.8, TP.10); § 3 with one push-facts sentence, the auto-approve paragraph pointing to the presentation and acting on `refusal` (TP.11, E.3); § 4 without tool-enforced restatements and with `publish`'s `harness` (TP.14, TP.15).
- New `risk-overflow.md` (TP.10) and `unattended.md` (TP.12, TP.13); `description-format.md` deleted.
- Provider files keep access, inputs, and the Azure recovery identification (TP.16).

**Callers and wrappers**

- `plan/publication.md`: names `unattended.md`, runs `resolve` and `destination`, then `push --unattended` and `publish --unattended` with the active `harness` (TP.12, TP.14, TP.17).
- `build/publication.md`: names `unattended.md`, drops the registry sentence and the sentence the overlay owns, runs `resolve` and `destination`, and `publish` with the active `harness` (TP.6, TP.12–TP.14, TP.17). It stays the single source of the draft and ready semantics, closing fields, and request-state readback.
- Wrappers `commands/{claude,opencode}/to-pr.md`: the description names GitHub, Azure Repos, and GitLab (E.1).

**Manifest, specs, docs, and records**

- `to-pr-references` installs `risk-overflow.md` and `unattended.md` instead of `description-format.md`; a `managedHashes` retirement of `skills/to-pr/description-format.md` for both harnesses.
- Specs: `to-pr` (pending from `resolve`, publish-owned receipt), `plan-artifact-publication` (no `prepare`), `provider-resolution` (registry default), `yaml-request-input` (the YAML guidance lives in `--help`, including the stale `to-backlog` provider-file clause).
- Flow pages (E.4): the skill page redrawn (description format inline, `Fetch?` nodes, `push → publish`, the `unattended.md` overlay, 13 verbs with an optional registry), and the `/sai-explore`, plan coordinator, Direct Build coordinator, and build-publication pages; `test/helpers/flow-diagrams.js` registers the new files and conditional edges. A stale `§ 5` box label on the `/sai-deep-review` page, which had resolved only against the retired § 5 heading, now names its target page.
- ADR 0333 (own registry), ADR 0334 (publish-owned receipt, `pending` from `resolve`), ADR 0335 (unattended overlay), ADR 0336 (description format inline, overflow on demand).

**Measured loads (skill, provider file, caller card where loaded)**

- Standalone GitHub create or update: 29.0k → 17.1k. Azure create with risk overflow: 29.8k → 19.3k. Recovery after `uncertain` adds no file. `/sai-plan` publication: 32.0k → 21.4k. `/sai-build` publication: 34.6k → 23.7k. Stale or absent ratings add `inherent-risk.md` (5.2k) and its policies in both, now measured.
- `SKILL.md` 21.1k → 17.0k; `description-format.md` 5.3k → `risk-overflow.md` 1.6k on demand; `unattended.md` 1.3k for callers only; provider files 8.2k → 1.1k.
- SAI tool calls, apart from provider-CLI calls and model turns: two fewer per run (`collect {}` and `prepare`): standalone create with labels 10 → 8, update 9 → 7, `/sai-plan` 11 → 9, `/sai-build` 9 → 7.

## Shared callers

- `/sai-plan`, `/sai-build`, and the Direct Build slice: same answers, draft or ready semantics, closing fields, refusals, recovery, and report; the publication wording names the overlay, and the run makes two tool calls fewer.
- `/sai-explore` (`route-selector.md`) and `publication-answer.md`: untouched; `target` and `authorization-target` keep their input and output.
- `to-backlog` and `from-backlog`: untouched; `azure-publication.js`, the provider adapters, `to-pr-comments.js`, and `risk-signals.js` are unchanged.

## Guardrails

- Invocation and general grants authorize preparation only. Publication needs the explicit approval of the exact proposal, a standing `publication.autoApprove` grant (ADR 0223, 0227b), or a recorded publication answer bound to the target under `unattended.md` (ADR 0222, 0284, 0291); never a cancelled, dismissed, or mismatched answer.
- The push and publish tokens bind each operation to the exact query result and commit; they are never combined or interchangeable.
- No force push; a refused or rejected push is never retried with force; an uncertain push is never repeated.
- One publication attempt; read-only verification before any retry; never a duplicate request; candidates are not proof; bounded external processes (ADR 0217); a new private receipt per attempt, never overwritten, now created by the tool.
- Draft or ready exactly as the answer or flag says; an open ready request is never turned back into a draft.
- Native closed-choice questions; `safe-operations` before any push or publication; unattended runs ask nothing.
- Committed HEAD only; pending files are announced, never included.
- No AI attribution unless the user asks (`allow_attribution`); English artifacts except the request language that `pr.language` or an explicit request sets; machine-read content verbatim.
