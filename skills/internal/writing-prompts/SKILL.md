---
name: writing-prompts
description: Write and revise shared-ai prompts to this repository's single prompt-writing standard.
---

# Prompt writing

## Prerequisite

Load the `writing-for-agents` skill with the skill tool before you draft or change a prompt; this page adds only what is specific to this repository. When the skill is unavailable, install it with the command from `docs/skills.md`:

```bash
npx skills@latest add mattpocock/skills --skill writing-for-agents
```

When installation is not possible, continue with this page alone after one notice.

Load the `budget` skill with the skill tool as well, before the first lookup: a migration reads many cards, policies, and tests, and the budget agents do that reading and the verbose test runs so your own session keeps only the conclusions.

## Objective and completion criterion

A prompt states one objective: the behavior it must produce, and why. Every card and every step opens with its objective, its reason, and a completion criterion a reader can check, and it closes with its output contract, where the model gives the most attention.

An objective names the outcome, not the activity. A completion criterion names a command, an exit status, or an observable state; a tool verdict is the strongest form:

> Done when `node sai/tools/validate-backfill-drafts.js validate --input-file <draft-set.json>` exits successfully and its JSON contains `"ok": true`. The input file is the draft-set input described by the tool's help.

Write numbered steps only when their order matters or every one of them must run; elsewhere the objective and the completion criterion carry the work.

## Coverage

This standard governs the prompts of this repository: a wrapper under `commands/`, a card or step under `sai/commands/`, a policy under `sai/policies/`, an agent file under `agents/`, and a skill under `skills/`. It does not govern `AGENTS.md`, `docs/`, OpenSpec specifications, or ADR and DDR records. This file is repository-only: `sai/install-manifest.json` does not name it, and no install copies it.

Apply this standard when authoring a new prompt or migrating an existing one, whether you are the author or the session applying `AGENTS.md`. A worker that only follows a card does not load this page. Existing prompts migrate in later changes; a migration change that proves a rule unworkable corrects this page in the same change.

## Closed formats

A format a prompt defines is closed: exact headings, exact field names, exact order, and a closed value set. No reader guesses an accepted value.

Each statement appears once. Point to the single source rather than copying it: a skill with the skill tool, a policy or step with `Fetch @`, a tool by its path.

A format owned by a tool lives in the tool, and its validator is the single source of truth. When you introduce or change one, update the example in the tool's `--help`, with placeholders where real values would go, and add a test that passes that example through the validator so it cannot drift. A prompt names the tool and its `--help` and does not copy the example.

Whoever writes an input that a tool validates runs that validator on it before handing it on.

## Minimal instructions

Keep an instruction only when it changes the model's default behavior; delete an instruction that restates the default. Keep a guardrail even when it looks obvious, because it blocks a known failure. Every kept rule carries its reason and its applicability condition, so a later reader can tell when it applies.

Prefer a criterion the agent can apply over a fixed prohibition: "match the comment density of the surrounding code" rather than "write no comments".

Write short, direct sentences in a plain tone, and use typography for emphasis, never uppercase words.

## Inline, deferred, or subagent

Place inline what every branch needs. Place what only some branches need behind a `Fetch?` pointer that names the target and the conditions for loading it.

Run a stateful sequence through the Stage Machine (`sai-state`) so prose does not track transitions: the agent sees only the current step, reached through the Next Pointer in `next.follow`.

Delegate to a subagent when only the result matters, the task is understandable without further context, and the report can return as a file reference.

For a subagent handoff, the prompt names the applicable artifact validator and the existing report field that permits its command and result. The subagent runs the validator before delivery and records that evidence in the named field. If a validator applies but no field permits its evidence, flag the gap when drafting the handoff and leave the report schema and final message unchanged.

The subagent saves its answer into the file its coordinator names and ends its turn with a closing line; the coordinator receives that file with `sai/tools/subagent-reports.js receive` before it reads any field (`sai/policies/subagent-coordinator.md`, `sai/policies/subagent-worker.md`). The producer runs the applicable validations. A caller with an explicit execution-proof contract verifies the command, outcome, evidence, and current input binding, and independently runs the checks whose execution or result that proof cannot establish. A caller without that contract keeps the coordinator's domain-validator rerun, or relies on the validation of `receive` alone when no domain validator applies. Turn new mechanical checks into validators.

Batch deterministic work into a single tool call: fewer calls beat more prose. Create a narrow tool when it enforces a limit (it validates, signs, or refuses to proceed) or when evidence shows it helps; a general command covers the rest.

## Diagram or prose

The shape of the content decides, not its complexity:

| Content | Format |
|---|---|
| Tree: one root, no cycles, no conditions on its edges | ASCII indentation |
| Graph with a decision, a conditional edge, a loop back, or several actors | Mermaid |
| Rules, exceptions, ambiguous order | Prose |

Draw arrows only in Mermaid; ASCII carries indentation alone. Inside a card, a stateful flow is a Stage Machine, not a diagram.

Under a diagram, add one why-bullet per decision it justifies, naming the node or edge, only when the reason is not visible in the drawing.

```
skills/
  universal/
  internal/
```

```mermaid
flowchart TD
    A[Does every branch need it?] -->|yes| B[place it inline]
    A -->|no| C[place it behind a Fetch? pointer]
```

- Why Mermaid here: the edge labels show the condition and destination together on each branch.

## Vocabulary

When a prompt names a concept defined in the glossary (`docs/glossary/0000-INDEX.md`, or the old root `GLOSSARY.md`), use the glossary's exact term. Use one term per concept.

## Output contract

Deliver the prompt once it satisfies every applicable rule above and `npm test` passes in full.
