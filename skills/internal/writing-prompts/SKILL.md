---
name: writing-prompts
description: Write and revise shared-ai prompts to this repository's single prompt-writing standard.
---

# Prompt writing

## Prerequisite

Load the `writing-for-agents` skill with the skill tool before you draft or change a prompt. When the skill is unavailable, install it with the command from `docs/skills.md`:

```bash
npx skills@latest add mattpocock/skills --skill writing-for-agents
```

When installation is not possible, continue with this page alone after one notice.

## Objective and completion criterion

A prompt states one objective: the behavior it must produce. It opens with that objective and a completion criterion a reader can check, and it closes with its output contract.

An objective names the outcome, not the activity. A completion criterion names a command, an exit status, or an observable state:

> Done when `node sai/tools/validate-backfill-drafts.js validate --input-file <draft-set.json>` exits successfully and its JSON contains `"ok": true`. The input file is the draft-set input described by the tool's help.

## Coverage

This standard governs the prompts of this repository: a wrapper under `commands/`, a card or step under `sai/commands/`, a policy under `sai/policies/`, an agent file under `agents/`, and a skill under `skills/`. It does not govern `AGENTS.md`, `docs/`, OpenSpec specifications, or ADR and DDR records. This file is repository-only: `sai/install-manifest.json` does not name it, and no install copies it.

Apply this standard when authoring a new prompt or migrating an existing one, whether you are the author or the session applying `AGENTS.md`. A worker that only follows a card does not load this page. Existing prompts migrate in later changes; a migration change that proves a rule unworkable corrects this page in the same change.

## Closed formats

A format a prompt defines is closed: exact headings, exact field names, exact order, and a closed value set. No reader guesses an accepted value.

Each statement appears once. Point to the single source rather than copying it: a skill with the skill tool, a policy or step with `Fetch @`, a tool by its path.

A format owned by a tool lives in the tool. When you introduce or change one, update the example in the tool's `--help` and test that example with the validator. A prompt names the tool and does not copy the example.

## Minimal instructions

Keep an instruction only when it changes the model's default behavior or blocks a known failure; delete an instruction that restates the default. Every kept rule carries its reason and its applicability condition, so a later reader can tell when it applies.

Write short, direct sentences and use typography for emphasis, never uppercase words.

## Inline, deferred, or subagent

Place inline what every branch needs. Place what only some branches need behind a `Fetch?` pointer that names the target and the conditions for loading it.

Run a stateful sequence through the Stage Machine (`sai-state`) so prose does not track transitions.

For a subagent handoff, the prompt names the applicable artifact validator and the existing report field that permits its command and result. The subagent runs the validator before delivery and records that evidence in the named field. If a validator applies but no field permits its evidence, flag the gap when drafting the handoff and leave the report schema and final message unchanged.

The subagent's final message is the report reference `{path, sha256}`, plus a `warming:` line only when the transport contract calls for it. The coordinator checks the receipt with `sai/tools/transfer.js accept` or `sai/tools/transfer.js receive`. If a domain validator applies, the coordinator re-runs the named validator without rereading the work; otherwise the receipt check suffices.

## Diagram or prose

- Use ASCII indentation for trees.
- Use Mermaid for a graph with a decision or several actors.
- Use prose for rules.

Add one why-bullet to each non-obvious diagram decision.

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

When a prompt names a concept defined in `GLOSSARY.md`, use the glossary's exact term. Use one term per concept.

## Output contract

Deliver the prompt once it satisfies every applicable rule above.
