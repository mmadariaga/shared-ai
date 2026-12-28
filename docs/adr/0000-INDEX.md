# ADR Index

This index groups the ADRs in `docs/adr/` by **command** and by **cross-cutting category**. An ADR may appear in more than one category: the filesystem already lists them alphabetically; the value here is the relational map (amends, supersedes, sibling pairs, refs).

## Conventions

- Each entry references the ADR by its original title (as it appears in the file).
- *Note* indicates a relationship using pinned entry-line token forms: `— Pair with NNNN`, `— Refs NNNN`, `— **Amends** NNNN`, `— **Reframes** NNNN`, `— **Reverses** NNNN`, `— Supersedes NNNN`.
- *Superseded* marks ADRs whose decision was replaced; the content remains historically accurate.
- The cold build is the sole branch that recomputes global structural thresholds: a cross-cutting category appears as its own `### ` subsection only when ≥2 ADRs reference it; fewer than 8 cross-cutting ADRs collapse to a single list; the 8–12 target subsection count is a cold-build-time recomputation. The warm path does NOT recompute these — minor category/threshold drift between cold builds is accepted.

---

## By command

### `/sai-1-spec`

- [0015 — Decision summary precedes the completion sentinel](./0015-decision-summary-precedes-completion-sentinel.md) — **Amends** ddr:0014
- [0028 — The feedback gate takes three named parameters supplied inline at the fetch site](./0028-gate-parameters-inline-at-fetch-site.md)
- [0066 — Provenance as inline citations on existing Why / Decisions & Rationale fields — no new field](./0066-inline-provenance-no-new-field.md)
- [0144 — The three planning-phase coordinators drop the scoped `Bash(date:*)` entry](./0144-planning-coordinators-drop-the-scoped-date-shell-entry.md) — Supersedes 0117a, Refs 0118a, Refs ddr:0141
- [0147b — Supervised mode auto-executes next-action exactly once](./0147b-supervised-mode-auto-executes-next-action-once.md) — Refs ddr:0150, Refs 0028
- [0148b — Mode-qualify every user-facing gate surface; leave standalone fetch sites untouched](./0148b-mode-qualify-every-user-facing-gate-surface.md) — Refs ddr:0150, Refs 0028, Refs 0147b
- [0150b — Supervised visible reports stay post-proceed (fetching-body order)](./0150b-supervised-visible-reports-stay-post-proceed.md) — Refs 0147b, Refs ddr:0150
- [0158c — Delete the worker-owned planning-artifact review loop](./0158c-delete-worker-owned-planning-artifact-review-loop.md) — Supersedes 0139a, Refs ddr:0133b, Refs ddr:0134a
- [0159b — Supervised marker grammar stays on the two-string envelope; Explore owns the capability](./0159b-marker-grammar-stays-on-two-string-envelope.md) — Refs 0158c, Refs ddr:0114
- [0160b — Interactive artifact feedback gate gains a non-option review-loop note only](./0160b-interactive-gate-review-loop-note-only.md) — Refs 0028, Refs ddr:0150, Refs 0158c
- [0166b — Dual-channel exclusivity is per cause surface](./0166b-per-cause-surface-dual-channel-exclusivity.md) — **Amends** 0165
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0172c — Step-gated instruction delivery hands each spec step its instructions just-in-time](./0172c-step-gated-instruction-delivery.md) — Refs ddr:0109c, Refs ddr:0110, Refs ddr:0114
- [0189 — The first step pointer travels with the task disclosure](./0189-first-step-pointer-travels-with-the-task.md) — **Amends** 0172c, Refs 0188
- [0191 — Spec instruction restatements need a decision record or an observed failure](./0191-spec-restatements-need-a-record-or-an-observed-failure.md) — **Amends** 0172c, Refs ddr:0156a
### `/sai-2-design`

- [0015 — Decision summary precedes the completion sentinel](./0015-decision-summary-precedes-completion-sentinel.md) — **Amends** ddr:0014
- [0022 — interfaces.md is a standalone, step-keyed artifact rather than a section of tasks.md](./0022-interfaces-artifact-standalone-file.md)
- [0023 — interfaces.md is an optional soft dependency, not a schema hard requirement](./0023-interfaces-soft-dependency.md)
- [0028 — The feedback gate takes three named parameters supplied inline at the fetch site](./0028-gate-parameters-inline-at-fetch-site.md)
- [0046 — Single-object amendment audit with overwrite-latest semantics](./0046-single-object-amendment-audit.md)
- [0047 — Keep the amendment path distinct from the artifact-feedback-gate](./0047-amendment-path-distinct-from-feedback-gate.md) — Refs 0028
- [0069 — Test Command is a sibling field of Implementation Context, outside the Conventions bullet quota](./0069-test-command-sibling-field-outside-conventions-quota.md)
- [0070 — Test Command carries the project's parameterised scoping idiom, not a bare suite command](./0070-test-command-carries-parameterised-scoping-idiom.md)
- [0078 — Design workflow selects routed or inline entry](./0078-design-workflow-selects-routed-or-inline-entry.md) — Refs 0074, Refs 0035
- [0079 — Design worker notices and reconstruction metadata](./0079-design-worker-notices-and-reconstruction-metadata.md) — Refs 0075, Refs 0076
- [0081 — Name shared orchestration contracts explicitly](./0081-name-shared-orchestration-contracts-explicitly.md) — Refs 0004, Refs 0075
- [0082 — Keep canonical phase workers and bindings in mirrored orchestration subtrees](./0082-canonical-phase-workers-and-mirrored-bindings.md) — Refs 0077, Refs 0078
- [0083 — Extract shared coordinator mechanics through phase adapters](./0083-shared-coordinator-mechanics-through-phase-adapters.md) — Refs 0075, Refs 0076, Refs 0079, Refs 0080
- [0086 — Separate worker write journals from the coordinator changed-file union](./0086-worker-journals-and-coordinator-union.md) — Refs 0075, Refs 0076
- [0087 — Implementation phase adapter and durable verification](./0087-implementation-phase-adapter-and-durable-verification.md) — Refs 0083, Refs 0086
- [0092 — Group planning assets by phase without changing harness routing](./0092-group-planning-assets-by-phase-without-changing-harness-routing.md) — Refs 0082, Refs 0088, Refs 0090
- [0108 — Tasks files-affected entries carry a closed four-letter change-type vocabulary](./0108-tasks-files-affected-change-type-vocabulary.md)
- [0109 — R change-type entry is a single move entry, never a delete-plus-add pair](./0109-r-change-type-single-move-entry.md) — Refs 0108
- [0111 — design.md records the resolved record family as a pinned marker that Step 3 reads](./0111-record-family-marker-in-design.md)
- [0144 — The three planning-phase coordinators drop the scoped `Bash(date:*)` entry](./0144-planning-coordinators-drop-the-scoped-date-shell-entry.md) — Supersedes 0117a, Refs 0118a, Refs ddr:0141
- [0146b — Command-owned files live in their consuming command's directory](./0146b-command-owned-files-live-in-their-consuming-command-directory.md) — Supersedes 0003, Refs 0004, Refs 0138, Refs ddr:0123b, Refs ddr:0149
- [0147b — Supervised mode auto-executes next-action exactly once](./0147b-supervised-mode-auto-executes-next-action-once.md) — Refs ddr:0150, Refs 0028
- [0148b — Mode-qualify every user-facing gate surface; leave standalone fetch sites untouched](./0148b-mode-qualify-every-user-facing-gate-surface.md) — Refs ddr:0150, Refs 0028, Refs 0147b
- [0150b — Supervised visible reports stay post-proceed (fetching-body order)](./0150b-supervised-visible-reports-stay-post-proceed.md) — Refs 0147b, Refs ddr:0150
- [0152a — Overview generation contract is transported by Fetch on dispatch](./0152a-overview-generation-contract-is-transported-by-fetch-on-dispatch.md) — Refs 0146b
- [0154a — Contract-load failure is parent-authored generation-error](./0154a-contract-load-failure-is-parent-authored-generation-error.md)
- [0155a — Schema change-overview instruction is an informative reference only](./0155a-schema-change-overview-instruction-is-an-informative-reference-only.md) — Refs 0146b
- [0158c — Delete the worker-owned planning-artifact review loop](./0158c-delete-worker-owned-planning-artifact-review-loop.md) — Supersedes 0139a, Refs ddr:0133b, Refs ddr:0134a
- [0159b — Supervised marker grammar stays on the two-string envelope; Explore owns the capability](./0159b-marker-grammar-stays-on-two-string-envelope.md) — Refs 0158c, Refs ddr:0114
- [0160b — Interactive artifact feedback gate gains a non-option review-loop note only](./0160b-interactive-gate-review-loop-note-only.md) — Refs 0028, Refs ddr:0150, Refs 0158c
- [0166a — Schema design/tasks/interfaces instructions are authority pointers](./0166a-schema-design-tasks-interfaces-instructions-are-authority-pointers.md) — Pair with 0167a, Refs 0155a, Refs 0162b
- [0166b — Dual-channel exclusivity is per cause surface](./0166b-per-cause-surface-dual-channel-exclusivity.md) — **Amends** 0165
- [0166c — Overview opt-in is flag presence or gate language selection; omission never synthesizes English](./0166c-overview-opt-in-is-flag-or-gate-selection.md)
- [0167a — Design/tasks/interfaces templates are structural skeletons](./0167a-design-tasks-interfaces-templates-are-structural-skeletons.md) — Pair with 0166a, Refs 0162b
- [0167b — Gate 9 is an always-evaluated opt-in selector with explicit None](./0167b-gate-9-always-evaluated-opt-in-selector.md)
- [0168a — Coordinator selects plan by token presence; worker validates and owns generation](./0168a-coordinator-plan-by-token-presence.md)
- [0168c — Architecture Snapshot uses nested boundary blocks](./0168c-architecture-snapshot-uses-nested-boundary-blocks.md)
- [0169a — Mutually exclusive Continue routes by flag presence](./0169a-mutually-exclusive-design-continue-routes.md)
- [0169c — Architecture Snapshot shared vs block-specific emptiness](./0169c-architecture-snapshot-shared-vs-block-specific-emptiness.md)
- [0170b — Overview nested boundary headings are English structural anchors](./0170b-overview-nested-boundary-headings-are-english-structural-anchors.md) — Refs ddr:0124b
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114

### `/sai-3-implement`

- [0023 — interfaces.md is an optional soft dependency, not a schema hard requirement](./0023-interfaces-soft-dependency.md)
- [0064 — Instruction-file-only Steps are classified non-testable](./0064-instruction-only-steps-classified-non-testable.md)
- [0074 — Harness wrappers select coordinator or inline implementation planning](./0074-harness-wrappers-select-coordinator-or-inline-implementation-planning.md) — Refs 0035
- [0075 — Normalize coordinator-worker exchange around an invocation envelope and lifecycle payload](./0075-normalized-invocation-envelope-and-lifecycle-payload.md) — Pair with 0076
- [0076 — Resume the current planning worker before reconstructing from durable artifacts](./0076-resume-worker-before-durable-reconstruction.md) — Pair with 0075
- [0077 — Keep model and continuation mechanics in harness-specific worker bindings](./0077-harness-specific-worker-bindings.md) — Refs 0074, Refs 0075, Refs 0076
- [0081 — Name shared orchestration contracts explicitly](./0081-name-shared-orchestration-contracts-explicitly.md) — Refs 0004, Refs 0075
- [0082 — Keep canonical phase workers and bindings in mirrored orchestration subtrees](./0082-canonical-phase-workers-and-mirrored-bindings.md) — Refs 0077, Refs 0078
- [0083 — Extract shared coordinator mechanics through phase adapters](./0083-shared-coordinator-mechanics-through-phase-adapters.md) — Refs 0075, Refs 0076, Refs 0079, Refs 0080
- [0086 — Separate worker write journals from the coordinator changed-file union](./0086-worker-journals-and-coordinator-union.md) — Refs 0075, Refs 0076
- [0092 — Group planning assets by phase without changing harness routing](./0092-group-planning-assets-by-phase-without-changing-harness-routing.md) — Refs 0082, Refs 0088, Refs 0090
- [0099 — Terminal routing failure and explicit fresh dispatch](./0099-terminal-routing-failure-and-explicit-fresh-dispatch.md) — Refs 0075, Refs 0076, Refs 0086
- [0105 — Two-stage verification for the audit-derived-step append](./0105-two-stage-audit-append-verification.md) — Refs ddr:0021, Refs 0087
- [0106a — Run-path baseline predicate for the audit-append check](./0106a-run-path-baseline-predicate.md) — Pair with 0105
- [0107a — ADR creation decision gets its own capability](./0107a-adr-creation-decision-capability.md)
- [0108 — Tasks files-affected entries carry a closed four-letter change-type vocabulary](./0108-tasks-files-affected-change-type-vocabulary.md)
- [0110a — Extract the decision-record index machinery into an abstract capability with spec-pinned framework values](./0110a-extract-decision-record-index-machinery-abstract-capability.md)
- [0111 — design.md records the resolved record family as a pinned marker that Step 3 reads](./0111-record-family-marker-in-design.md)
- [0112 — DDR is instantiated as a first-class family with the five per-index bindings](./0112-ddr-family-first-class-instantiation.md)
- [0113 — Index maintenance runs one cycle per family that received records in the run](./0113-per-family-index-maintenance-cycles.md)
- [0114 — A sibling DDR index template mirrors the ADR index template instance for instance](./0114-sibling-ddr-index-template.md)
- [0131 — Keep OpenCode budget skills behind canonical behavior policies](./0131-canonicalize-opencode-budget-skill-behavior.md)
- [0132 — Reconcile the executor capability at the canonical Fetch boundary](./0132-reconcile-executor-capability-at-fetch-boundary.md)
- [0137c — Change Overview preserves the generation lifecycle and write boundary](./0137c-change-overview-preserves-generation-lifecycle-and-write-boundary.md)
- [0139b — Use a presence-only policy for bounded worker recovery](./0139b-presence-only-bounded-recovery-policy.md)
- [0144 — The three planning-phase coordinators drop the scoped `Bash(date:*)` entry](./0144-planning-coordinators-drop-the-scoped-date-shell-entry.md) — Supersedes 0117a, Refs 0118a, Refs ddr:0141
- [0146b — Command-owned files live in their consuming command's directory](./0146b-command-owned-files-live-in-their-consuming-command-directory.md) — Supersedes 0003, Refs 0004, Refs 0138, Refs ddr:0123b, Refs ddr:0149
- [0155b — Implement terminal_navigation is positional (apply-pattern match)](./0155b-implement-positional-terminal-navigation.md) — Refs 0149a, Refs 0083, Refs 0152b
- [0158c — Delete the worker-owned planning-artifact review loop](./0158c-delete-worker-owned-planning-artifact-review-loop.md) — Supersedes 0139a, Refs ddr:0133b, Refs ddr:0134a
- [0161b — Capability deltas stay change-local until archive sync](./0161b-capability-deltas-stay-change-local-until-archive.md) — Refs 0158c
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0173b — Build composition inherits pointer delivery with no opt-out special case](./0173b-build-composition-inherits-pointer-delivery.md) — Refs 0172c, Refs 0163, Refs 0156
- [0232 — Find the failures the base already had lazily at Close, in the working tree](./0232-lazy-failure-baseline-in-the-working-tree.md)
- [0233 — SAI commands run indicated and related tests; the routine full-suite run belongs to CI](./0233-sai-commands-run-indicated-and-related-tests-ci-owns-the-full-suite.md) — **Amends** 0232, Refs 0201

### `/sai-4-apply`

- [0005 — Verbatim Extraction of Commit Rules into commit-rules.md](./0005-verbatim-extraction-of-commit-rules.md) — Refs 0006
- [0006 — Load commit-rules at Git Operations Section Header in apply.md](./0006-commit-rules-fetch-placement-in-apply.md) — Refs 0005
- [0017 — Same-model Step-execution dispatch via omitted `model:` parameter](./0017-same-model-dispatch-via-omitted-model-param.md)
- [0018 — Per-Step checkbox override scoped locally to apply.md, not remember.md](./0018-checkbox-override-scoped-to-apply-not-remember.md)
- [0020 — Ephemeral in-context technical-learnings memory for the apply coordinator](./0020-ephemeral-in-context-technical-learnings-memory.md) — Refs 0019
- [0025 — Blind test-writer receives injected context; implementation dispatch is barred from test files](./0025-blind-test-writer-impl-test-prohibition.md)
- [0040 — Session-scoped commit authorization lives in in-conversation working memory only](./0040-session-auth-in-memory-only.md)
- [0317 — The commit tool reads the authorized message from the worker report](./0317-the-commit-tool-reads-the-authorized-message-from-the-worker-report.md) — Refs 0209a, Refs 0273, Refs 0288
- [0318 — The commit card carries its own attribution rule](./0318-the-commit-card-carries-its-own-attribution-rule.md) — Refs 0005, Refs 0006
- [0044 — Preview committed-files block from intended add-list instead of git index](./0044-preview-committed-block-from-add-list-not-index.md)
- [0045 — Pin staged file set to previewed add-list with deferred timing preserved](./0045-pin-staged-set-to-previewed-add-list.md) — Pair with 0044
- [0059 — The fast-track branch auto-stay rule lives in `apply.md`, not in the `implement.md` Prerequisites template](./0059-fast-track-auto-stay-branch-rule-in-apply.md) — Pair with 0052
- [0064 — Instruction-file-only Steps are classified non-testable](./0064-instruction-only-steps-classified-non-testable.md)
- [0070 — Test Command carries the project's parameterised scoping idiom, not a bare suite command](./0070-test-command-carries-parameterised-scoping-idiom.md)
- [0073 — The durable channel was always the deviations appendix, not the learnings memory](./0073-durable-channel-is-the-deviations-appendix.md) — **Reframes** 0020
- [0108 — Tasks files-affected entries carry a closed four-letter change-type vocabulary](./0108-tasks-files-affected-change-type-vocabulary.md)
- [0109 — R change-type entry is a single move entry, never a delete-plus-add pair](./0109-r-change-type-single-move-entry.md) — Refs 0108
- [0115 — Three-part dispatch-routing condition (RED block, Step Contract, AND production surface)](./0115-three-part-dispatch-routing-condition.md) — Supersedes 0071
- [0148a — Keep the three-file apply layout; redefine normative homes](./0148a-keep-three-file-apply-layout-redefine-normative-homes.md) — Refs 0083
- [0149a — Parameterized terminal_navigation binds two actions; no phase fork](./0149a-parameterized-terminal-navigation-two-actions.md) — Refs 0083, Refs 0148a
- [0154b — Build apply segment loads through the existing apply phase adapter](./0154b-build-apply-segment-uses-existing-apply-adapter.md) — Refs 0152b, Refs 0148a, Refs 0149a
- [0156 — Build injects apply fast-track unconditionally; composition owns the banner](./0156-build-unconditional-apply-fast-track-banner-ownership.md) — Refs 0153b, Refs 0048, Refs 0051, Refs ddr:0052
- [0158b — Shared non-clean-closure diagnosis lives in the command runner](./0158b-shared-non-clean-closure-diagnosis-in-command-runner.md) — Refs 0150a, Refs 0083
- [0159a — Recovery budget is a three-slot distinct-diagnosis ledger](./0159a-three-slot-distinct-diagnosis-ledger.md) — **Amends** 0150a
- [0160a — Apply Known-False Report Recovery branches by locus with five-part recovery content](./0160a-known-false-report-recovery-branches-by-locus.md) — Refs 0159a, Refs 0161a
- [0161a — Bounded coordinator-owned plan-artifact repair with Coverage Signature](./0161a-bounded-plan-artifact-repair-coverage-signature.md) — Refs 0160a
- [0162a — Unpassable RED/GREEN STOP maps to failed blocking-contradiction with evidence-backed veto](./0162a-unpassable-stop-failed-blocking-contradiction.md) — Refs ddr:0151b, Refs ddr:0152
- [0164 — Self-verifiable Steps — prose and pinning tests land together](./0164-self-verifiable-steps-prose-and-tests-together.md)
- [0165 — Dual coordinator inspection channels — verifying vs phase-static](./0165-dual-coordinator-inspection-channels.md) — Refs ddr:0151b, Refs ddr:0152
- [0166b — Dual-channel exclusivity is per cause surface](./0166b-per-cause-surface-dual-channel-exclusivity.md) — **Amends** 0165
- [0167c — Named Explore Auto cancellation exception in Bounded Recovery](./0167c-explore-auto-cancellation-exception-in-bounded-recovery.md) — **Amends** 0158b, Refs 0159a
- [0171b — Routed runner owns the terminal documentation lifecycle](./0171b-routed-runner-owns-terminal-documentation-lifecycle.md)
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0183 — Apply self-gating via standalone state machine](./0183-apply-self-gating-via-standalone-state-machine.md) — Refs 0172c
- [0186 — Gate order after a Step worker report, without a per-Step human gate](./0186-gate-order-without-per-step-human-gate.md) — Supersedes 0019, Refs 0018
- [0192 — Apply recovery is disclosed on failure, and the Coverage Signature is an invariant](./0192-apply-recovery-is-disclosed-on-failure-with-a-coverage-signature-invariant.md) — **Amends** 0161a, Refs 0160a, Refs 0172c
- [0193 — The apply Step routing mode is computed by `apply-step.js route`](./0193-apply-step-routing-mode-is-computed-by-the-tool.md) — **Amends** 0183

### `/sai-5-review`

- [0190 — Review keeps domain and resilience analysis without mutation execution](./0190-review-keeps-analysis-without-mutation-execution.md) — Supersedes 0012, **Amends** 0107b, Refs 0013, Refs 0162b, Refs 0189, Refs ddr:0105
- [0096 — Fail closed when dispatching owned worker sidecars](./0096-fail-closed-owned-worker-owner-dispatch.md) — Refs 0084, Refs 0085
- [0107b — Unified audit severity vocabulary across the four report surfaces](./0107b-unified-audit-severity-vocabulary.md) — Supersedes 0013
- [0162b — Schema report templates point to write-time authority](./0162b-schema-report-templates-point-to-write-time-authority.md) — Supersedes 0106b
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114

### `/sai-6-security`

- [0107b — Unified audit severity vocabulary across the four report surfaces](./0107b-unified-audit-severity-vocabulary.md) — Supersedes 0013
- [0162b — Schema report templates point to write-time authority](./0162b-schema-report-templates-point-to-write-time-authority.md) — Supersedes 0106b
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114

### `/sai-7-performance`

- [0097 — Route performance by continuation capability](./0097-route-performance-by-continuation-capability.md) — Refs 0082, Refs 0083, Refs 0093
- [0107b — Unified audit severity vocabulary across the four report surfaces](./0107b-unified-audit-severity-vocabulary.md) — Supersedes 0013
- [0162b — Schema report templates point to write-time authority](./0162b-schema-report-templates-point-to-write-time-authority.md) — Supersedes 0106b
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114

### `/sai-8-accessibility`

- [0107b — Unified audit severity vocabulary across the four report surfaces](./0107b-unified-audit-severity-vocabulary.md) — Supersedes 0013
- [0162b — Schema report templates point to write-time authority](./0162b-schema-report-templates-point-to-write-time-authority.md) — Supersedes 0106b
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114

### `/sai-explore`

- [0039 — Align baseline `explore-*` spec emission-timing language via MODIFIED deltas](./0039-align-explore-spec-emission-timing-language.md) — Pair with 0038
- [0043 — Append crystallization language gate as item 8; do not renumber items 1–7 in `explore.md`](./0043-append-crystallization-gate-as-item-8.md) — Refs 0038
- [0054 — Reuse item 3's path-keyed Persistence rule for post-crystallization review-loop re-asks](./0054-reuse-item-3-persistence-rule-for-review-loop.md)
- [0058 — The explore/feedback gate UX tweaks are expressed as deltas against the existing capabilities, not a new combined capability](./0058-gate-ux-tweaks-as-deltas-against-existing-capabilities.md) — **Reframes** ddr:0053
- [0066 — Provenance as inline citations on existing Why / Decisions & Rationale fields — no new field](./0066-inline-provenance-no-new-field.md)
- [0116 — The idea progress list is expressed entirely in `sai/instructions/explore.md` — the sole edit target](./0116-idea-progress-list-expressed-in-explore-md.md)
- [0122 — The findings block is the loop's sole output and handoff payload](./0122-findings-block-is-the-loops-sole-output-and-handoff-payload.md) — Refs 0058, Refs ddr:0060
- [0123 — Handed-off findings route to the design worker; the loop never applies, forwards, or regenerates](./0123-handed-off-findings-route-to-the-design-worker.md) — Refs 0047, Refs ddr:0060
- [0127 — Keep one ordered edge-case list and partition it at sliced handoff](./0127-whole-idea-edge-cases-are-partitioned-at-sliced-handoff.md)
- [0137a — The stage-advancement token is the literal next-step](./0137a-stage-advancement-token-literal-next-step.md)
- [0140a — Supervised rounds invoke the Review Engine in-session](./0140a-supervised-rounds-invoke-review-engine-in-session.md) — Refs ddr:0137a
- [0140b — Active review-loop exit reuses the existing token matcher](./0140b-active-review-loop-exit-reuses-existing-token-matcher.md)
- [0146a — A two-option crystallization-close selector replaces the literal `start-pipeline` token](./0146a-crystallization-close-selector-replaces-the-pipeline-token.md) — **Reverses** ddr:0053, **Reverses** 0058, Refs 0140b
- [0147b — Supervised mode auto-executes next-action exactly once](./0147b-supervised-mode-auto-executes-next-action-once.md) — Refs ddr:0150, Refs 0028
- [0148b — Mode-qualify every user-facing gate surface; leave standalone fetch sites untouched](./0148b-mode-qualify-every-user-facing-gate-surface.md) — Refs ddr:0150, Refs 0028, Refs 0147b
- [0149b — Structural tests co-land with the instruction sources they pin](./0149b-structural-tests-co-land-with-instruction-sources.md) — Refs 0070 — Superseded by 0262
- [0150b — Supervised visible reports stay post-proceed (fetching-body order)](./0150b-supervised-visible-reports-stay-post-proceed.md) — Refs 0147b, Refs ddr:0150
- [0158a — Single shared crystallization-turn close definition consumed by items 5, 6, and 7](./0158a-single-shared-crystallization-turn-close.md) — Refs 0146a
- [0158c — Delete the worker-owned planning-artifact review loop](./0158c-delete-worker-owned-planning-artifact-review-loop.md) — Supersedes 0139a, Refs ddr:0133b, Refs ddr:0134a
- [0159b — Supervised marker grammar stays on the two-string envelope; Explore owns the capability](./0159b-marker-grammar-stays-on-two-string-envelope.md) — Refs 0158c, Refs ddr:0114
- [0159c — Path-specific next-step lives only on Manual/unmapped after the selector](./0159c-path-specific-next-step-after-manual-selector.md) — **Amends** 0158a, Refs 0146a
- [0160b — Interactive artifact feedback gate gains a non-option review-loop note only](./0160b-interactive-gate-review-loop-note-only.md) — Refs 0028, Refs ddr:0150, Refs 0158b
- [0167b — Gate 9 is an always-evaluated opt-in selector with explicit None](./0167b-gate-9-always-evaluated-opt-in-selector.md)
- [0167c — Named Explore Auto cancellation exception in Bounded Recovery](./0167c-explore-auto-cancellation-exception-in-bounded-recovery.md) — **Amends** 0158b, Refs 0159a
- [0168b — Explore item-10 diagnosis uses Review Engine and same-worker continue_after_recovery](./0168b-explore-item-10-diagnosis-review-engine-same-worker.md) — Refs 0140a, Refs 0158c, Refs 0167c
- [0172d — Sibling worker dispatch for the fast lane](./0172d-sibling-worker-dispatch-for-the-fast-lane.md) — Refs ddr:0157, Refs ddr:0145b
- [0175b — The auto-fast implementer's writable surface is a closed exclusion list, not a defined "production code" term](./0175b-autofast-closed-exclusion-write-scope.md) — Refs 0172d
- [0185 — Remove hang rationale from sibling dispatch, keep recovery isolation](./0185-remove-hang-rationale-from-sibling-dispatch.md) — **Amends** 0172d
- [0188 — Subagents open with a ready handshake and live per role](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) — Refs 0025, Refs 0076, Refs 0077
- [0196 — An empty Implementation Details list is a user-confirmed `- None`](./0196-empty-implementation-details-needs-user-confirmation.md) — **Amends** 0137a
- [0197 — `next-step` is the only stage-advancement keyword](./0197-next-step-is-the-only-stage-advancement-keyword.md) — **Amends** 0137a
- [0202 — One live explorer per coordinator, and agents keep their own prompt cache warm](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) — **Amends** 0188, Refs 0194, Refs 0199
- [0206 — opencode dispatches subagents in the background through the v2 `subagent` tool](./0206-opencode-dispatches-subagents-in-the-background-through-the-v2-tool.md) — **Amends** 0185
- [0207 — Explore writes `Ready to Propose` block files with the native write tool into a private transfer directory](./0207-explore-writes-block-files-with-the-native-write-tool.md)
- [0209a — SAI tools take structured input from an input file](./0209a-sai-tools-take-structured-input-from-an-input-file.md) — **Amends** 0207
- [0210 — Workers are disposed unconditionally by the worker lifecycle](./0210-workers-are-disposed-unconditionally-by-the-worker-lifecycle.md) — **Amends** 0202
- [0212 — Cache warming is tool-owned and ends only on dispose](./0212-cache-warming-is-tool-owned-and-ends-only-on-dispose.md) — **Amends** 0202, Refs 0210, Refs 0211
- [0213 — opencode dispose removes the worker's shells](./0213-opencode-dispose-removes-the-workers-shells.md) — **Amends** 0210, Refs 0202
- [0215 — opencode dispose sends the dispose message after a none listing of a warming worker](./0215-opencode-dispose-message-follows-a-warming-none-listing.md) — **Amends** 0213
- [0216 — Main-session warming needs a harness session id, and warming ends as the code says](./0216-main-session-warming-needs-a-session-id.md) — **Amends** 0212
- [0217 — External processes of the backlog and publication tools run as bounded process groups](./0217-external-processes-run-as-bounded-process-groups.md)
- [0218 — Cache warming reuses the live wait through a foreground arm check](./0218-cache-warming-reuses-the-live-wait-through-an-arm-check.md) — **Amends** 0212
- [0225 — Explore machines guard preconditions, not paths](./0225-explore-machines-guard-preconditions-not-paths.md)
- [0226 — Direct Build run state lives in the store on the explore route only](./0226-direct-build-run-state-in-store-on-explore-route.md) — Refs 0225
- [0237 — The issue precheck informs and never decides](./0237-issue-precheck-informs-never-decides.md)
- [0238 — The slicing assessment is skipped only for a re-imported published change document](./0238-slicing-skip-published-change-document.md)
- [0239 — Accept a verified sole-self-assignee no-op keep without an explicit approval](./0239-sole-self-assignee-no-op-keep.md)
- [0251 — Review the Direct Build change before archive](./0251-review-the-direct-build-change-before-archive.md) — Supersedes 0246
- [0253 — Direct Build asks the expert review Start question instead of defaulting to no](./0253-direct-build-asks-the-expert-review-start-question.md) — **Amends** 0251
- [0254 — Keep closure-criterion evidence in tasks.md as a build-written Verified field](./0254-closure-criterion-evidence-as-verified-in-tasks-md.md)
- [0255 — Retire the native task panel](./0255-retire-the-native-task-panel.md) — Supersedes 0145, Supersedes 0137b, Supersedes 0169b, **Reverses** ddr:0112, **Reverses** ddr:0113
- [0252a — Single-publication backlog origin transport](./0252a-single-publication-backlog-origin-transport.md)
- [0258 — Direct Build commits one final commit after squash](./0258-direct-build-commits-one-final-commit-after-squash.md) — Supersedes 0251 (commit clauses)
- [0259 — The expert reviewer owns Direct Build code review with bounded feedback rounds](./0259-expert-owns-direct-build-review-with-bounded-feedback-rounds.md) — Supersedes 0251 (review-ownership clauses)
- [0260 — The expert writes the exclusion marks of deep-review findings under a scoped write set](./0260-expert-marks-deep-review-findings.md) — Scopes the expert's write set for deep-review (ADR 0244 exception)
- [0266 — Replace the unattended Plan route with a Plan hand-off](./0266-explore-plan-handoff.md) — Refs 0159c, Refs 0222
- [0267 — Retire the run-time access and OpenSpec preflights](./0267-retire-runtime-access-and-openspec-preflights.md) — Refs 0102
- [0268 — Explorers start without a ready handshake](./0268-explore-explorers-start-without-a-ready-handshake.md) — **Amends** 0188, Refs 0202
- [0269 — Explore's issue import is one tool call](./0269-explore-issue-import-is-one-tool-call.md) — Refs 0209a
- [0270 — Only `/sai-archive` and `/sai-backfill` accept `--fast-track`](./0270-only-archive-and-backfill-accept-fast-track.md) — **Amends** 0199, **Amends** 0201
- [0271 — The `/sai-explore` wrapper carries no receipt pointer](./0271-explore-wrapper-carries-no-receipt-pointer.md)
- [0272 — Native-picker restatements at call sites are guardrails](./0272-native-picker-restatements-are-guardrails.md)
- [0274 — `explore-idea@1` stores only what a transition reads](./0274-explore-idea-stores-only-what-a-transition-reads.md) — Refs 0225, 0273
- [0275 — Explore's readiness statement lives in the closure rule](./0275-explore-readiness-lives-in-the-closure-rule.md) — Supersedes 0038
- [0276 — `check-set` is the single pre-emit check of a change document set](./0276-check-set-is-the-single-pre-emit-check.md) — **Amends** 0237
- [0277 — `explore-slice@1` owns the slice set's route state](./0277-explore-slice-machine-owns-the-set-state.md)
- [0278 — Typographic document changes are judged over hunks the tool returns](./0278-typographic-changes-are-judged-over-tool-hunks.md)
- [0279 — The expert policy keeps only the core its consumers share](./0279-expert-policy-keeps-only-the-shared-core.md)
- [0280 — The Direct Build card's deterministic sequences live in its tools](./0280-direct-build-card-sequences-live-in-tools.md)
- [0281 — Every `/sai-plan` invocation runs both segments, with its feedback](./0281-every-plan-invocation-runs-both-segments.md) — **Amends** 0199
- [0282 — One read-only parser for the arguments of `/sai-plan`, `/sai-build`, and `/sai-direct-build`](./0282-one-parser-for-plan-build-and-direct-build-arguments.md) — Refs 0269
- [0283 — Plan opening is one state CLI operation](./0283-plan-opening-is-one-state-cli-operation.md) — Refs 0182, Refs 0281
- [0284 — Plan and Build publication answers bind the target](./0284-plan-build-publication-answers-bind-the-target.md) — Refs 0272
- [0285 — Plan producers validate their artifacts](./0285-plan-producers-validate-their-artifacts.md) — Refs 0279
- [0286 — Plan tools own scoped Git and closure](./0286-plan-tools-own-scoped-git-and-close.md) — Refs 0283, Refs 0281
- [0288 — Declared notes are part of every tool help](./0288-declared-notes-are-part-of-every-tool-help.md) — Refs 0273
- [0289 — The invocation parser refuses the retired block flags](./0289-invocation-parser-refuses-the-retired-block-flags.md) — **Amends** 0282
- [0319 — The Direct Build card is route-neutral; explore state lives in an explore overlay](./0319-the-direct-build-card-is-route-neutral.md) — Refs 0226, Refs 0280
- [0320 — Direct Build commits run through `direct-build-commit.js`](./0320-direct-build-commits-run-through-a-commit-tool.md) — Refs 0258, Refs 0280
- [0321 — `invocation.js direct-build` verifies the document reference](./0321-invocation-direct-build-verifies-the-reference.md) — Refs 0282, Refs 0289
- [0337 — `/sai-plan` owns its assignment apply; the assignment start is a `/sai-explore` step](./0337-plan-owns-its-assignment-apply-and-assignment-start-is-an-explore-step.md) — Refs 0239, Refs 0282
- [0338 — `apply-assignment` matches and applies a held assignment answer, with a read-only retry](./0338-apply-assignment-matches-and-applies-a-held-answer.md) — Refs 0239, Refs 0223
- [0339 — One assignment question decides a slice whose context changed](./0339-one-assignment-question-on-a-changed-context.md) — Refs 0338
- [0340 — `change-document.js plan-metadata` writes the spec worker's change metadata](./0340-plan-metadata-writes-the-spec-worker-metadata.md) — Refs 0276, Refs 0285
- [0341 — A Plan producer's proof rule lives in `plan/worker-common.md`](./0341-plan-producer-proof-rule-lives-in-worker-common.md) — Refs 0285, Refs 0292
- [0342 — Ask both explore question batches before backlog publication](./0342-ask-both-explore-question-batches-before-backlog-publication.md)
- [0344 — The plan RED's producer proof rule lives in its card](./0344-the-plan-red-proof-rule-lives-in-its-card.md) — Refs 0341, Refs 0285
- [0360 — The Direct Build worker start runs through one facade, and the store enforces the backlog assignment](./0360-direct-build-worker-start-runs-through-one-facade.md) — Refs 0294, Refs 0321, Refs 0338
- [0365 — Explore hands Direct Build off to `/sai-direct-build`](./0365-explore-hands-direct-build-off.md) — Refs 0226

### `/sai-backfill`

- [0007 — Diff Source for sai-backfill Selected Interactively](./0007-backfill-diff-source-interactive-selection.md) — Refs 0008
- [0172a — Fast-track backfill defers spec-conflict consent to archive's delta-spec sync gate](./0172a-fast-track-backfill-conflict-consent-lives-at-archive-sync.md)
- [0172b — Backfill inputs always ask when data is absent; fast-track only omits gates](./0172b-backfill-inputs-always-ask-flags-only-omit-gates.md)
- [0308 — The draft validator owns every backfill draft check and write](./0308-the-draft-validator-owns-every-backfill-draft-check-and-write.md) — Refs 0273, Refs 0285
- [0309 — The backfill worker routes by marker and loads one route](./0309-the-backfill-worker-routes-by-marker-and-loads-one-route.md)

### `/sai-archive`

- [0228 — Compute the archive plan with a deterministic tool run by the coordinator](./0228-archive-plan-computed-by-a-deterministic-tool.md)
- [0314 — The archive plan tool runs the archive sequences](./0314-the-archive-plan-tool-runs-the-archive-sequences.md) — Refs 0228, Refs 0273, Refs 0288
- [0315 — The archive worker routes by marker and loads one route](./0315-the-archive-worker-routes-by-marker-and-loads-one-route.md) — Refs 0309
- [0316 — The archive card carries no Direct Build route](./0316-the-archive-card-carries-no-direct-build-route.md) — Refs 0228

### `/sai-commit`

- [0005 — Verbatim Extraction of Commit Rules into commit-rules.md](./0005-verbatim-extraction-of-commit-rules.md) — Refs 0006
- [0040 — Session-scoped commit authorization lives in in-conversation working memory only](./0040-session-auth-in-memory-only.md)

### `/sai-status`

- [0356 — The status card resolves its own change name; `status-picker.md` retires](./0356-the-status-card-resolves-its-own-change-name.md) — Supersedes 0065
- [0357 — `status.js` and `change-picker.js` own their result contracts in `--help`](./0357-status-and-change-picker-tools-own-their-result-contracts-in-help.md) — Refs 0273, Refs 0288, Refs 0355

### `/sai-retrospective`

- [0351 — The retrospective collector's help owns its argument, term, and index contract](./0351-the-retrospective-collector-help-owns-its-index-contract.md) — Refs 0273, Refs 0288

### `/sai-retire-docs`

- [0354 — The retire-docs reviewer validates its verdicts file before delivery; the format lives in `validate --help`](./0354-the-retire-docs-reviewer-validates-its-verdicts-before-delivery.md) — Refs 0273, Refs 0288

### `/sai-worktree`

- [0358 — The worktree card owns its selector loop; `instructions.md` retires](./0358-the-worktree-card-owns-its-selector-loop.md) — Refs 0142, Refs 0356
- [0359 — `worktree.js` owns its result contract in `--help`](./0359-worktree-tool-owns-its-result-contract-in-help.md) — Refs 0357

### `/sai-build`

- [0152b — Build is an ordinary composition coordinator, not explore supervision](./0152b-build-ordinary-composition-coordinator-not-explore-supervision.md) — Refs 0147a, Refs 0151, Refs 0083
- [0153b — Build mints segment envelopes without boot or wrapper re-entry](./0153b-build-composition-minted-segment-envelopes.md) — Refs 0151, Refs 0152b, Refs 0075
- [0154b — Build apply segment loads through the existing apply phase adapter](./0154b-build-apply-segment-uses-existing-apply-adapter.md) — Refs 0152b, Refs 0148a, Refs 0149a
- [0155b — Implement terminal_navigation is positional (apply-pattern match)](./0155b-implement-positional-terminal-navigation.md) — Refs 0149a, Refs 0083, Refs 0152b
- [0156 — Build injects apply fast-track unconditionally; composition owns the banner](./0156-build-unconditional-apply-fast-track-banner-ownership.md) — Refs 0153b, Refs 0048, Refs 0051, Refs ddr:0052
- [0157 — Build launcher mirrors implement (not near-empty)](./0157-build-launcher-mirrors-implement.md) — Refs 0141, Refs 0142, Refs 0154b
- [0163 — Build inherits shared recovery only through the apply phase adapter](./0163-build-inherits-recovery-via-apply-adapter.md) — Refs 0154b
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0173b — Build composition inherits pointer delivery with no opt-out special case](./0173b-build-composition-inherits-pointer-delivery.md) — Refs 0172c, Refs 0163, Refs 0156
- [0187 — Composition rules live in their own orchestration file](./0187-composition-rules-live-in-their-own-orchestration-file.md) — Supersedes 0147a, Refs 0083, Refs 0152b — Superseded by 0200
- [0244 — The build expert reviewer writes production files only](./0244-build-expert-reviewer-writes-production-files-only.md)
- [0261 — Run the full suite once, at the end of each SAI command](./0261-run-full-suite-once-at-command-end.md) — **Reverses** 0233
- [0263 — /sai-merge runs a full suite only after a production or build conflict](./0263-sai-merge-runs-a-full-suite-only-after-a-production-or-build-conflict.md) — **Amends** 0261
- [0287 — Build entry issues one startability verdict](./0287-build-entry-issues-one-startability-verdict.md) — Refs 0282, Refs 0284
- [0290 — Implement startup is worktree-bound](./0290-implement-startup-is-worktree-bound.md) — Refs 0283, Refs 0287
- [0291 — Startup uses one publication target lookup](./0291-startup-uses-one-publication-target-lookup.md) — Refs 0284, Refs 0290
- [0292 — Plan and Build share the Git and execution-proof tools](./0292-plan-and-build-share-the-git-and-proof-tools.md) — Refs 0286, Refs 0285
- [0293 — Build records the closed expert stage and its review base](./0293-build-records-the-closed-expert-stage-and-its-review-base.md) — Refs 0292
- [0348 — The expert-change list loads only at its relay](./0348-the-expert-change-list-loads-only-at-its-relay.md) — Refs 0244, Refs 0293
- [0371a — The build review covers the whole build from its base commit](./0371a-the-build-review-covers-the-whole-build-from-its-base-commit.md) — Supersedes 0293 (review-base clauses)
- [0372 — The code owner has the last word on the build review](./0372-the-code-owner-has-the-last-word-on-the-build-review.md) — Refs 0371

### `/sai-build-new`, `/sai-3-implement-new`, and `/sai-4-review-new`

- [0194 — `/sai-3-implement-new` runs outside the shared orchestration](./0194-implement-new-runs-outside-the-shared-orchestration.md) — **Amends** 0188, Refs 0163, Refs 0187
- [0195 — `/sai-4-review-new` is a review-only command of the `-new` family](./0195-review-new-is-a-review-only-command-of-the-new-family.md) — **Amends** 0194
- [0198 — `/sai-build-new` selects and fixes the findings of its own review](./0198-build-new-selects-and-fixes-findings-after-its-review.md) — **Amends** 0195
- [0214 — Routed workers report through one validated file transport](./0214-routed-workers-report-through-one-validated-file-transport.md) — **Amends** 0194

### `/sai-plan`, `/sai-1-spec`, and `/sai-2-design`

- [0199 — `/sai-1-spec` and `/sai-2-design` leave the shared orchestration and compose into `/sai-plan`](./0199-spec-and-design-leave-the-shared-orchestration.md) — **Amends** 0194, Refs 0187, Refs 0188, Refs 0189
- [0209b — Publish complete plans on the change branch](./0209b-publish-complete-plans-on-the-change-branch.md) — Refs 0199, Refs 0040, Refs 0044, Refs 0045, Refs 0146b
- [0222 — `/sai-plan` asks its publication answer at the start of the run](./0222-sai-plan-asks-the-publication-answer-at-run-start.md) — Supersedes 0209b (decision 4)
- [0223 — Publication auto-approve is a standing publication grant](./0223-publication-auto-approve-is-a-standing-publication-grant.md) — **Amends** 0209b (decision 4), **Amends** 0222
- [0227b — Publication consent comes from either settings file](./0227b-publication-consent-comes-from-either-settings-file.md) — Supersedes 0224, Refs 0222, Refs 0223
- [0235 — Optional publication flags and one build hint](./0235-optional-publication-flags-and-one-build-hint.md) — **Amends** 0222
- [0361 — Plan RED runs after a decisions-only design and writes tasks.md](./0361-plan-red-runs-after-design-lite-and-writes-tasks.md) — **Amends** 0199, **Amends** 0281, **Amends** 0166a, **Amends** 0167a
- [0375 — Plan RED works step by step from a provisional tasks.md and rotates by context size](./0375-plan-red-works-step-by-step-and-rotates-by-size.md) — **Amends** 0361
- [0376 — Direct Build runs unattended, and the successful closes offer the unattended variant](./0376-unattended-direct-build-and-next-command-hints.md) — **Amends** 0266, **Amends** 0373
- [0379 — Each next-step command is printed once, with an inert (--unattended) marker](./0379-each-next-step-command-is-printed-once-with-an-inert-marker.md) — **Amends** 0376
- [0382 — The build archive hint omits `--push yes` after a confirmed push](./0382-the-build-archive-hint-omits-push-yes-after-a-confirmed-push.md) — **Amends** 0379, **Amends** 0235
- [0362 — Plan RED owns the design decisions once it starts](./0362-plan-red-owns-the-design-decisions.md) — Refs 0227a
- [0363 — The design worker is disposed on delivery](./0363-design-worker-is-disposed-on-delivery.md) — **Amends** 0202
- [0364 — Design delivers a verified Test Command](./0364-design-delivers-a-verified-test-command.md) — **Amends** 0070
- [0371b — Ask every start-up question of Plan and Direct Build in one round](./0371b-start-questions-in-one-round.md) — **Amends** 0282

### `/sai-deep-review`, `/sai-5-security`, `/sai-6-performance`, and `/sai-7-accessibility`

- [0200 — The audits and `/sai-deep-review` leave the shared orchestration, and `composition.md` retires](./0200-audits-and-deep-review-leave-the-shared-orchestration.md) — Supersedes 0187, Refs 0107b, Refs 0194, Refs 0199
- [0322 — `invocation.js deep-review` parses Start and resolves the shared parent branch](./0322-invocation-deep-review-parses-start-and-the-parent-branch.md) — Refs 0282
- [0323 — `implement-inspect` resolves the deep-review expert answer](./0323-implement-inspect-resolves-the-deep-review-expert-answer.md) — Refs 0253
- [0324 — The review and audit cards are segments of `/sai-deep-review`](./0324-review-and-audit-cards-are-deep-review-segments.md) — Refs 0200
- [0325 — Every `/sai-deep-review` commit goes through `plan-git.js`](./0325-deep-review-commits-through-plan-git.md) — Refs 0292
- [0326 — Deep-review report checks and finding states live in tools](./0326-report-checks-and-finding-states-live-in-tools.md) — Refs 0260
- [0327 — The deep-review expert stage follows the checkpoint card](./0327-deep-review-expert-stage-follows-the-checkpoint-card.md) — Refs 0292, Refs 0293

### `/sai-merge`

- [0173c — Merge collision suffixes ordered by ascending commit date](./0173c-merge-collision-suffix-order-by-commit-date.md) — Refs 0110a, Refs 0113
- [0175a — Merge renders user-facing output through a coordinator-owned presentation seam](./0175a-merge-renders-through-a-coordinator-owned-presentation-seam.md) — Refs 0075, Refs 0083, Refs 0086 — Superseded by 0201
- [0201 — `/sai-merge` leaves the shared orchestration, and the presentation seam of ADR 0175a retires](./0201-merge-leaves-the-shared-orchestration.md) — Supersedes 0175a, Refs 0173c, Refs 0194, Refs 0199, Refs 0200
- [0310 — The merge tool contracts live in the merge tool help](./0310-merge-tool-contracts-live-in-the-merge-tool-help.md) — Refs 0273, Refs 0288
- [0311 — `sai-state` opens and closes the merge run](./0311-sai-state-opens-and-closes-the-merge-run.md) — Refs 0201
- [0312 — The collision tool computes the ADR/DDR renumbering plan](./0312-the-collision-tool-computes-the-renumbering-plan.md) — Refs 0173c, Refs 0201
- [0313 — The merge write records the resolution payload](./0313-the-merge-write-records-the-resolution-payload.md) — Refs 0201
- [0374 — `/sai-merge` works from an objective and invariants, with one resolving worker and a clean-context reviewer](./0374-sai-merge-works-from-an-objective-and-invariants.md) — Supersedes clauses of 0201, 0312, 0313, Refs 0173c, Refs 0263, Refs 0311

### `/to-backlog`

- [0328 — `to-backlog.js` reads the provider registry of its own installation](./0328-to-backlog-tool-reads-its-own-provider-registry.md) — Refs 0273
- [0329 — Backlog recovery folds the single automatic retry into one call](./0329-recovery-folds-the-single-automatic-retry-into-one-call.md) — Refs 0217
- [0330 — The change-document format is its own policy](./0330-change-document-format-is-its-own-policy.md) — Refs 0252a
- [0331 — `/to-backlog` reaches its branch files through `Fetch?` overlays](./0331-to-backlog-reaches-its-branch-files-through-fetch-overlays.md) — Refs 0223, Refs 0227b
- [0332 — Backlog provider files hold only what the model acts on](./0332-backlog-provider-files-hold-only-what-the-model-acts-on.md) — Refs 0273, Refs 0288

### `/from-backlog` and `/from-next-backlog-item`

- [0352 — Backlog import tools own their result contract in `--help`; the import runs one `read` call](./0352-backlog-import-tools-own-their-result-contract-in-help.md) — Refs 0273, Refs 0288, Refs 0332

### `/to-pr`

- [0333 — `to-pr.js` reads the provider registry of its own installation](./0333-to-pr-tool-reads-its-own-provider-registry.md) — Refs 0328
- [0334 — `to-pr.js publish` owns its receipt and `resolve` reports pending files](./0334-to-pr-publish-owns-its-receipt-and-resolve-reports-pending-files.md) — Refs 0217
- [0335 — The `to-pr` unattended mode is an overlay only its callers load](./0335-to-pr-unattended-mode-is-an-overlay-only-callers-load.md) — Refs 0222, Refs 0284, Refs 0291
- [0336 — The `/to-pr` description format joins the skill; the ratings overflow is a conditional file](./0336-to-pr-description-format-joins-the-skill.md) — Refs 0331

### `/sai-cache-warmer` and `/sai-context-cache-ttl-benchmark`

- [0355 — The cache skills' tools own their contracts in `--help`; the benchmark reads the warming policy by section on demand](./0355-skill-tools-own-their-contracts-in-help.md) — Refs 0273, Refs 0288, Refs 0353

### `sai-state`

- [0178 — Uniform envelope, code registry, pinned, idempotent](./0178-uniform-envelope-code-registry-pinned-idempotent.md)
- [0179 — Pointer-only next, caller-side resolution](./0179-pointer-only-next-caller-side-resolution.md)
- [0181 — Explore-stage, first hosted machine scope](./0181-explore-stage-first-hosted-machine-scope.md)
- [0182 — CLI-based state machine with single-writer invariant](./0182-cli-state-machine-single-writer-invariant.md) — Supersedes 0176, 0177, 0180
- [0189 — The first step pointer travels with the task disclosure](./0189-first-step-pointer-travels-with-the-task.md) — **Amends** 0172c, Refs 0188
- [0236 — Keep transfer and sai-state call notes display-only](./0236-keep-transfer-and-sai-state-call-notes-display-only.md)
- [0273 — A machine's contract lives in the tool's per-machine help](./0273-machine-contract-lives-in-the-tool-help.md)

### `npx shared-ai` (install / setup / uninstall / doctor)

- [0010 — Raw readline for interactive checklist instead of npm library](./0010-readline-over-npm-for-interactive-checklist.md)
- [0011 — Regex line-level patch for config.yaml schema field instead of YAML library](./0011-regex-line-patch-over-yaml-library-for-config.md) — Refs 0010
- [0030 — Merge `opencode.json` over `opencode.jsonc` when both exist](./0030-opencode-json-over-jsonc-merge-precedence.md) — *Superseded in respect of agents; precedence continues to govern the SAI permission merge*
- [0031 — Permit declared npm dependencies in the installer (jsonc-parser)](./0031-permit-declared-npm-dependencies-in-installer.md) — **Amends** 0010, **Amends** 0011
- [0032 — Installer may execute an external installer](./0032-installer-may-execute-external-installer.md) — Refs 0031
- [0036 — Bundle CodeGraph CLI install and MCP wiring into a single boolean-returning runner](./0036-codegraph-install-bundled-runner-boolean.md)
- [0037 — `setup.js` imports the shared CodeGraph offer directly from `install-flow.js`](./0037-setup-imports-install-flow-directly.md)
- [0055 — Re-derive the uninstall deletion set and verify symmetry by test](./0055-re-derive-uninstall-deletion-set-verify-by-test.md)
- [0056 — The doctor's "fresh repo from main" is its own npx-bundled checkout](./0056-doctor-fresh-repo-is-npx-bundled-checkout.md) — Refs 0057
- [0057 — The doctor reuses uninstall-flow's enumeration as the install-graph source of truth](./0057-doctor-reuses-uninstall-enumeration-as-install-graph.md) — Refs 0055
- [0077 — Keep model and continuation mechanics in harness-specific worker bindings](./0077-harness-specific-worker-bindings.md) — Refs 0074, Refs 0075, Refs 0076
- [0084 — Use a hybrid declarative installation manifest](./0084-hybrid-declarative-installation-manifest.md) — Refs 0055, Refs 0057
- [0085 — Implement declared projection strategies with generic handlers](./0085-generic-handlers-for-declared-projection-strategies.md) — Pair with 0084, Refs 0029, Refs 0055, Refs 0057
- [0088 — Implementation harness projection boundaries](./0088-implementation-harness-projection-boundaries.md) — Refs 0084, Refs 0085, Refs 0074
- [0091 — Manifest hash evidence for retired managed destinations](./0091-manifest-hash-evidence-for-retired-managed-destinations.md) — Refs 0084, Refs 0085, Refs 0055, Refs 0057
- [0096 — Fail closed when dispatching owned worker sidecars](./0096-fail-closed-owned-worker-owner-dispatch.md) — Refs 0084, Refs 0085
- [0098 — Register the performance worker through managed projections](./0098-register-performance-worker-through-managed-projections.md) — Refs 0084, Refs 0085, Refs 0096
- [0100 — Neutral installed worker-binding destinations with harness-specific sources](./0100-neutral-installed-worker-binding-destinations.md) — Refs 0077, Refs 0084, Refs 0088
- [0101 — Exact Git-blob corpus for binding retirement ownership](./0101-exact-git-blob-corpus-for-binding-retirements.md) — Refs 0091
- [0102 — Consumer-scoped preflight for routed worker contract assets](./0102-consumer-scoped-preflight-for-routed-worker-contract-assets.md) — Refs 0100
- [0103 — Retire the inline harness model in favor of two routed harnesses](./0103-retire-inline-harness-model-in-favor-of-routed-harnesses.md)
- [0104 — Remove Copilot from the active installer inventory](./0104-remove-copilot-from-active-installer-inventory.md) — Pair with 0103
- [0110b — Additive-then-retire decomposition for the tunable-seed strategy switch](./0110b-additive-then-retire-decomposition-tunable-seed.md)
- [0119a — Shared raw-readline navigator engine in `bin/install-flow.js`](./0119a-shared-raw-readline-navigator-engine-in-install-flow.md) — Refs 0010
- [0124 — Resolve package resources separately from project destinations](./0124-separate-package-resources-from-project-destinations.md)
- [0125 — Preserve project-local agent content with a line-oriented frontmatter patch](./0125-line-preserving-frontmatter-patching-for-project-local-agents.md)
- [0126 — Replace project-local agent files through a same-directory temporary file](./0126-atomic-replacement-for-project-local-agent-files.md)
- [0128 — Keep generic OpenCode behavior in canonical SAI policies behind Fetch wrappers](./0128-canonical-generic-opencode-behavior-behind-fetch-wrappers.md)
- [0129 — Preserve OpenCode agent frontmatter and append-only local extensions](./0129-preserve-opencode-agent-frontmatter-and-local-extensions.md)
- [0130 — Reuse the recursive SAI policy projection for generic agents](./0130-reuse-recursive-sai-policy-projection-for-generic-agents.md)
- [0134 — Materialize Worker Matrix projections from the manifest and retire by hash](./0134-materialize-worker-projections-from-the-manifest-and-retire-by-hash.md)
- [0138 — Use manifest projections plus hash-gated retirement records](./0138-manifest-projections-and-hash-gated-retirement-records.md) — Refs 0091, Refs 0101, Refs 0134, Refs ddr:0123b
- [0146b — Command-owned files live in their consuming command's directory](./0146b-command-owned-files-live-in-their-consuming-command-directory.md) — Supersedes 0003, Refs 0004, Refs 0138, Refs ddr:0123b, Refs ddr:0149
- [0211 — Per-harness cache warming settings](./0211-per-harness-cache-warming-settings.md)
- [0257 — Install Claude Code commands per project only](./0257-install-claude-code-commands-per-project.md) — Refs 0084, Refs 0057
- [0366 — Claude Code coordinators inherit the session model](./0366-claude-coordinators-inherit-session-model.md) — **Amends** 0257
- [0264 — Managed-content retirement gate for installed files](./0264-managed-content-retirement-gate-for-installed-files.md) — Refs 0134, Refs 0138
- [0265 — Remove stale distributed presets by reserved prefix](./0265-remove-stale-distributed-presets-by-reserved-prefix.md) — Refs 0091, Refs 0138
- [0381 — Copy the sandbox kits into each project](./0381-copy-the-sandbox-kits-into-each-project.md) — Refs 0374

### Harness wrappers & the shared instruction layer

- [0001 — Separate per-harness instruction files for the sai subagent resolver](./0001-sai-separate-harness-files.md)
- [0004 — Source Layout and Install Path Restructure for sai-* Commands and Skills](./0004-source-layout-and-install-path-restructure.md) — Supersedes 0002, Supersedes 0003, Refs 0001
- [0009 — Claude-Specific Fetch Skill at skills/claude/fetch/](./0009-claude-specific-fetch-skill.md) — Refs 0003
- [0048 — Single-source the `--fast-track` parse in each command's body file](./0048-single-source-fast-track-parse-in-body-file.md)
- [0050 — Respect each harness's native argument-surface convention for `--fast-track`](./0050-respect-harness-native-argument-surface.md)
- [0051 — Model `--fast-track` as ephemeral in-conversation state only](./0051-ephemeral-in-conversation-fast-track-state.md) — Refs 0040
- [0074 — Harness wrappers select coordinator or inline implementation planning](./0074-harness-wrappers-select-coordinator-or-inline-implementation-planning.md) — Refs 0035
- [0077 — Keep model and continuation mechanics in harness-specific worker bindings](./0077-harness-specific-worker-bindings.md) — Refs 0074, Refs 0075, Refs 0076
- [0081 — Name shared orchestration contracts explicitly](./0081-name-shared-orchestration-contracts-explicitly.md) — Refs 0004, Refs 0075
- [0082 — Keep canonical phase workers and bindings in mirrored orchestration subtrees](./0082-canonical-phase-workers-and-mirrored-bindings.md) — Refs 0077, Refs 0078
- [0083 — Extract shared coordinator mechanics through phase adapters](./0083-shared-coordinator-mechanics-through-phase-adapters.md) — Refs 0075, Refs 0076, Refs 0079, Refs 0080
- [0092 — Group planning assets by phase without changing harness routing](./0092-group-planning-assets-by-phase-without-changing-harness-routing.md) — Refs 0082, Refs 0088, Refs 0090
- [0097 — Route performance by continuation capability](./0097-route-performance-by-continuation-capability.md) — Refs 0082, Refs 0083, Refs 0093
- [0098 — Register the performance worker through managed projections](./0098-register-performance-worker-through-managed-projections.md) — Refs 0084, Refs 0085, Refs 0096
- [0099 — Terminal routing failure and explicit fresh dispatch](./0099-terminal-routing-failure-and-explicit-fresh-dispatch.md) — Refs 0075, Refs 0076, Refs 0086
- [0100 — Neutral installed worker-binding destinations with harness-specific sources](./0100-neutral-installed-worker-binding-destinations.md) — Refs 0077, Refs 0084, Refs 0088
- [0128 — Keep generic OpenCode behavior in canonical SAI policies behind Fetch wrappers](./0128-canonical-generic-opencode-behavior-behind-fetch-wrappers.md)
- [0130 — Reuse the recursive SAI policy projection for generic agents](./0130-reuse-recursive-sai-policy-projection-for-generic-agents.md)
- [0131 — Keep OpenCode budget skills behind canonical behavior policies](./0131-canonicalize-opencode-budget-skill-behavior.md)
- [0132 — Reconcile the executor capability at the canonical Fetch boundary](./0132-reconcile-executor-capability-at-fetch-boundary.md)
- [0133 — Keep harness-native worker templates over shared dispatch syntax](./0133-harness-native-worker-templates-over-shared-dispatch-syntax.md)
- [0134 — Materialize Worker Matrix projections from the manifest and retire by hash](./0134-materialize-worker-projections-from-the-manifest-and-retire-by-hash.md)
- [0136 — Opaque boot request and card-selection contract](./0136-opaque-boot-request-and-card-selection-contract.md)
- [0137c — Change Overview preserves the generation lifecycle and write boundary](./0137c-change-overview-preserves-generation-lifecycle-and-write-boundary.md)
- [0141 — Use one shared launcher card per in-scope command](./0141-use-one-shared-launcher-card-per-in-scope-command.md)
- [0142 — Add near-empty launchers as extension points](./0142-add-near-empty-launchers-as-extension-points.md)
- [0143 — Load the boot adapter before the launcher](./0143-load-the-boot-adapter-before-the-launcher.md)
- [0147a — Three-rule composition delta lives only in command-runner.md Result Loop](./0147a-three-rule-composition-delta-in-command-runner.md) — Refs 0083, Refs 0081 — Superseded by 0187
- [0187 — Composition rules live in their own orchestration file](./0187-composition-rules-live-in-their-own-orchestration-file.md) — Supersedes 0147a, Refs 0083, Refs 0152b — Superseded by 0200
- [0150a — Recovery pool is segment-scoped under composition](./0150a-recovery-pool-segment-scoped-under-composition.md) — **Amends** 0139b, Refs 0147a
- [0151 — Composition constructs successor envelopes directly (no boot adapter)](./0151-composition-constructs-successor-envelopes-directly.md) — Refs 0136, Refs 0075, Refs 0147a
- [0152b — Build is an ordinary composition coordinator, not explore supervision](./0152b-build-ordinary-composition-coordinator-not-explore-supervision.md) — Refs 0147a, Refs 0151, Refs 0083
- [0153b — Build mints segment envelopes without boot or wrapper re-entry](./0153b-build-composition-minted-segment-envelopes.md) — Refs 0151, Refs 0152b, Refs 0075
- [0154b — Build apply segment loads through the existing apply phase adapter](./0154b-build-apply-segment-uses-existing-apply-adapter.md) — Refs 0152b, Refs 0148a, Refs 0149a
- [0155b — Implement terminal_navigation is positional (apply-pattern match)](./0155b-implement-positional-terminal-navigation.md) — Refs 0149a, Refs 0083, Refs 0152b
- [0156 — Build injects apply fast-track unconditionally; composition owns the banner](./0156-build-unconditional-apply-fast-track-banner-ownership.md) — Refs 0153b, Refs 0048, Refs 0051, Refs ddr:0052
- [0157 — Build launcher mirrors implement (not near-empty)](./0157-build-launcher-mirrors-implement.md) — Refs 0141, Refs 0142, Refs 0154b
- [0158b — Shared non-clean-closure diagnosis lives in the command runner](./0158b-shared-non-clean-closure-diagnosis-in-command-runner.md) — Refs 0150a, Refs 0083
- [0159a — Recovery budget is a three-slot distinct-diagnosis ledger](./0159a-three-slot-distinct-diagnosis-ledger.md) — **Amends** 0150a
- [0162b — Schema report templates point to write-time authority](./0162b-schema-report-templates-point-to-write-time-authority.md) — Supersedes 0106b
- [0163 — Build inherits shared recovery only through the apply phase adapter](./0163-build-inherits-recovery-via-apply-adapter.md) — Refs 0154b
- [0165 — Dual coordinator inspection channels — verifying vs phase-static](./0165-dual-coordinator-inspection-channels.md) — Refs ddr:0151b, Refs ddr:0152
- [0166b — Dual-channel exclusivity is per cause surface](./0166b-per-cause-surface-dual-channel-exclusivity.md) — **Amends** 0165
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0184 — Budget-explorer resolver lives behind canonical skills with per-harness bindings](./0184-budget-explorer-resolver-lives-behind-canonical-skills.md) — **Amends** 0001
- [0188 — Subagents open with a ready handshake and live per role](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) — Refs 0025, Refs 0076, Refs 0077
- [0252b — Retire the clean-start line](./0252b-retire-the-clean-start-line.md)

---
- [0267 — Retire the run-time access and OpenSpec preflights](./0267-retire-runtime-access-and-openspec-preflights.md) — Refs 0102
- [0271 — The `/sai-explore` wrapper carries no receipt pointer](./0271-explore-wrapper-carries-no-receipt-pointer.md)
- [0272 — Native-picker restatements at call sites are guardrails](./0272-native-picker-restatements-are-guardrails.md)
- [0358 — The worktree card owns its selector loop; `instructions.md` retires](./0358-the-worktree-card-owns-its-selector-loop.md) — Refs 0142, Refs 0356

## Cross-cutting categories

- [0107b — Unified audit severity vocabulary across the four report surfaces](./0107b-unified-audit-severity-vocabulary.md) — Supersedes 0013
- [0110b — Additive-then-retire decomposition for the tunable-seed strategy switch](./0110b-additive-then-retire-decomposition-tunable-seed.md)
- [0124 — Resolve package resources separately from project destinations](./0124-separate-package-resources-from-project-destinations.md)
- [0125 — Preserve project-local agent content with a line-oriented frontmatter patch](./0125-line-preserving-frontmatter-patching-for-project-local-agents.md)
- [0126 — Replace project-local agent files through a same-directory temporary file](./0126-atomic-replacement-for-project-local-agent-files.md)
- [0128 — Keep generic OpenCode behavior in canonical SAI policies behind Fetch wrappers](./0128-canonical-generic-opencode-behavior-behind-fetch-wrappers.md)
- [0129 — Preserve OpenCode agent frontmatter and append-only local extensions](./0129-preserve-opencode-agent-frontmatter-and-local-extensions.md)
- [0130 — Reuse the recursive SAI policy projection for generic agents](./0130-reuse-recursive-sai-policy-projection-for-generic-agents.md)
- [0131 — Keep OpenCode budget skills behind canonical behavior policies](./0131-canonicalize-opencode-budget-skill-behavior.md)
- [0132 — Reconcile the executor capability at the canonical Fetch boundary](./0132-reconcile-executor-capability-at-fetch-boundary.md)
- [0137c — Change Overview preserves the generation lifecycle and write boundary](./0137c-change-overview-preserves-generation-lifecycle-and-write-boundary.md)
- [0139b — Use a presence-only policy for bounded worker recovery](./0139b-presence-only-bounded-recovery-policy.md)
- [0140a — Supervised rounds invoke the Review Engine in-session](./0140a-supervised-rounds-invoke-review-engine-in-session.md) — Refs ddr:0137a
- [0147a — Three-rule composition delta lives only in command-runner.md Result Loop](./0147a-three-rule-composition-delta-in-command-runner.md) — Refs 0083, Refs 0081 — Superseded by 0187
- [0187 — Composition rules live in their own orchestration file](./0187-composition-rules-live-in-their-own-orchestration-file.md) — Supersedes 0147a, Refs 0083, Refs 0152b — Superseded by 0200
- [0150a — Recovery pool is segment-scoped under composition](./0150a-recovery-pool-segment-scoped-under-composition.md) — **Amends** 0139b, Refs 0147a
- [0151 — Composition constructs successor envelopes directly (no boot adapter)](./0151-composition-constructs-successor-envelopes-directly.md) — Refs 0136, Refs 0075, Refs 0147a
- [0152b — Build is an ordinary composition coordinator, not explore supervision](./0152b-build-ordinary-composition-coordinator-not-explore-supervision.md) — Refs 0147a, Refs 0151, Refs 0083
- [0153b — Build mints segment envelopes without boot or wrapper re-entry](./0153b-build-composition-minted-segment-envelopes.md) — Refs 0151, Refs 0152b, Refs 0075
- [0154b — Build apply segment loads through the existing apply phase adapter](./0154b-build-apply-segment-uses-existing-apply-adapter.md) — Refs 0152b, Refs 0148a, Refs 0149a
- [0155b — Implement terminal_navigation is positional (apply-pattern match)](./0155b-implement-positional-terminal-navigation.md) — Refs 0149a, Refs 0083, Refs 0152b
- [0156 — Build injects apply fast-track unconditionally; composition owns the banner](./0156-build-unconditional-apply-fast-track-banner-ownership.md) — Refs 0153b, Refs 0048, Refs 0051, Refs ddr:0052
- [0157 — Build launcher mirrors implement (not near-empty)](./0157-build-launcher-mirrors-implement.md) — Refs 0141, Refs 0142, Refs 0154b
- [0158b — Shared non-clean-closure diagnosis lives in the command runner](./0158b-shared-non-clean-closure-diagnosis-in-command-runner.md) — Refs 0150a, Refs 0083
- [0159a — Recovery budget is a three-slot distinct-diagnosis ledger](./0159a-three-slot-distinct-diagnosis-ledger.md) — **Amends** 0150a
- [0163 — Build inherits shared recovery only through the apply phase adapter](./0163-build-inherits-recovery-via-apply-adapter.md) — Refs 0154b
- [0164 — Self-verifiable Steps — prose and pinning tests land together](./0164-self-verifiable-steps-prose-and-tests-together.md)
- [0165 — Dual coordinator inspection channels — verifying vs phase-static](./0165-dual-coordinator-inspection-channels.md) — Refs ddr:0151b, Refs ddr:0152
- [0166b — Dual-channel exclusivity is per cause surface](./0166b-per-cause-surface-dual-channel-exclusivity.md) — **Amends** 0165
- [0167c — Named Explore Auto cancellation exception in Bounded Recovery](./0167c-explore-auto-cancellation-exception-in-bounded-recovery.md) — **Amends** 0158b, Refs 0159a
- [0168b — Explore item-10 diagnosis uses Review Engine and same-worker continue_after_recovery](./0168b-explore-item-10-diagnosis-review-engine-same-worker.md) — Refs 0140a, Refs 0158b, Refs 0167c
- [0171b — Routed runner owns the terminal documentation lifecycle](./0171b-routed-runner-owns-terminal-documentation-lifecycle.md)
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0175a — Merge renders user-facing output through a coordinator-owned presentation seam](./0175a-merge-renders-through-a-coordinator-owned-presentation-seam.md) — Refs 0075, Refs 0083, Refs 0086 — Superseded by 0201
- [0178 — Uniform envelope, code registry, pinned, idempotent](./0178-uniform-envelope-code-registry-pinned-idempotent.md)
- [0179 — Pointer-only next, caller-side resolution](./0179-pointer-only-next-caller-side-resolution.md)
- [0181 — Explore-stage, first hosted machine scope](./0181-explore-stage-first-hosted-machine-scope.md)
- [0182 — CLI-based state machine with single-writer invariant](./0182-cli-state-machine-single-writer-invariant.md) — Supersedes 0176, 0177, 0180

### Fetch resolution & path conventions

- [0004 — Source Layout and Install Path Restructure for sai-* Commands and Skills](./0004-source-layout-and-install-path-restructure.md) — Supersedes 0002, Supersedes 0003, Refs 0001
- [0009 — Claude-Specific Fetch Skill at skills/claude/fetch/](./0009-claude-specific-fetch-skill.md) — Refs 0003
- [0081 — Name shared orchestration contracts explicitly](./0081-name-shared-orchestration-contracts-explicitly.md) — Refs 0004, Refs 0075
- [0082 — Keep canonical phase workers and bindings in mirrored orchestration subtrees](./0082-canonical-phase-workers-and-mirrored-bindings.md) — Refs 0077, Refs 0078
- [0092 — Group planning assets by phase without changing harness routing](./0092-group-planning-assets-by-phase-without-changing-harness-routing.md) — Refs 0082, Refs 0088, Refs 0090
- [0097 — Route performance by continuation capability](./0097-route-performance-by-continuation-capability.md) — Refs 0082, Refs 0083, Refs 0093
- [0099 — Terminal routing failure and explicit fresh dispatch](./0099-terminal-routing-failure-and-explicit-fresh-dispatch.md) — Refs 0075, Refs 0076, Refs 0086
- [0100 — Neutral installed worker-binding destinations with harness-specific sources](./0100-neutral-installed-worker-binding-destinations.md) — Refs 0077, Refs 0084, Refs 0088
- [0128 — Keep generic OpenCode behavior in canonical SAI policies behind Fetch wrappers](./0128-canonical-generic-opencode-behavior-behind-fetch-wrappers.md)
- [0130 — Reuse the recursive SAI policy projection for generic agents](./0130-reuse-recursive-sai-policy-projection-for-generic-agents.md)
- [0131 — Keep OpenCode budget skills behind canonical behavior policies](./0131-canonicalize-opencode-budget-skill-behavior.md)
- [0132 — Reconcile the executor capability at the canonical Fetch boundary](./0132-reconcile-executor-capability-at-fetch-boundary.md)
- [0136 — Opaque boot request and card-selection contract](./0136-opaque-boot-request-and-card-selection-contract.md)
- [0138 — Use manifest projections plus hash-gated retirement records](./0138-manifest-projections-and-hash-gated-retirement-records.md) — Refs 0091, Refs 0101, Refs 0134, Refs ddr:0123b
- [0141 — Use one shared launcher card per in-scope command](./0141-use-one-shared-launcher-card-per-in-scope-command.md)
- [0142 — Add near-empty launchers as extension points](./0142-add-near-empty-launchers-as-extension-points.md)
- [0143 — Load the boot adapter before the launcher](./0143-load-the-boot-adapter-before-the-launcher.md)
- [0146b — Command-owned files live in their consuming command's directory](./0146b-command-owned-files-live-in-their-consuming-command-directory.md) — Supersedes 0003, Refs 0004, Refs 0138, Refs ddr:0123b, Refs ddr:0149
- [0152a — Overview generation contract is transported by Fetch on dispatch](./0152a-overview-generation-contract-is-transported-by-fetch-on-dispatch.md) — Refs 0146b
- [0155a — Schema change-overview instruction is an informative reference only](./0155a-schema-change-overview-instruction-is-an-informative-reference-only.md) — Refs 0146b
- [0166a — Schema design/tasks/interfaces instructions are authority pointers](./0166a-schema-design-tasks-interfaces-instructions-are-authority-pointers.md) — Pair with 0167a, Refs 0155a, Refs 0162b
- [0167a — Design/tasks/interfaces templates are structural skeletons](./0167a-design-tasks-interfaces-templates-are-structural-skeletons.md) — Pair with 0166a, Refs 0162b
- [0203 — Fetch resolution runs through a deterministic tool granted to every profile](./0203-fetch-resolution-runs-through-a-deterministic-tool.md) — Refs 0009
- [0205 — Instruction references are written inside inline code spans](./0205-instruction-references-are-written-in-inline-code-spans.md) — Refs 0203, Refs 0146b
- [0208 — Fetch resolves several subpaths in path mode](./0208-fetch-resolves-several-subpaths-in-path-mode.md) — **Amends** 0203 — Superseded by 0247
- [0247 — Fetch resolves instruction loads as a dependency tree](./0247-fetch-resolves-instruction-loads-as-a-dependency-tree.md) — Supersedes 0208 — Superseded by 0249a
- [0248 — Conditional directives carry the ? marker and the section gate](./0248-conditional-directives-carry-the-marker-and-section-gate.md) — Pair with 0247
- [0249a — Remove the fetch tree's section line](./0249a-remove-the-fetch-tree-section-line.md) — Supersedes 0247, **Amends** 0248
- [0249b — The agent decides fetch directive conditionality](./0249b-the-agent-decides-fetch-directive-conditionality.md) — **Amends** 0248
- [0353 — `fetch.js --help` owns its output contract](./0353-fetch-tool-help-owns-its-output-contract.md) — Refs 0273, Refs 0288

### Harness portability & mirror discipline

- [0001 — Separate per-harness instruction files for the sai subagent resolver](./0001-sai-separate-harness-files.md)
- [0050 — Respect each harness's native argument-surface convention for `--fast-track`](./0050-respect-harness-native-argument-surface.md)
- [0074 — Harness wrappers select coordinator or inline implementation planning](./0074-harness-wrappers-select-coordinator-or-inline-implementation-planning.md) — Refs 0035
- [0077 — Keep model and continuation mechanics in harness-specific worker bindings](./0077-harness-specific-worker-bindings.md) — Refs 0074, Refs 0075, Refs 0076
- [0078 — Design workflow selects routed or inline entry](./0078-design-workflow-selects-routed-or-inline-entry.md) — Refs 0074, Refs 0035
- [0082 — Keep canonical phase workers and bindings in mirrored orchestration subtrees](./0082-canonical-phase-workers-and-mirrored-bindings.md) — Refs 0077, Refs 0078
- [0091 — Manifest hash evidence for retired managed destinations](./0091-manifest-hash-evidence-for-retired-managed-destinations.md) — Refs 0084, Refs 0085, Refs 0055, Refs 0057
- [0092 — Group planning assets by phase without changing harness routing](./0092-group-planning-assets-by-phase-without-changing-harness-routing.md) — Refs 0082, Refs 0088, Refs 0090
- [0096 — Fail closed when dispatching owned worker sidecars](./0096-fail-closed-owned-worker-owner-dispatch.md) — Refs 0084, Refs 0085
- [0098 — Register the performance worker through managed projections](./0098-register-performance-worker-through-managed-projections.md) — Refs 0084, Refs 0085, Refs 0096
- [0099 — Terminal routing failure and explicit fresh dispatch](./0099-terminal-routing-failure-and-explicit-fresh-dispatch.md) — Refs 0075, Refs 0076, Refs 0086
- [0100 — Neutral installed worker-binding destinations with harness-specific sources](./0100-neutral-installed-worker-binding-destinations.md) — Refs 0077, Refs 0084, Refs 0088
- [0101 — Exact Git-blob corpus for binding retirement ownership](./0101-exact-git-blob-corpus-for-binding-retirements.md) — Refs 0091
- [0102 — Consumer-scoped preflight for routed worker contract assets](./0102-consumer-scoped-preflight-for-routed-worker-contract-assets.md) — Refs 0100
- [0103 — Retire the inline harness model in favor of two routed harnesses](./0103-retire-inline-harness-model-in-favor-of-routed-harnesses.md)
- [0104 — Remove Copilot from the active installer inventory](./0104-remove-copilot-from-active-installer-inventory.md) — Pair with 0103
- [0133 — Keep harness-native worker templates over shared dispatch syntax](./0133-harness-native-worker-templates-over-shared-dispatch-syntax.md)
- [0134 — Materialize Worker Matrix projections from the manifest and retire by hash](./0134-materialize-worker-projections-from-the-manifest-and-retire-by-hash.md)
- [0138 — Use manifest projections plus hash-gated retirement records](./0138-manifest-projections-and-hash-gated-retirement-records.md) — Refs 0091, Refs 0101, Refs 0134, Refs ddr:0123b
- [0141 — Use one shared launcher card per in-scope command](./0141-use-one-shared-launcher-card-per-in-scope-command.md)
- [0142 — Add near-empty launchers as extension points](./0142-add-near-empty-launchers-as-extension-points.md)
- [0143 — Load the boot adapter before the launcher](./0143-load-the-boot-adapter-before-the-launcher.md)
- [0144 — The three planning-phase coordinators drop the scoped `Bash(date:*)` entry](./0144-planning-coordinators-drop-the-scoped-date-shell-entry.md) — Supersedes 0117a, Refs 0118a, Refs ddr:0141
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0184 — Budget-explorer resolver lives behind canonical skills with per-harness bindings](./0184-budget-explorer-resolver-lives-behind-canonical-skills.md) — **Amends** 0001

### Argument passing & change-name resolution

- [0075 — Normalize coordinator-worker exchange around an invocation envelope and lifecycle payload](./0075-normalized-invocation-envelope-and-lifecycle-payload.md) — Pair with 0076
- [0099 — Terminal routing failure and explicit fresh dispatch](./0099-terminal-routing-failure-and-explicit-fresh-dispatch.md) — Refs 0075, Refs 0076, Refs 0086
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0356 — The status card resolves its own change name; `status-picker.md` retires](./0356-the-status-card-resolves-its-own-change-name.md) — Supersedes 0065

### Fast-track mode

- [0048 — Single-source the `--fast-track` parse in each command's body file](./0048-single-source-fast-track-parse-in-body-file.md)
- [0050 — Respect each harness's native argument-surface convention for `--fast-track`](./0050-respect-harness-native-argument-surface.md)
- [0051 — Model `--fast-track` as ephemeral in-conversation state only](./0051-ephemeral-in-conversation-fast-track-state.md) — Refs 0040
- [0059 — The fast-track branch auto-stay rule lives in `apply.md`, not in the `implement.md` Prerequisites template](./0059-fast-track-auto-stay-branch-rule-in-apply.md) — Pair with 0052
- [0148a — Keep the three-file apply layout; redefine normative homes](./0148a-keep-three-file-apply-layout-redefine-normative-homes.md) — Refs 0083
- [0149a — Parameterized terminal_navigation binds two actions; no phase fork](./0149a-parameterized-terminal-navigation-two-actions.md) — Refs 0083, Refs 0148a
- [0156 — Build injects apply fast-track unconditionally; composition owns the banner](./0156-build-unconditional-apply-fast-track-banner-ownership.md) — Refs 0153b, Refs 0048, Refs 0051, Refs ddr:0052
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0270 — Only `/sai-archive` and `/sai-backfill` accept `--fast-track`](./0270-only-archive-and-backfill-accept-fast-track.md) — **Amends** 0199, **Amends** 0201

### Commit authorization, staging & message rules

- [0005 — Verbatim Extraction of Commit Rules into commit-rules.md](./0005-verbatim-extraction-of-commit-rules.md) — Refs 0006
- [0006 — Load commit-rules at Git Operations Section Header in apply.md](./0006-commit-rules-fetch-placement-in-apply.md) — Refs 0005
- [0040 — Session-scoped commit authorization lives in in-conversation working memory only](./0040-session-auth-in-memory-only.md)
- [0044 — Preview committed-files block from intended add-list instead of git index](./0044-preview-committed-block-from-add-list-not-index.md)
- [0045 — Pin staged file set to previewed add-list with deferred timing preserved](./0045-pin-staged-set-to-previewed-add-list.md) — Pair with 0044
- [0373 — Unattended runs publish by default](./0373-unattended-runs-publish-by-default.md)

### Subagent dispatch & report contract

- [0017 — Same-model Step-execution dispatch via omitted `model:` parameter](./0017-same-model-dispatch-via-omitted-model-param.md)
- [0020 — Ephemeral in-context technical-learnings memory for the apply coordinator](./0020-ephemeral-in-context-technical-learnings-memory.md) — Refs 0019
- [0025 — Blind test-writer receives injected context; implementation dispatch is barred from test files](./0025-blind-test-writer-impl-test-prohibition.md)
- [0075 — Normalize coordinator-worker exchange around an invocation envelope and lifecycle payload](./0075-normalized-invocation-envelope-and-lifecycle-payload.md) — Pair with 0076
- [0076 — Resume the current planning worker before reconstructing from durable artifacts](./0076-resume-worker-before-durable-reconstruction.md) — Pair with 0075
- [0077 — Keep model and continuation mechanics in harness-specific worker bindings](./0077-harness-specific-worker-bindings.md) — Refs 0074, Refs 0075, Refs 0076
- [0079 — Design worker notices and reconstruction metadata](./0079-design-worker-notices-and-reconstruction-metadata.md) — Refs 0075, Refs 0076
- [0083 — Extract shared coordinator mechanics through phase adapters](./0083-shared-coordinator-mechanics-through-phase-adapters.md) — Refs 0075, Refs 0076, Refs 0079, Refs 0080
- [0086 — Separate worker write journals from the coordinator changed-file union](./0086-worker-journals-and-coordinator-union.md) — Refs 0075, Refs 0076
- [0087 — Implementation phase adapter and durable verification](./0087-implementation-phase-adapter-and-durable-verification.md) — Refs 0083, Refs 0086
- [0099 — Terminal routing failure and explicit fresh dispatch](./0099-terminal-routing-failure-and-explicit-fresh-dispatch.md) — Refs 0075, Refs 0076, Refs 0086
- [0105 — Two-stage verification for the audit-derived-step append](./0105-two-stage-audit-append-verification.md) — Refs ddr:0021, Refs 0087
- [0147a — Three-rule composition delta lives only in command-runner.md Result Loop](./0147a-three-rule-composition-delta-in-command-runner.md) — Refs 0083, Refs 0081 — Superseded by 0187
- [0187 — Composition rules live in their own orchestration file](./0187-composition-rules-live-in-their-own-orchestration-file.md) — Supersedes 0147a, Refs 0083, Refs 0152b — Superseded by 0200
- [0148a — Keep the three-file apply layout; redefine normative homes](./0148a-keep-three-file-apply-layout-redefine-normative-homes.md) — Refs 0083
- [0149a — Parameterized terminal_navigation binds two actions; no phase fork](./0149a-parameterized-terminal-navigation-two-actions.md) — Refs 0083, Refs 0148a
- [0150a — Recovery pool is segment-scoped under composition](./0150a-recovery-pool-segment-scoped-under-composition.md) — **Amends** 0139b, Refs 0147a
- [0151 — Composition constructs successor envelopes directly (no boot adapter)](./0151-composition-constructs-successor-envelopes-directly.md) — Refs 0136, Refs 0075, Refs 0147a
- [0152b — Build is an ordinary composition coordinator, not explore supervision](./0152b-build-ordinary-composition-coordinator-not-explore-supervision.md) — Refs 0147a, Refs 0151, Refs 0083
- [0153b — Build mints segment envelopes without boot or wrapper re-entry](./0153b-build-composition-minted-segment-envelopes.md) — Refs 0151, Refs 0152b, Refs 0075
- [0154a — Contract-load failure is parent-authored generation-error](./0154a-contract-load-failure-is-parent-authored-generation-error.md)
- [0155b — Implement terminal_navigation is positional (apply-pattern match)](./0155b-implement-positional-terminal-navigation.md) — Refs 0149a, Refs 0083, Refs 0152b
- [0158b — Shared non-clean-closure diagnosis lives in the command runner](./0158b-shared-non-clean-closure-diagnosis-in-command-runner.md) — Refs 0150a, Refs 0083
- [0159a — Recovery budget is a three-slot distinct-diagnosis ledger](./0159a-three-slot-distinct-diagnosis-ledger.md) — **Amends** 0150a
- [0160a — Apply Known-False Report Recovery branches by locus with five-part recovery content](./0160a-known-false-report-recovery-branches-by-locus.md) — Refs 0159a, Refs 0161a
- [0161a — Bounded coordinator-owned plan-artifact repair with Coverage Signature](./0161a-bounded-plan-artifact-repair-coverage-signature.md) — Refs 0160a
- [0192 — Apply recovery is disclosed on failure, and the Coverage Signature is an invariant](./0192-apply-recovery-is-disclosed-on-failure-with-a-coverage-signature-invariant.md) — **Amends** 0161a, Refs 0160a, Refs 0172c
- [0162a — Unpassable RED/GREEN STOP maps to failed blocking-contradiction with evidence-backed veto](./0162a-unpassable-stop-failed-blocking-contradiction.md) — Refs ddr:0151b, Refs ddr:0152
- [0165 — Dual coordinator inspection channels — verifying vs phase-static](./0165-dual-coordinator-inspection-channels.md) — Refs ddr:0151b, Refs ddr:0152
- [0166b — Dual-channel exclusivity is per cause surface](./0166b-per-cause-surface-dual-channel-exclusivity.md) — **Amends** 0165
- [0167c — Named Explore Auto cancellation exception in Bounded Recovery](./0167c-explore-auto-cancellation-exception-in-bounded-recovery.md) — **Amends** 0158b, Refs 0159a
- [0171c — Single-string invocation envelope across active SAI surfaces](./0171c-single-string-invocation-envelope.md) — Supersedes 0166, **Reframes** 0159b, Refs 0136, Refs ddr:0114
- [0175a — Merge renders user-facing output through a coordinator-owned presentation seam](./0175a-merge-renders-through-a-coordinator-owned-presentation-seam.md) — Refs 0075, Refs 0083, Refs 0086 — Superseded by 0201
- [0186 — Gate order after a Step worker report, without a per-Step human gate](./0186-gate-order-without-per-step-human-gate.md) — Supersedes 0019, Refs 0018
- [0188 — Subagents open with a ready handshake and live per role](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) — Refs 0025, Refs 0076, Refs 0077
- [0202 — One live explorer per coordinator, and agents keep their own prompt cache warm](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) — **Amends** 0188, Refs 0194, Refs 0199
- [0206 — opencode dispatches subagents in the background through the v2 `subagent` tool](./0206-opencode-dispatches-subagents-in-the-background-through-the-v2-tool.md) — **Amends** 0185
- [0210 — Workers are disposed unconditionally by the worker lifecycle](./0210-workers-are-disposed-unconditionally-by-the-worker-lifecycle.md) — **Amends** 0202
- [0212 — Cache warming is tool-owned and ends only on dispose](./0212-cache-warming-is-tool-owned-and-ends-only-on-dispose.md) — **Amends** 0202, Refs 0210, Refs 0211
- [0213 — opencode dispose removes the worker's shells](./0213-opencode-dispose-removes-the-workers-shells.md) — **Amends** 0210, Refs 0202
- [0215 — opencode dispose sends the dispose message after a none listing of a warming worker](./0215-opencode-dispose-message-follows-a-warming-none-listing.md) — **Amends** 0213
- [0216 — Main-session warming needs a harness session id, and warming ends as the code says](./0216-main-session-warming-needs-a-session-id.md) — **Amends** 0212
- [0217 — External processes of the backlog and publication tools run as bounded process groups](./0217-external-processes-run-as-bounded-process-groups.md)
- [0218 — Cache warming reuses the live wait through a foreground arm check](./0218-cache-warming-reuses-the-live-wait-through-an-arm-check.md) — **Amends** 0212
- [0219 — Coordinators recover undelivered worker reports with a background watch](./0219-coordinators-recover-undelivered-worker-reports-with-a-background-watch.md) — Refs 0214, Refs 0218 — Superseded by 0299
- [0220 — opencode dispose closes the worker's cache-warm chain](./0220-opencode-dispose-closes-the-workers-cache-warm-chain.md) — **Amends** 0213
- [0221 — Claude Code dispatches opencode-routed agents through the OpenCode CLI](./0221-claude-code-dispatches-opencode-routed-agents-through-the-opencode-cli.md) — **Amends** 0077, **Amends** 0133
- [0240 — Opencode dispatches Claude-routed workers through the Claude Code CLI](./0240-opencode-dispatches-claude-routed-workers-through-the-claude-code-cli.md) — Pair with 0221
- [0241 — A Claude-routed worker runs as the Claude Code session agent](./0241-claude-routed-worker-runs-as-claude-code-session-agent.md) — Refs 0221, Refs 0240
- [0231 — Budget agents deliver results as saved report references](./0231-budget-agents-deliver-results-as-saved-report-references.md)
- [0234 — Coordinators receive worker reports in one recording call](./0234-coordinators-receive-worker-reports-in-one-recording-call.md) — **Amends** 0219 — Superseded by 0298
- [0242 — Adversarial expert review is a pinned routed worker](./0242-adversarial-expert-review-pinned-routed-worker.md)
- [0250 — Install the expert review worker from a self-contained prompt](./0250-install-the-expert-review-worker-from-a-self-contained-prompt.md) — Refs 0242
- [0256 — Load budget dispatch policies lazily at the first dispatch](./0256-budget-dispatch-policies-load-lazily-at-first-dispatch.md) — **Amends** 0131
- [0264 — The expert worker owns finishing a draft](./0264-expert-worker-owns-finishing-a-draft.md) — **Amends** 0242, Refs 0259
- [0268 — Explorers start without a ready handshake](./0268-explore-explorers-start-without-a-ready-handshake.md) — **Amends** 0188, Refs 0202
- [0294 — Routed workers start with their task](./0294-routed-workers-start-with-their-task.md) — **Amends** 0188, **Amends** 0268, Refs 0221, Refs 0240
- [0295 — Workers validate their report at save time](./0295-workers-validate-their-report-at-save-time.md) — **Amends** 0214, Refs 0234, Refs 0264
- [0297 — Implement resume disposes recorded worker handles](./0297-implement-resume-disposes-recorded-worker-handles.md) — **Amends** 0210
- [0298 — Subagent reports are coordinator-named files with no loss recovery](./0298-subagent-reports-are-coordinator-named-files-with-no-loss-recovery.md) — Supersedes 0234, **Amends** 0214, **Amends** 0231, **Amends** 0295
- [0299 — Hung workers are detected by directory activity, a ping, and a grace window](./0299-hung-workers-are-detected-by-directory-activity.md) — Supersedes 0219, Supersedes 0296
- [0300 — Continuations wait for the end of the subagent's turn](./0300-continuations-wait-for-the-end-of-the-subagent-turn.md) — Refs 0294, Refs 0221, Refs 0240
- [0301 — Dispose renames the worker's report directory; only native opencode workers check liveness](./0301-dispose-renames-the-worker-report-directory.md) — **Amends** 0297, Refs 0213
- [0302 — One dispose tool call per dispose point, closing warming chains by session](./0302-one-dispose-tool-per-dispose-point.md) — **Amends** 0210, **Amends** 0213, **Amends** 0215, **Amends** 0220
- [0303 — Subagent warming without the diagnostic line, the wake repeat, or the dispose message](./0303-subagent-warming-without-diagnostic-or-wake-repeat.md) — **Amends** 0202, **Amends** 0212
- [0304 — The agent ↔ subagent protocol is two policies, with the schema in the validator's help](./0304-the-protocol-is-two-policies.md) — Refs 0214, Refs 0273, Refs 0288
- [0305 — The report directory call answers the route of each creation](./0305-the-report-directory-call-answers-the-route.md) — **Amends** 0221, **Amends** 0240, **Amends** 0304, Refs 0268
- [0306 — Cross-route messages live in the worker's directory, and both `start` tools publish their handle](./0306-cross-route-messages-live-in-the-worker-directory.md) — **Amends** 0294, **Amends** 0221, **Amends** 0240
- [0307 — The dispose batch stops no watch; the directory rename ends it](./0307-dispose-ends-running-watches-through-the-rename.md) — **Amends** 0302, Refs 0299, Refs 0301
- [0377 — Bind the warming chain to the report directory and close it two ways](./0377-bind-the-warm-chain-to-the-report-directory.md) — **Amends** 0302
- [0343 — Workers read only their own report shapes, from `validate --help --command <name>`](./0343-workers-read-only-their-own-report-shapes.md) — Refs 0304, Refs 0288
- [0349 — A budget agent loads each rule once](./0349-a-budget-agent-loads-each-rule-once.md) — Refs 0231, Refs 0256
- [0350 — A budget binding keeps only what its dispatcher acts on](./0350-a-budget-binding-keeps-only-what-its-dispatcher-acts-on.md) — Refs 0202, Refs 0256
- [0367 — Workers fix what follows from approved decisions and delegate changes of approved behavior](./0367-workers-fix-what-follows-from-approved-decisions-and-delegate-changes-of-approved-behavior.md)
- [0368 — The watch reports a saved report whose handback did not arrive](./0368-the-watch-reports-a-saved-report-whose-handback-did-not-arrive.md) — **Amends** 0299

### Testability routing & RED → GREEN

- [0025 — Blind test-writer receives injected context; implementation dispatch is barred from test files](./0025-blind-test-writer-impl-test-prohibition.md)
- [0064 — Instruction-file-only Steps are classified non-testable](./0064-instruction-only-steps-classified-non-testable.md)
- [0070 — Test Command carries the project's parameterised scoping idiom, not a bare suite command](./0070-test-command-carries-parameterised-scoping-idiom.md)
- [0115 — Three-part dispatch-routing condition (RED block, Step Contract, AND production surface)](./0115-three-part-dispatch-routing-condition.md) — Supersedes 0071
- [0149b — Structural tests co-land with the instruction sources they pin](./0149b-structural-tests-co-land-with-instruction-sources.md) — Refs 0070 — Superseded by 0262
- [0227a — Design leaves the test oracle in code](./0227a-design-leaves-the-test-oracle-in-code.md)
- [0229 — Design artifacts record only what the plan tests do not express](./0229-design-artifacts-record-only-what-plan-tests-do-not-express.md) — Amends 0227a
- [0262 — Tests do not pin instruction prose](./0262-tests-do-not-pin-instruction-prose.md) — Supersedes 0149b, Refs 0064
- [0345 — The implement worker base loads only what every caller uses](./0345-the-implement-worker-base-loads-only-what-every-caller-uses.md) — Refs 0341
- [0346 — `SAI_LEARNINGS.md` readers load a consumption policy](./0346-sai-learnings-readers-load-a-consumption-policy.md) — Refs 0341
- [0347 — GREEN's proof and `test_command` rules live in its card](./0347-green-proof-and-test-command-rules-live-in-its-card.md) — Refs 0344, Refs 0345

### The `interfaces.md` contract

- [0022 — interfaces.md is a standalone, step-keyed artifact rather than a section of tasks.md](./0022-interfaces-artifact-standalone-file.md)
- [0023 — interfaces.md is an optional soft dependency, not a schema hard requirement](./0023-interfaces-soft-dependency.md)
- [0115 — Three-part dispatch-routing condition (RED block, Step Contract, AND production surface)](./0115-three-part-dispatch-routing-condition.md) — Supersedes 0071

### Gates, decision summaries & feedback loops

- [0015 — Decision summary precedes the completion sentinel](./0015-decision-summary-precedes-completion-sentinel.md) — **Amends** ddr:0014
- [0028 — The feedback gate takes three named parameters supplied inline at the fetch site](./0028-gate-parameters-inline-at-fetch-site.md)
- [0046 — Single-object amendment audit with overwrite-latest semantics](./0046-single-object-amendment-audit.md)
- [0047 — Keep the amendment path distinct from the artifact-feedback-gate](./0047-amendment-path-distinct-from-feedback-gate.md) — Refs 0028
- [0058 — The explore/feedback gate UX tweaks are expressed as deltas against the existing capabilities, not a new combined capability](./0058-gate-ux-tweaks-as-deltas-against-existing-capabilities.md) — **Reframes** ddr:0053
- [0147b — Supervised mode auto-executes next-action exactly once](./0147b-supervised-mode-auto-executes-next-action-once.md) — Refs ddr:0150, Refs 0028
- [0148b — Mode-qualify every user-facing gate surface; leave standalone fetch sites untouched](./0148b-mode-qualify-every-user-facing-gate-surface.md) — Refs ddr:0150, Refs 0028, Refs 0147b
- [0150b — Supervised visible reports stay post-proceed (fetching-body order)](./0150b-supervised-visible-reports-stay-post-proceed.md) — Refs 0147b, Refs ddr:0150
- [0160b — Interactive artifact feedback gate gains a non-option review-loop note only](./0160b-interactive-gate-review-loop-note-only.md) — Refs 0028, Refs ddr:0150, Refs 0158c
- [0175a — Merge renders user-facing output through a coordinator-owned presentation seam](./0175a-merge-renders-through-a-coordinator-owned-presentation-seam.md) — Refs 0075, Refs 0083, Refs 0086 — Superseded by 0201
- [0243 — Expert review answer is resolved once at Start](./0243-expert-review-answer-resolved-at-start.md)
- [0245 — Expert review settings store ask as a real value](./0245-expert-review-settings-store-ask-as-a-real-value.md)
- [0272 — Native-picker restatements at call sites are guardrails](./0272-native-picker-restatements-are-guardrails.md)

### Explore crystallization & the review loop

- [0378 — An external prerequisite travels as `Blocked by:`, apart from `Depends on:`](./0378-external-prerequisites-travel-as-blocked-by.md) — Refs 0266
- [0380 — Published relations live inside `## Change`, and every reference key takes URLs](./0380-published-relations-live-inside-the-change-section.md) — **Amends** 0378
- [0039 — Align baseline `explore-*` spec emission-timing language via MODIFIED deltas](./0039-align-explore-spec-emission-timing-language.md) — Pair with 0038
- [0043 — Append crystallization language gate as item 8; do not renumber items 1–7 in `explore.md`](./0043-append-crystallization-gate-as-item-8.md) — Refs 0038
- [0054 — Reuse item 3's path-keyed Persistence rule for post-crystallization review-loop re-asks](./0054-reuse-item-3-persistence-rule-for-review-loop.md)
- [0066 — Provenance as inline citations on existing Why / Decisions & Rationale fields — no new field](./0066-inline-provenance-no-new-field.md)
- [0116 — The idea progress list is expressed entirely in `sai/instructions/explore.md` — the sole edit target](./0116-idea-progress-list-expressed-in-explore-md.md)
- [0122 — The findings block is the loop's sole output and handoff payload](./0122-findings-block-is-the-loops-sole-output-and-handoff-payload.md) — Refs 0058, Refs ddr:0060
- [0123 — Handed-off findings route to the design worker; the loop never applies, forwards, or regenerates](./0123-handed-off-findings-route-to-the-design-worker.md) — Refs 0047, Refs ddr:0060
- [0127 — Keep one ordered edge-case list and partition it at sliced handoff](./0127-whole-idea-edge-cases-are-partitioned-at-sliced-handoff.md)
- [0137a — The stage-advancement token is the literal next-step](./0137a-stage-advancement-token-literal-next-step.md)
- [0140b — Active review-loop exit reuses the existing token matcher](./0140b-active-review-loop-exit-reuses-existing-token-matcher.md)
- [0146a — A two-option crystallization-close selector replaces the literal `start-pipeline` token](./0146a-crystallization-close-selector-replaces-the-pipeline-token.md) — **Reverses** ddr:0053, **Reverses** 0058, Refs 0140b
- [0158c — Delete the worker-owned planning-artifact review loop](./0158c-delete-worker-owned-planning-artifact-review-loop.md) — Supersedes 0139a, Refs ddr:0133b, Refs ddr:0134a
- [0159b — Supervised marker grammar stays on the two-string envelope; Explore owns the capability](./0159b-marker-grammar-stays-on-two-string-envelope.md) — Refs 0158c, Refs ddr:0114
- [0159c — Path-specific next-step lives only on Manual/unmapped after the selector](./0159c-path-specific-next-step-after-manual-selector.md) — **Amends** 0158a, Refs 0146a
- [0160b — Interactive artifact feedback gate gains a non-option review-loop note only](./0160b-interactive-gate-review-loop-note-only.md) — Refs 0028, Refs ddr:0150, Refs 0158c
- [0161b — Capability deltas stay change-local until archive sync](./0161b-capability-deltas-stay-change-local-until-archive.md) — Refs 0158c
- [0196 — An empty Implementation Details list is a user-confirmed `- None`](./0196-empty-implementation-details-needs-user-confirmation.md) — **Amends** 0137a
- [0197 — `next-step` is the only stage-advancement keyword](./0197-next-step-is-the-only-stage-advancement-keyword.md) — **Amends** 0137a
- [0207 — Explore writes `Ready to Propose` block files with the native write tool into a private transfer directory](./0207-explore-writes-block-files-with-the-native-write-tool.md)
- [0230 — The issue format is the only crystallized change format](./0230-issue-format-is-the-only-crystallized-change-format.md)

### Artifact metadata & routing tokens

- [0066 — Provenance as inline citations on existing Why / Decisions & Rationale fields — no new field](./0066-inline-provenance-no-new-field.md)
- [0069 — Test Command is a sibling field of Implementation Context, outside the Conventions bullet quota](./0069-test-command-sibling-field-outside-conventions-quota.md)
- [0070 — Test Command carries the project's parameterised scoping idiom, not a bare suite command](./0070-test-command-carries-parameterised-scoping-idiom.md)
- [0108 — Tasks files-affected entries carry a closed four-letter change-type vocabulary](./0108-tasks-files-affected-change-type-vocabulary.md)
- [0109 — R change-type entry is a single move entry, never a delete-plus-add pair](./0109-r-change-type-single-move-entry.md) — Refs 0108
- [0204 — Azure Markdown work items carry the slice marker as a fenced code block](./0204-azure-markdown-slice-marker-as-fenced-code-block.md)
- [0369 — Group glossary definitions by domain context](./0369-group-glossary-definitions-by-domain-context.md)
- [0370 — Migrate the old glossary on the first term write](./0370-migrate-the-old-glossary-on-the-first-term-write.md)

### Installer dependency policy & external tooling

- [0010 — Raw readline for interactive checklist instead of npm library](./0010-readline-over-npm-for-interactive-checklist.md)
- [0011 — Regex line-level patch for config.yaml schema field instead of YAML library](./0011-regex-line-patch-over-yaml-library-for-config.md) — Refs 0010
- [0030 — Merge `opencode.json` over `opencode.jsonc` when both exist](./0030-opencode-json-over-jsonc-merge-precedence.md) — *Superseded in respect of agents; precedence continues to govern the SAI permission merge*
- [0031 — Permit declared npm dependencies in the installer (jsonc-parser)](./0031-permit-declared-npm-dependencies-in-installer.md) — **Amends** 0010, **Amends** 0011
- [0032 — Installer may execute an external installer](./0032-installer-may-execute-external-installer.md) — Refs 0031
- [0036 — Bundle CodeGraph CLI install and MCP wiring into a single boolean-returning runner](./0036-codegraph-install-bundled-runner-boolean.md)
- [0037 — `setup.js` imports the shared CodeGraph offer directly from `install-flow.js`](./0037-setup-imports-install-flow-directly.md)
- [0055 — Re-derive the uninstall deletion set and verify symmetry by test](./0055-re-derive-uninstall-deletion-set-verify-by-test.md)
- [0056 — The doctor's "fresh repo from main" is its own npx-bundled checkout](./0056-doctor-fresh-repo-is-npx-bundled-checkout.md) — Refs 0057
- [0057 — The doctor reuses uninstall-flow's enumeration as the install-graph source of truth](./0057-doctor-reuses-uninstall-enumeration-as-install-graph.md) — Refs 0055
- [0084 — Use a hybrid declarative installation manifest](./0084-hybrid-declarative-installation-manifest.md) — Refs 0055, Refs 0057
- [0085 — Implement declared projection strategies with generic handlers](./0085-generic-handlers-for-declared-projection-strategies.md) — Pair with 0084, Refs 0029, Refs 0055, Refs 0057
- [0088 — Implementation harness projection boundaries](./0088-implementation-harness-projection-boundaries.md) — Refs 0084, Refs 0085, Refs 0074
- [0096 — Fail closed when dispatching owned worker sidecars](./0096-fail-closed-owned-worker-owner-dispatch.md) — Refs 0084, Refs 0085
- [0119a — Shared raw-readline navigator engine in `bin/install-flow.js`](./0119a-shared-raw-readline-navigator-engine-in-install-flow.md) — Refs 0010
- [0134 — Materialize Worker Matrix projections from the manifest and retire by hash](./0134-materialize-worker-projections-from-the-manifest-and-retire-by-hash.md)
- [0138 — Use manifest projections plus hash-gated retirement records](./0138-manifest-projections-and-hash-gated-retirement-records.md) — Refs 0091, Refs 0101, Refs 0134, Refs ddr:0123b
- [0172a — Fast-track backfill defers spec-conflict consent to archive's delta-spec sync gate](./0172a-fast-track-backfill-conflict-consent-lives-at-archive-sync.md)
- [0172b — Backfill inputs always ask when data is absent; fast-track only omits gates](./0172b-backfill-inputs-always-ask-flags-only-omit-gates.md)
- [0374 — Run the shared-ai sandboxes on Docker Sandboxes (sbx) instead of an own container](./0374-run-the-shared-ai-sandboxes-on-docker-sandboxes-sbx-instead-of-an-own-container.md)

---

## ADRs that extend or correct prior ones

| ADR | Action | Over |
|---|---|---|
| [0004](./0004-source-layout-and-install-path-restructure.md) | supersedes | [0002](./0002-sai-harness-files-under-claude-instructions.md) |
| [0004](./0004-source-layout-and-install-path-restructure.md) | supersedes | [0003](./0003-fetch-path-convention-commands-sai.md) |
| [0015](./0015-decision-summary-precedes-completion-sentinel.md) | amends | [0014](../ddr/0014-decision-summary-derived-from-artifacts-only.md) |
| [0013](./0013-mmut-n-finding-namespace-for-mutation-analysis.md) | amends | [0012](./0012-mutation-analysis-as-dedicated-protocol-section.md) |
| [0031](./0031-permit-declared-npm-dependencies-in-installer.md) | amends | [0010](./0010-readline-over-npm-for-interactive-checklist.md) |
| [0031](./0031-permit-declared-npm-dependencies-in-installer.md) | amends | [0011](./0011-regex-line-patch-over-yaml-library-for-config.md) |
| [0058](./0058-gate-ux-tweaks-as-deltas-against-existing-capabilities.md) | reframes | [0053](../ddr/0053-post-crystallization-review-once-per-turn.md) |
| [0071](./0071-two-part-dispatch-routing-condition.md) | supersedes | [0024](./0024-split-only-testable-steps.md) |
| [0073](./0073-durable-channel-is-the-deviations-appendix.md) | reframes | [0020](./0020-ephemeral-in-context-technical-learnings-memory.md) |
| [0107b](./0107b-unified-audit-severity-vocabulary.md) | supersedes | [0013](./0013-mmut-n-finding-namespace-for-mutation-analysis.md) |
| [0115](./0115-three-part-dispatch-routing-condition.md) | supersedes | [0071](./0071-two-part-dispatch-routing-condition.md) |
| [0144](./0144-planning-coordinators-drop-the-scoped-date-shell-entry.md) | supersedes | [0117a](./0117a-planning-coordinators-scoped-shell-entry.md) |
| [0146b](./0146b-command-owned-files-live-in-their-consuming-command-directory.md) | supersedes | [0003](./0003-fetch-path-convention-commands-sai.md) |
| [0146a](./0146a-crystallization-close-selector-replaces-the-pipeline-token.md) | reverses | [0053](../ddr/0053-post-crystallization-review-once-per-turn.md) |
| [0146a](./0146a-crystallization-close-selector-replaces-the-pipeline-token.md) | reverses | [0058](./0058-gate-ux-tweaks-as-deltas-against-existing-capabilities.md) |
| [0150a](./0150a-recovery-pool-segment-scoped-under-composition.md) | amends | [0139b](./0139b-presence-only-bounded-recovery-policy.md) |
| [0158c](./0158c-delete-worker-owned-planning-artifact-review-loop.md) | supersedes | [0139a](./0139a-fresh-read-only-reviewers-with-worker-owned-edits.md) |
| [0159a](./0159a-three-slot-distinct-diagnosis-ledger.md) | amends | [0150a](./0150a-recovery-pool-segment-scoped-under-composition.md) |
| [0162b](./0162b-schema-report-templates-point-to-write-time-authority.md) | supersedes | [0106b](./0106b-keep-both-report-template-families-pinned-parity.md) |
| [0159c](./0159c-path-specific-next-step-after-manual-selector.md) | amends | [0158a](./0158a-single-shared-crystallization-turn-close.md) |
| [0166b](./0166b-per-cause-surface-dual-channel-exclusivity.md) | amends | [0165](./0165-dual-coordinator-inspection-channels.md) |
| [0167c](./0167c-explore-auto-cancellation-exception-in-bounded-recovery.md) | amends | [0158b](./0158b-shared-non-clean-closure-diagnosis-in-command-runner.md) |
| [0171a](./archive/0171a-item-10-diagnosis-entry-shared-non-clean-plus-cancelled.md) | amends | [0168b](./0168b-explore-item-10-diagnosis-review-engine-same-worker.md) |
| [0171c](./0171c-single-string-invocation-envelope.md) | supersedes | [0166](./archive/0166-envelope-only-change-name-resolution.md) |
| [0171c](./0171c-single-string-invocation-envelope.md) | reframes | [0159b](./0159b-marker-grammar-stays-on-two-string-envelope.md) |
| [0184](./0184-budget-explorer-resolver-lives-behind-canonical-skills.md) | amends | [0001](./0001-sai-separate-harness-files.md) |
| [0185](./0185-remove-hang-rationale-from-sibling-dispatch.md) | amends | [0172d](./0172d-sibling-worker-dispatch-for-the-fast-lane.md) |
| [0186](./0186-gate-order-without-per-step-human-gate.md) | supersedes | [0019](./0019-coordinator-gate-ordering-after-subagent-report.md) |
| [0187](./0187-composition-rules-live-in-their-own-orchestration-file.md) | supersedes | [0147a](./0147a-three-rule-composition-delta-in-command-runner.md) |
| [0189](./0189-first-step-pointer-travels-with-the-task.md) | amends | [0172c](./0172c-step-gated-instruction-delivery.md) |
| [0190](./0190-review-keeps-analysis-without-mutation-execution.md) | supersedes | [0012](./0012-mutation-analysis-as-dedicated-protocol-section.md) |
| [0190](./0190-review-keeps-analysis-without-mutation-execution.md) | amends | [0107b](./0107b-unified-audit-severity-vocabulary.md) |
| [0191](./0191-spec-restatements-need-a-record-or-an-observed-failure.md) | amends | [0172c](./0172c-step-gated-instruction-delivery.md) |
| [0192](./0192-apply-recovery-is-disclosed-on-failure-with-a-coverage-signature-invariant.md) | amends | [0161a](./0161a-bounded-plan-artifact-repair-coverage-signature.md) |
| [0193](./0193-apply-step-routing-mode-is-computed-by-the-tool.md) | amends | [0183](./0183-apply-self-gating-via-standalone-state-machine.md) |
| [0194](./0194-implement-new-runs-outside-the-shared-orchestration.md) | amends | [0188](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) |
| [0195](./0195-review-new-is-a-review-only-command-of-the-new-family.md) | amends | [0194](./0194-implement-new-runs-outside-the-shared-orchestration.md) |
| [0196](./0196-empty-implementation-details-needs-user-confirmation.md) | amends | [0137a](./0137a-stage-advancement-token-literal-next-step.md) |
| [0197](./0197-next-step-is-the-only-stage-advancement-keyword.md) | amends | [0137a](./0137a-stage-advancement-token-literal-next-step.md) |
| [0198](./0198-build-new-selects-and-fixes-findings-after-its-review.md) | amends | [0195](./0195-review-new-is-a-review-only-command-of-the-new-family.md) |
| [0199](./0199-spec-and-design-leave-the-shared-orchestration.md) | amends | [0194](./0194-implement-new-runs-outside-the-shared-orchestration.md) |
| [0200](./0200-audits-and-deep-review-leave-the-shared-orchestration.md) | supersedes | [0187](./0187-composition-rules-live-in-their-own-orchestration-file.md) |
| [0201](./0201-merge-leaves-the-shared-orchestration.md) | supersedes | [0175a](./0175a-merge-renders-through-a-coordinator-owned-presentation-seam.md) |
| [0202](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) | amends | [0188](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) |
| [0206](./0206-opencode-dispatches-subagents-in-the-background-through-the-v2-tool.md) | amends | [0185](./0185-remove-hang-rationale-from-sibling-dispatch.md) |
| [0210](./0210-workers-are-disposed-unconditionally-by-the-worker-lifecycle.md) | amends | [0202](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) |
| [0212](./0212-cache-warming-is-tool-owned-and-ends-only-on-dispose.md) | amends | [0202](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) |
| [0213](./0213-opencode-dispose-removes-the-workers-shells.md) | amends | [0210](./0210-workers-are-disposed-unconditionally-by-the-worker-lifecycle.md) |
| [0214](./0214-routed-workers-report-through-one-validated-file-transport.md) | amends | [0194](./0194-implement-new-runs-outside-the-shared-orchestration.md) |
| [0215](./0215-opencode-dispose-message-follows-a-warming-none-listing.md) | amends | [0213](./0213-opencode-dispose-removes-the-workers-shells.md) |
| [0216](./0216-main-session-warming-needs-a-session-id.md) | amends | [0212](./0212-cache-warming-is-tool-owned-and-ends-only-on-dispose.md) |
| [0218](./0218-cache-warming-reuses-the-live-wait-through-an-arm-check.md) | amends | [0212](./0212-cache-warming-is-tool-owned-and-ends-only-on-dispose.md) |
| [0166](./archive/0166-envelope-only-change-name-resolution.md) | supersedes | [0033](./archive/0033-echo-line-format-and-placement.md) |
| [0166](./archive/0166-envelope-only-change-name-resolution.md) | supersedes | [0034](./archive/0034-resolution-precedence-wrapper-echo-first.md) |
| [0166](./archive/0166-envelope-only-change-name-resolution.md) | supersedes | [0035](./archive/0035-harness-specific-adapter-carve-out.md) |
| [0166](./archive/0166-envelope-only-change-name-resolution.md) | supersedes | [0049](./archive/0049-fast-track-flag-strip-before-change-picker.md) |
| [0227b](./0227b-publication-consent-comes-from-either-settings-file.md) | supersedes | [0224](./archive/0224-publication-consent-comes-only-from-the-local-settings-file.md) |
| [0255](./0255-retire-the-native-task-panel.md) | supersedes | [0145](./archive/0145-routed-coordinators-receive-panel-tools-with-runtime-degradation.md) |
| [0255](./0255-retire-the-native-task-panel.md) | supersedes | [0137b](./archive/0137b-non-worker-idea-list-glue-at-harness-adapter-seam.md) |
| [0255](./0255-retire-the-native-task-panel.md) | supersedes | [0169b](./archive/0169b-idea-list-diagnosis-round-is-recovery-not-review.md) |
| [0255](./0255-retire-the-native-task-panel.md) | reverses | [0112](../ddr/0112-neutral-task-list-policy-single-source.md) |
| [0255](./0255-retire-the-native-task-panel.md) | reverses | [0113](../ddr/0113-todowrite-emission-coordinator-only.md) |
| [0256](./0256-budget-dispatch-policies-load-lazily-at-first-dispatch.md) | amends | [0131](./0131-canonicalize-opencode-budget-skill-behavior.md) |
| [0258](./0258-direct-build-commits-one-final-commit-after-squash.md) | supersedes (commit clauses) | [0251](./0251-review-the-direct-build-change-before-archive.md) |
| [0259](./0259-expert-owns-direct-build-review-with-bounded-feedback-rounds.md) | supersedes (review-ownership clauses) | [0251](./0251-review-the-direct-build-change-before-archive.md) |
| [0260](./0260-expert-marks-deep-review-findings.md) | scopes (ADR 0244 write set) | [0244](./0244-build-expert-reviewer-writes-production-files-only.md) |
| [0262](./0262-tests-do-not-pin-instruction-prose.md) | supersedes | [0149b](./0149b-structural-tests-co-land-with-instruction-sources.md) |
| [0268](./0268-explore-explorers-start-without-a-ready-handshake.md) | amends | [0188](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) |
| [0270](./0270-only-archive-and-backfill-accept-fast-track.md) | amends | [0199](./0199-spec-and-design-leave-the-shared-orchestration.md) |
| [0270](./0270-only-archive-and-backfill-accept-fast-track.md) | amends | [0201](./0201-merge-leaves-the-shared-orchestration.md) |
| [0289](./0289-invocation-parser-refuses-the-retired-block-flags.md) | amends | [0282](./0282-one-parser-for-plan-build-and-direct-build-arguments.md) |
| [0294](./0294-routed-workers-start-with-their-task.md) | amends | [0188](./0188-subagents-open-with-a-ready-handshake-and-live-per-role.md) |
| [0294](./0294-routed-workers-start-with-their-task.md) | amends | [0268](./0268-explore-explorers-start-without-a-ready-handshake.md) |
| [0295](./0295-workers-validate-their-report-at-save-time.md) | amends | [0214](./0214-routed-workers-report-through-one-validated-file-transport.md) |
| [0296](./archive/0296-one-report-watch-per-live-worker.md) | amends | [0219](./0219-coordinators-recover-undelivered-worker-reports-with-a-background-watch.md) |
| [0297](./0297-implement-resume-disposes-recorded-worker-handles.md) | amends | [0210](./0210-workers-are-disposed-unconditionally-by-the-worker-lifecycle.md) |
| [0298](./0298-subagent-reports-are-coordinator-named-files-with-no-loss-recovery.md) | supersedes | [0234](./0234-coordinators-receive-worker-reports-in-one-recording-call.md) |
| [0298](./0298-subagent-reports-are-coordinator-named-files-with-no-loss-recovery.md) | amends | [0214](./0214-routed-workers-report-through-one-validated-file-transport.md) |
| [0298](./0298-subagent-reports-are-coordinator-named-files-with-no-loss-recovery.md) | amends | [0231](./0231-budget-agents-deliver-results-as-saved-report-references.md) |
| [0298](./0298-subagent-reports-are-coordinator-named-files-with-no-loss-recovery.md) | amends | [0295](./0295-workers-validate-their-report-at-save-time.md) |
| [0299](./0299-hung-workers-are-detected-by-directory-activity.md) | supersedes | [0219](./0219-coordinators-recover-undelivered-worker-reports-with-a-background-watch.md) |
| [0299](./0299-hung-workers-are-detected-by-directory-activity.md) | supersedes | [0296](./archive/0296-one-report-watch-per-live-worker.md) |
| [0301](./0301-dispose-renames-the-worker-report-directory.md) | amends | [0297](./0297-implement-resume-disposes-recorded-worker-handles.md) |
| [0302](./0302-one-dispose-tool-per-dispose-point.md) | amends | [0210](./0210-workers-are-disposed-unconditionally-by-the-worker-lifecycle.md) |
| [0302](./0302-one-dispose-tool-per-dispose-point.md) | amends | [0213](./0213-opencode-dispose-removes-the-workers-shells.md) |
| [0302](./0302-one-dispose-tool-per-dispose-point.md) | amends | [0215](./0215-opencode-dispose-message-follows-a-warming-none-listing.md) |
| [0302](./0302-one-dispose-tool-per-dispose-point.md) | amends | [0220](./0220-opencode-dispose-closes-the-workers-cache-warm-chain.md) |
| [0303](./0303-subagent-warming-without-diagnostic-or-wake-repeat.md) | amends | [0202](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) |
| [0303](./0303-subagent-warming-without-diagnostic-or-wake-repeat.md) | amends | [0212](./0212-cache-warming-is-tool-owned-and-ends-only-on-dispose.md) |
| [0305](./0305-the-report-directory-call-answers-the-route.md) | amends | [0221](./0221-claude-code-dispatches-opencode-routed-agents-through-the-opencode-cli.md) |
| [0305](./0305-the-report-directory-call-answers-the-route.md) | amends | [0240](./0240-opencode-dispatches-claude-routed-workers-through-the-claude-code-cli.md) |
| [0305](./0305-the-report-directory-call-answers-the-route.md) | amends | [0304](./0304-the-protocol-is-two-policies.md) |
| [0306](./0306-cross-route-messages-live-in-the-worker-directory.md) | amends | [0294](./0294-routed-workers-start-with-their-task.md) |
| [0306](./0306-cross-route-messages-live-in-the-worker-directory.md) | amends | [0221](./0221-claude-code-dispatches-opencode-routed-agents-through-the-opencode-cli.md) |
| [0306](./0306-cross-route-messages-live-in-the-worker-directory.md) | amends | [0240](./0240-opencode-dispatches-claude-routed-workers-through-the-claude-code-cli.md) |
| [0307](./0307-dispose-ends-running-watches-through-the-rename.md) | amends | [0302](./0302-one-dispose-tool-per-dispose-point.md) |
| [0356](./0356-the-status-card-resolves-its-own-change-name.md) | supersedes | [0065](./archive/0065-fork-status-picker-from-change-picker.md) |
| [0361](./0361-plan-red-runs-after-design-lite-and-writes-tasks.md) | amends | [0199](./0199-spec-and-design-leave-the-shared-orchestration.md) |
| [0361](./0361-plan-red-runs-after-design-lite-and-writes-tasks.md) | amends | [0281](./0281-every-plan-invocation-runs-both-segments.md) |
| [0361](./0361-plan-red-runs-after-design-lite-and-writes-tasks.md) | amends | [0166a](./0166a-schema-design-tasks-interfaces-instructions-are-authority-pointers.md) |
| [0361](./0361-plan-red-runs-after-design-lite-and-writes-tasks.md) | amends | [0167a](./0167a-design-tasks-interfaces-templates-are-structural-skeletons.md) |
| [0375](./0375-plan-red-works-step-by-step-and-rotates-by-size.md) | amends | [0361](./0361-plan-red-runs-after-design-lite-and-writes-tasks.md) |
| [0376](./0376-unattended-direct-build-and-next-command-hints.md) | amends | [0266](./0266-explore-plan-handoff.md) |
| [0376](./0376-unattended-direct-build-and-next-command-hints.md) | amends | [0373](./0373-unattended-runs-publish-by-default.md) |
| [0377](./0377-bind-the-warm-chain-to-the-report-directory.md) | amends | [0302](./0302-one-dispose-tool-per-dispose-point.md) |
| [0378](./0378-external-prerequisites-travel-as-blocked-by.md) | refs | [0266](./0266-explore-plan-handoff.md) |
| [0379](./0379-each-next-step-command-is-printed-once-with-an-inert-marker.md) | amends | [0376](./0376-unattended-direct-build-and-next-command-hints.md) |
| [0380](./0380-published-relations-live-inside-the-change-section.md) | amends | [0378](./0378-external-prerequisites-travel-as-blocked-by.md) |
| [0381](./0381-copy-the-sandbox-kits-into-each-project.md) | refs | [0374](./0374-run-the-shared-ai-sandboxes-on-docker-sandboxes-sbx-instead-of-an-own-container.md) |
| [0382](./0382-the-build-archive-hint-omits-push-yes-after-a-confirmed-push.md) | amends | [0379](./0379-each-next-step-command-is-printed-once-with-an-inert-marker.md) |
| [0382](./0382-the-build-archive-hint-omits-push-yes-after-a-confirmed-push.md) | amends | [0235](./0235-optional-publication-flags-and-one-build-hint.md) |
| [0362](./0362-plan-red-owns-the-design-decisions.md) | refs | [0227a](./0227a-design-leaves-the-test-oracle-in-code.md) |
| [0363](./0363-design-worker-is-disposed-on-delivery.md) | amends | [0202](./0202-explorer-is-live-per-coordinator-and-agents-self-warm.md) |
| [0364](./0364-design-delivers-a-verified-test-command.md) | amends | [0070](./0070-test-command-carries-parameterised-scoping-idiom.md) |
| [0365](./0365-explore-hands-direct-build-off.md) | refs | [0226](./0226-direct-build-run-state-in-store-on-explore-route.md) |
| [0366](./0366-claude-coordinators-inherit-session-model.md) | amends | [0257](./0257-install-claude-code-commands-per-project.md) |
| [0368](./0368-the-watch-reports-a-saved-report-whose-handback-did-not-arrive.md) | amends | [0299](./0299-hung-workers-are-detected-by-directory-activity.md) |
| [0371](./0371a-the-build-review-covers-the-whole-build-from-its-base-commit.md) | supersedes (review-base clauses) | [0293](./0293-build-records-the-closed-expert-stage-and-its-review-base.md) |

## Superseded ADRs (historical)

- [0065 — Fork `status-picker.md` from `change-picker.md` rather than parameterize the shared picker](./archive/0065-fork-status-picker-from-change-picker.md) — *Superseded by [0356](./0356-the-status-card-resolves-its-own-change-name.md)*
- [0219 — Coordinators recover undelivered worker reports with a background watch](./0219-coordinators-recover-undelivered-worker-reports-with-a-background-watch.md) — *Superseded by [0299](./0299-hung-workers-are-detected-by-directory-activity.md)*
- [0234 — Coordinators receive worker reports in one recording call](./0234-coordinators-receive-worker-reports-in-one-recording-call.md) — *Superseded by [0298](./0298-subagent-reports-are-coordinator-named-files-with-no-loss-recovery.md)*
- [0296 — One report watch per live worker](./archive/0296-one-report-watch-per-live-worker.md) — *Superseded by [0299](./0299-hung-workers-are-detected-by-directory-activity.md)*
- [0038 — Shared unnumbered "Emission gate" subsection at the §4→§5 seam in `explore.md`](./0038-shared-unnumbered-emission-gate-subsection.md) — *Superseded by [0275](./0275-explore-readiness-lives-in-the-closure-rule.md)*
- [0153a — Overview dispatch names the budget-subagent binding per harness](./archive/0153a-overview-dispatch-names-the-budget-subagent-binding-per-harness.md) — *Premise retired: the change overview was removed by [0227a](./0227a-design-leaves-the-test-oracle-in-code.md)*
- [0170a — Unopted source edits may leave overview stale; never fake current](./archive/0170a-unopted-source-edits-may-leave-overview-stale.md) — *Premise retired: the change overview and `overview.state` were removed by [0227a](./0227a-design-leaves-the-test-oracle-in-code.md)*
- [0012 — Mutation Analysis (pass 11) as a dedicated protocol section in review.md](./0012-mutation-analysis-as-dedicated-protocol-section.md) — *Superseded by [0190](./0190-review-keeps-analysis-without-mutation-execution.md)*
- [0002 — Both harness resolver files live under ~/.claude/instructions/sai/](./0002-sai-harness-files-under-claude-instructions.md) — *Superseded by [0004](./0004-source-layout-and-install-path-restructure.md)*
- [0003 — Fetch Path Convention for Shared Command Bodies](./0003-fetch-path-convention-commands-sai.md) — *Superseded by [0004](./0004-source-layout-and-install-path-restructure.md), root-exception rule superseded by [0146b](./0146b-command-owned-files-live-in-their-consuming-command-directory.md)*
- [0013 — Dedicated mMUT-N finding namespace and Mutation Analysis output section](./0013-mmut-n-finding-namespace-for-mutation-analysis.md) — *Superseded by [0107b](./0107b-unified-audit-severity-vocabulary.md)*
- [0019 — Fixed gate ordering after a Step-execution subagent's report](./0019-coordinator-gate-ordering-after-subagent-report.md) — *Superseded by [0186](./0186-gate-order-without-per-step-human-gate.md)*
- [0024 — Split into two dispatches ONLY for testable Steps, keyed by the already-authored RED block](./0024-split-only-testable-steps.md) — *Superseded by [0071](./0071-two-part-dispatch-routing-condition.md)*
- [0029 — Surgical merge of the opencode `agent` block via jsonc-parser](./0029-jsonc-parser-surgical-merge-for-opencode-agent-block.md) — Refs 0031 — *Historical: the agent-block merge is retired*
- [0033 — Echo line format and placement](./archive/0033-echo-line-format-and-placement.md) — *ARCHIVED to ./archive/ — the labelled wrapper-echo transport it mandates no longer exists; superseded by [0166](./archive/0166-envelope-only-change-name-resolution.md), retired by [0171c](./0171c-single-string-invocation-envelope.md)*
- [0034 — Resolution precedence — wrapper-echo check runs first](./archive/0034-resolution-precedence-wrapper-echo-first.md) — Pair with 0033 — *ARCHIVED to ./archive/ — wrapper-echo resolution precedence no longer exists under the single-string envelope; superseded by [0166](./archive/0166-envelope-only-change-name-resolution.md), retired by [0171c](./0171c-single-string-invocation-envelope.md)*
- [0035 — Harness-specific adapter carve-out](./archive/0035-harness-specific-adapter-carve-out.md) — Pair with 0033 — *ARCHIVED to ./archive/ — carve-out existed solely for the retired echo-line asymmetry; superseded by [0166](./archive/0166-envelope-only-change-name-resolution.md)*
- [0049 — Fast-track flag-strip precedes change-picker; cleaned change-name is authoritative](./archive/0049-fast-track-flag-strip-before-change-picker.md) — *ARCHIVED to ./archive/ — built on wrapper-echo resolution, which no longer exists; superseded by [0166](./archive/0166-envelope-only-change-name-resolution.md), retired by [0171c](./0171c-single-string-invocation-envelope.md)*
- [0071 — Two-part dispatch-routing condition (RED block AND Step Contract)](./0071-two-part-dispatch-routing-condition.md) — Supersedes 0024, Refs 0064 — *Superseded by [0115](./0115-three-part-dispatch-routing-condition.md)*
- [0080 — Design-to-implementation lifecycle boundary](./archive/0080-design-to-implementation-lifecycle-boundary.md) — Refs 0075, Refs 0076 — *Superseded by simplify-routed-phase-coordination*
- [0089 — Share one routed SAI coordinator profile across planning phases](./archive/0089-shared-sai-coordinator-profile.md) — Refs 0083, Refs 0074, Refs 0078 — *Superseded by simplify-routed-phase-coordination*
- [0106b — Keep both report template families with pinned skeleton parity](./0106b-keep-both-report-template-families-pinned-parity.md) — *Superseded by [0162b](./0162b-schema-report-templates-point-to-write-time-authority.md)*
- [0117a — The three planning-phase coordinators receive the scoped `Bash(date:*)` entry as the sole allowed-tools exception](./0117a-planning-coordinators-scoped-shell-entry.md) — *Superseded by [0144](./0144-planning-coordinators-drop-the-scoped-date-shell-entry.md)*
- [0118a — Per-harness wall-clock commands live in the harness bindings, never in the neutral policy](./0118a-per-harness-wall-clock-commands-in-bindings.md) — Refs 0077 — *Superseded by [ddr:0141](../ddr/0141-milestone-stamp-is-closure-only-and-derived-from-emitted-on.md)*
- [0117b — Orca AppImage is extracted at build time (no FUSE)](./archive/0117b-orca-appimage-build-time-extraction.md) — *ARCHIVED to ./archive/ — the Orca container was retired by `retire-orca-container`*
- [0118b — Dedicated non-root service user with a validate-and-fail ownership contract](./archive/0118b-orca-environment-nonroot-service-user.md) — *ARCHIVED to ./archive/ — the Orca container was retired by `retire-orca-container`*
- [0119b — Independent named volumes per state boundary with a common Orca parent](./archive/0119b-orca-environment-independent-state-volumes.md) — *ARCHIVED to ./archive/ — the Orca container was retired by `retire-orca-container`*
- [0120 — Concurrent three-child FIFO supervision for the headless Orca runtime](./archive/0120-orca-headless-runtime-supervision.md) — *ARCHIVED to ./archive/ — the Orca container was retired by `retire-orca-container`*
- [0121 — Per-CLI launchers with a strict allowlist credential parser](./archive/0121-orca-launcher-credential-boundary.md) — *ARCHIVED to ./archive/ — the Orca container was retired by `retire-orca-container`*
- [0147a — Three-rule composition delta lives only in command-runner.md Result Loop](./0147a-three-rule-composition-delta-in-command-runner.md) — Refs 0083, Refs 0081 — *Superseded by [0187](./0187-composition-rules-live-in-their-own-orchestration-file.md)*
- [0187 — Composition rules live in their own orchestration file](./0187-composition-rules-live-in-their-own-orchestration-file.md) — Supersedes 0147a, Refs 0083, Refs 0152b — *Superseded by [0200](./0200-audits-and-deep-review-leave-the-shared-orchestration.md)*
- [0175a — Merge renders user-facing output through a coordinator-owned presentation seam](./0175a-merge-renders-through-a-coordinator-owned-presentation-seam.md) — Refs 0075, Refs 0083, Refs 0086 — *Superseded by [0201](./0201-merge-leaves-the-shared-orchestration.md)*
- [0139a — Use fresh read-only reviewers with worker-owned artifact edits](./0139a-fresh-read-only-reviewers-with-worker-owned-edits.md) — Refs ddr:0105 — *Superseded by [0158c](./0158c-delete-worker-owned-planning-artifact-review-loop.md)*
- [0166 — Envelope-only change-name resolution for shared pickers and four cards](./archive/0166-envelope-only-change-name-resolution.md) — Supersedes 0033, Supersedes 0034, Supersedes 0035, Supersedes 0049, Refs 0075, Refs 0136 — *ARCHIVED to ./archive/ — retains and forwards `wrapper_echo_value`, which the single-string envelope removed; superseded by [0171c](./0171c-single-string-invocation-envelope.md)*
- [0090 — Centralize Copilot inline planning lifecycle in one adapter](./archive/0090-centralize-copilot-inline-planning-lifecycle.md) — *Superseded by the retire-inline-harness-model change, which removed the Copilot inline adapter*
- [0093 — Route spec through workers while Copilot remains inline](./archive/0093-route-spec-through-workers-while-copilot-remains-inline.md) — *Superseded by the retire-inline-harness-model change, which retired the Copilot inline harness*
- [0173a — Dual-canonical instruction sources with no synchronization mechanism](./0173a-dual-canonical-instruction-sources-no-sync.md) — Refs 0172c — *Superseded by the retirement of `sai/commands/implement/instructions.md`*
- [0224 — Publication consent comes only from the local settings file](./archive/0224-publication-consent-comes-only-from-the-local-settings-file.md) — *ARCHIVED to ./archive/ — superseded by [0227b](./0227b-publication-consent-comes-from-either-settings-file.md)*
- [0246 — Direct Build runs the expert review at step-2c](./archive/0246-direct-build-runs-the-expert-review-at-step-2c.md) — *ARCHIVED to ./archive/ — superseded by [0251](./0251-review-the-direct-build-change-before-archive.md)*
- [0135 — One harness boot seam per supported harness](./archive/0135-one-harness-boot-seam-per-supported-harness.md) — *ARCHIVED to ./archive/ — premise missing: the adapter boot files were deleted by the legacy orchestration retirement, and no adapter boot file may exist*
- [0171a — Item-10 diagnosis entry is shared non-clean set plus Explore cancellation exception](./archive/0171a-item-10-diagnosis-entry-shared-non-clean-plus-cancelled.md) — *ARCHIVED to ./archive/ — premise missing: the shared Bounded Recovery in `command-runner.md` it builds on was deleted by the legacy orchestration retirement*
- [0174 — Relax the artifact-content-inference prohibition in chained composition successor activation](./archive/0174-relax-composition-successor-inference-prohibition.md) — *ARCHIVED to ./archive/ — premise missing: the chained composition rules it relaxes no longer exist ([0200](./0200-audits-and-deep-review-leave-the-shared-orchestration.md)); `command-runner.md` was deleted*
- [0176 — Per-session sidecar ownership with single writer](./archive/0176-per-session-sidecar-ownership-single-writer.md) — *ARCHIVED to ./archive/ — superseded by [0182](./0182-cli-state-machine-single-writer-invariant.md), which replaces its mechanism and keeps its single-writer invariant*
- [0177 — Loopback ephemeral token file, no TLS](./archive/0177-loopback-ephemeral-token-file-no-tls.md) — *ARCHIVED to ./archive/ — superseded by [0182](./0182-cli-state-machine-single-writer-invariant.md)*
- [0180 — Liveness, pipe EOF, parent poll, tombstone, no TTL](./archive/0180-liveness-pipe-eof-parent-poll-tombstone-no-ttl.md) — *ARCHIVED to ./archive/ — superseded by [0182](./0182-cli-state-machine-single-writer-invariant.md)*
- [0145 — Routed coordinators receive panel tools with non-blocking runtime degradation](./archive/0145-routed-coordinators-receive-panel-tools-with-runtime-degradation.md) — *Superseded by [0255](./0255-retire-the-native-task-panel.md)*
- [0137b — Put non-worker idea-list glue at the harness adapter seam](./archive/0137b-non-worker-idea-list-glue-at-harness-adapter-seam.md) — *Superseded by [0255](./0255-retire-the-native-task-panel.md)*
- [0169b — Idea-list treats Diagnosis Round as recovery, not review](./archive/0169b-idea-list-diagnosis-round-is-recovery-not-review.md) — *Superseded by [0255](./0255-retire-the-native-task-panel.md)*
- [0149b — Structural tests co-land with the instruction sources they pin](./0149b-structural-tests-co-land-with-instruction-sources.md) — *Superseded by [0262](./0262-tests-do-not-pin-instruction-prose.md)*
