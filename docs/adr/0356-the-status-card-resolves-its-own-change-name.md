# ADR 0356: The status card resolves its own change name; `status-picker.md` retires

<!-- adr-index: supersedes 0065 -->

## Status

Accepted. Supersedes ADR 0065, which forked `status-picker.md` from `change-picker.md`. Its reason, keeping the `See all` option out of the shared `change-picker.md`, still holds and is kept; only its vehicle, a second policy file, goes.

## Context

ADR 0065 put the `/sai-status` change-name resolution in its own policy file so the `See all` bulk option stayed off the hot path of the commands that shared `change-picker.md`. Since then the resolution moved into `sai/tools/change-picker.js`, the `See all` difference became the tool flag `--bulk-option`, and `change-picker.md` has a single loader (`/sai-archive`). `status-picker.md` had one loader too: the status card, which fetched it on every run. The file restated what the tool help, `tool-resolution.md`, and `remember.md` § Closed-choice prompts already carry, about 4.4k loaded on every run, and its closed-choice wording contradicted `remember.md` (it sent every `select` to the native picker, which caps at four options on Claude Code).

## Decision

- `sai/commands/status/body.md` resolves the change name in its own `## Step 1 — Resolve the change`: the envelope-only name source, the `change-picker.js resolve "<arguments_value>" --bulk-option --json --cwd <project-root>` literal, the five outcomes with every user literal (stop text, both questions, both plain-text fallbacks, `> BULK-MODE ACTIVE`), the decline and re-prompt rules, and a pointer to `remember.md` § Closed-choice prompts. It fetches `sai/policies/tool-resolution.md` itself.
- `sai/policies/status-picker.md` is deleted. The manifest retirement `retired-status-picker-policy` removes installed copies on both harnesses, recognized by the hash of every committed version.
- `sai/policies/change-picker.md` changes only its pointer clause: "`sai-status` resolves its change in its own card." `/sai-archive` loads, asks, and resolves as before.
- The card drops the restatements the loaded sources own, and the dead `status.js` exit-1 route (ADR 0357).

## Alternatives Considered

- Keep the satellite and trim it in place: keeps an indirection, the `BULK-MODE` hand-over between two files, and a policy whose only reader is one card.
- Keep as is: about 4.4k of restatement on every run, and a closed-choice rule that contradicts the harness.
- Put `See all` into `change-picker.md`: reopens what ADR 0065 protected; `--bulk-option` already isolates it in the tool.

## Consequences

A `/sai-status` start loads 4,385 characters less (40.1k → 35.7k on Claude Code with the `fetch` skill; Load tree 28.8k / 37.0k → 24.5k / 32.7k), with the same tool calls and turns. The user sees the same questions, options, order, fallbacks, stop text, and panel or table. The status card is the only owner of its picker literals; `test/change-picker-tool.test.js` pins them there.

## Provenance

Change `sai-status-prompt-standard`, decisions "ST.1 — The card owns the change-name resolution; `status-picker.md` retires" and "ST.2 — Step 1 keeps only what the tool help and `remember.md` do not carry".
