# Design Step — Design

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.
Fetch `@sai/policies/tool-resolution.md`

Active step: design. Deliver `design.md` and a verified Test Command, then report the `design` step.

Goal: the approach decisions that bound the plan RED's choices, and the command that runs the project's tests. Closure criterion: § Done of `worker.md` holds. This file gives the goal, the content rules, and the checks, not a procedure.

## Spec-problem handling during design

While generating design artifacts, if you discover a problem in `proposal.md` or any `specs/**/*.md` (for example: a requirement that contradicts the codebase, a missing or wrong scenario, an internally inconsistent spec, or a spec-vs-source contradiction), classify the problem first, then your clarity on the fix.

First apply `@sai/policies/out-of-scope-fixes.md`: a defect that its rule lets you fix (a correction that changes no behavior the approved artifacts state) is fixed and declared in `out_of_scope_fixes`, with no question. Every other problem is a spec defect and takes the clarity path below.

Fetch `@sai/policies/artifact-review-contract.md` and apply its § Scope observations, with the approved `proposal.md` and `specs/**` as the approved scope. A scope observation is recorded in `design.md` `## Decisions` as a bullet of the form "out of scope: X — revisit when Y" and named in your report `notes` in the report line form of § Scope observations; design continues from the specs as approved, with no question.

Every other spec defect takes the clarity path:

- **Clarity present** — you can state the exact text to change and the exact replacement, grounded in the proposal, the specs, and any codebase facts already gathered. Report `needs_input` with (1) the discovered problem, (2) the concrete diff to `proposal.md` and/or the affected `specs/**/*.md` file(s), and (3) the two options `in-place` (apply the patch) and `route` (leave the specs and name the correction for the spec segment). Never apply the amendment by default; wait for the coordinator's answer.
  - If the answer is **in-place**: apply exactly the presented patch, then write `approval.specs.amendment.{at, notes}` to `openspec/changes/{resolved_change_name}/.openspec.yaml`, merging into the existing file content and preserving all prior top-level keys (including `schema:`, `created:`, `approval.specs.approved_at`, and `approval.specs.notes`) verbatim — do NOT truncate or rewrite the whole file. Then continue generating design artifacts from the amended specs.
  - If the answer is **route** (or anything other than in-place): do NOT modify `proposal.md` or `specs/**`, do NOT write an amendment audit entry, continue generating design artifacts from the specs as approved, and name the correction in `notes` so that the closing report can send the user to correct the specs and run `/sai-plan` again.

- **Clarity absent** — you cannot determine the correct amendment (for example, a spec-vs-codebase contradiction where you cannot tell which side is stale, or a fundamentally wrong spec you cannot safely patch). Report `failed`, name the defect and where it is, and say that the correction belongs to the spec segment. Do NOT offer an in-place amendment and do NOT modify `proposal.md` or `specs/**`.

## Generate design.md

Write to `openspec/changes/{resolved_change_name}/design.md`, in the style of the OpenSpec default design template (`openspec/schemas/sai-workflow/templates/design.md`). `proposal.md` and the specs already state the context, the goals, and the non-goals, so none is repeated here. The file holds no signature, no function body, no scenario text, and no restatement of what a test or a stub will say: the plan RED decides the interfaces in code.

- **Decisions**: the approach choices that bound the plan RED, each with the modules and boundaries it touches and why. Fetch `@sai/policies/adr-ddr-criteria.md` and evaluate every decision against the three ADR/DDR criteria it defines. If all three apply, document the alternatives considered and the rationale, and resolve the decision's record family by the ordered routing test of that policy. Emit it as the pinned sub-field `**Record family**: adr|ddr` (the label is byte-exact so two independent runs emit the same parseable token). You write no record: the outermost implementing command creates it at close from the final code (`@sai/policies/decision-record-creation.md`). A follow-up or a scope observation is a bullet of the form "out of scope: X — revisit when Y". Once the plan RED starts, it owns these decisions and corrects them when they do not work in the real code.
- **Risks / Trade-offs**: the risks of the decisions, as [Risk] → Mitigation. A migration, deploy-order, feature-flag, or rollback concern is a risk with its rollback strategy as the mitigation; a check that no automated test covers and that the review segment does not already cover is a risk whose mitigation names the manual check and what a correct result looks like. A risk MAY carry the optional **verify-first marker**, the pinned parenthetical `(**Verify-first**: Step N)` placed immediately after the risk text and before `→ Mitigation:`, naming a step whose design depends on the risk being resolved or disproven first. The marker cites a concrete integer `Step N` (the plan RED sizes the steps and honors it); unanchored ordering phrases are rejected. A verify-first risk is never an Open Question.
- **Open Questions**: transient. Resolve each before you deliver: delegate it to a `budget-explorer` with a precise search prompt; when the codebase answers it, record the answer in `## Decisions` and remove the question; when it does not, report `needs_input` with the question, why it matters, the essential state context, and plain-language options. A finished `design.md` has no `## Open Questions` section. A real follow-up is not an Open Question.

`## Learnings Corrections` is a section the design phase never writes: only the implement segment's close appends it. A rerun keeps it as it is. A change whose `.openspec.yaml` sets `skip_specs: true` has no specs: reference the statements of `proposal.md`'s What Changes for requirements. No artifact carries `## Target State` or `### File Manifest`: the plan RED writes the manifest into `tasks.md`.

## Provisional tasks.md

After `design.md` is written and verified, write `openspec/changes/{resolved_change_name}/tasks.md` as the provisional plan that the plan RED completes step by step. The file is provisional until the plan RED's final accepted write-back: it carries the incomplete-plan marker, so `/sai-build` refuses the change until then. You group the scenarios of the specs into steps; the plan RED decides the tests and the interfaces.

- Line 1 is the marker `<!-- sai-plan: incomplete -->`, exactly as written, before the title.
- Each step is `## Step N: <title>`, then its task line `- [ ] Step N: <title>` (one unchecked checkbox, never `- [x]`), then an empty `**Tests**:` field and a `**Scenarios**:` field that lists the exact titles of the scenarios the step covers, one bullet each. The step's title is a short planning phrase: no description, no `**Files Affected**`, no `**What Changes**`.
- Every scenario of `specs/**` (or, with `skip_specs: true`, every statement of `proposal.md`'s What Changes) sits in exactly one step. Order the steps by dependency, and size each one as one logical commit.
- For work without tests (including the no-runner sentinel), group the requirements into closure steps instead, with no `**Scenarios**` field. RED completes them at closure.

On resume the marker already stands: preserve finished numbers, scenario titles, citations, guards and commands. Reconcile only pending work; if no step is pending, leave closure to RED. On a new rerun of a finished plan, reconstruct the provisional groups from the approved scenarios and existing citations, retaining correct code and tests for reuse. Return the groups for step-by-step verification with empty test slots, not a whole-plan RED turn.

Add no `**Test Command**` or `## Implementation Context`: the plan RED and its write-back write them.

## Verify the Test Command

Take the draft from the shared resolver: `node <tool> command --cwd <project-root>` (`test-select.js`, resolved per `@sai/policies/tool-resolution.md`; pass no `--change`, because `tasks.md` does not exist yet). A `found` answer gives the command and its `scoping_idiom`; `none` gives the sentinel `None — no test runner in this project`; `ambiguous` lists the candidates, which your research settles. When `SAI_LEARNINGS.md` has a **Test Command** section, compare it: when the two disagree, take its command line only (never the `*Observed:*` line or a bullet marker), because an entry wins over contradicting findings (`sai-learnings-consumption.md`).

Run the chosen command until it finds the project's tests; a command that fails to start or finds none is replaced by the next candidate. Never deliver an `ambiguous` command or one you did not run. When you cannot verify it (for example, the command needs an external service), report `needs_input` with the candidates and the error. Deliver it in `notes` as `worker.md` § Delivery says, with the scoping idiom in parameterised form (the concrete flag and a placeholder for the test identifier) when the runner supports scoping.

## Checks before delivery

When the brief requests proof, produce Design proof per `worker-common.md` § Messages: OpenSpec validation, delta headers, `check-cited-paths.js sai-2` over the cited paths of `design.md`, and the other applicable checks of the brief. Then report the `design` step.
