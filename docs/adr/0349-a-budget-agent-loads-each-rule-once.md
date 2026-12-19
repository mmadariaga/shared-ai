# ADR 0349: A budget agent loads each rule once

<!-- adr-index: refs 0231, refs 0256 -->

## Status

Accepted. Refs ADR 0231, which makes budget agents deliver their results as saved report references, and ADR 0256, which loads the budget dispatch policies lazily.

## Context

Each budget agent loads, at creation, its agent file, the `fetch` skill, its contract policy (`executor-agent.md`, `explore-agent.md`, or `budget-agent.md`), and `subagent-worker.md`, under its capability profile (`executor`, `research`, or `task`). The contract policies restated the worker policy's save and closing-line rules ("follow it for every task", "The report is saved as the file the task names", the explorer's § Saved report), and restated what the profiles enforce: the one write in the SAI temp root, and, in `subagent-worker.md` § Budget agents, "It dispatches no helper of its own". `explore-agent.md` loaded `tool-results.md` on demand, although its shell allowlist runs none of the tools that file describes, and its § Shell restriction copied the fetch skill's run form. `budget-subagent.md` named `subagent-worker.md` beside `budget-agent.md`, which names it again. `budget-agent.md` stated its call cap twice.

## Decision

A budget agent's contract policy keeps only its role rules: command choice, duration, failure, and report entries for the executor; the output contract with its two always-present fields, the ladder, the shell allowlist and its form rules, the decision-record rules, the filesystem scope, the per-segment ceiling, and the drift check for the explorer; the result shape and stops, with the cap of about 30 tool calls in the completion criterion, for the subagent. `subagent-worker.md` owns the envelope, the save, and the closing line; the `fetch` skill owns the fetch tool's run form; the capability profile owns the write surface and the absence of helper dispatch. Each policy names `subagent-worker.md` with a bare `Fetch`, and each agent file holds the fetch-skill bootstrap plus its one contract-policy directive. The explorer loads no `tool-results.md`.

## Alternatives Considered

- Keep the restatements: each agent pays for them at every creation, and two sources of one rule drift.
- Drop the executor's duration bullets for `subagent-worker.md` § Long commands: the foreground/background split at the shell timeout and the "cannot be brought to completion" outcome have no other source (BA.1 C).
- Drop the explorer's § Shell restriction for the `research` profile: the profile cannot refuse a pipe on every harness, and the one-command, no-pipe rule is required (BA.4 C).

## Consequences

On Claude Code, creation loads drop from 18.5k to 18.1k (executor), 23.4k to 22.6k (explorer, with the 3.0k on-demand `tool-results.md` gone), and 17.2k to 16.8k (subagent). Reports, envelopes, save calls, closing lines, tool calls, and model turns are unchanged for every dispatcher; the profiles keep enforcing the write surface and the absence of helper dispatch on both harnesses.

## Provenance

Change `budget-agents-prompt-standard`, decisions "BA.1 — `executor-agent.md`: one statement each of "report once" and "save and close"", "BA.3 — `explore-agent.md` drops its `Fetch? tool-results.md` route", "BA.4 — Explorer § Shell restriction points to the fetch skill and to `cache-warming.md` instead of restating them", "BA.5 — Explorer § Saved report folds into § Output contract; the write parenthetical goes", "BA.7 — `budget-subagent` agent files load `subagent-worker.md` once, through `budget-agent.md`", "BA.8 — `budget-agent.md`: the call cap and the save rule each have one statement", and "BA.10 — `subagent-worker.md` § Budget agents drops "It dispatches no helper of its own."".
