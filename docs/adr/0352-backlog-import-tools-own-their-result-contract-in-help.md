# ADR 0352: Backlog import tools own their result contract in `--help`; the import runs one `read` call

<!-- adr-index: refs 0273, refs 0288, refs 0332 -->

## Status

Accepted. Refs ADR 0273, which puts a machine's contract in the tool's help, ADR 0288, which makes declared notes part of every tool help, and ADR 0332, which keeps only what the model acts on in the `/to-backlog` provider files.

## Context

The `from-backlog` skill ran two tool calls per import: `resolve`, only to learn which provider file to read, then `read`, which resolves the reference again before reading it. It also read `providers/registry.json`, which only the tool uses, and restated how the tool picks a provider for a bare `N`, a fallback URL, or an Azure DevOps reference. Its provider files repeated the `read` invocation, the accepted reference forms, and the adapters' internals (GraphQL queries, cursors, `az` calls, hierarchy reconciliation). The `from-next-backlog-item` skill read one of three provider files that restated the tool's accepted fields and the adapters' ordering and pending rules. Neither tool's help named a status, a field, or an exit code, so the prose copies were the only contract.

## Decision

`from-backlog.js` declares each verb's contract in its help notes: `resolve` (`resolved`, `needs_input`), `read` (`complete`, `incomplete`, a provider `error`, `needs_input`), the exit-2 `error` of a rejected reference, the `warnings` and `notices` arrays, the accepted references per provider, the role of `backlog.provider`, and the `detect` verdict. The CLI `read` result carries `provider` and `instructions` once the reference resolves; `readReference` adds them only for that call, so `issue-import.js` sees an unchanged result. The skill runs `read` once, passes the registry by path without reading it, and reads the returned provider file before presenting the item. Each provider file keeps the access requirements, what to show, and the delivery rules the model applies.

`from-next-backlog-item.js select --help` declares the accepted fields per provider with one `content` example each, the pending piles, every status with its exit code, and every `pending` reason. The selector projects no provider files; the three installed copies are retired through `managedHashes`. Tests assert that every status the fixtures produce appears in the help of its verb, that every status and `pending` reason of the selector and its adapters appears in `select --help`, and that each `content` example passes `parseRequest` and its real invocation.

## Alternatives Considered

- Keep two calls (`resolve`, then `read`): one more input file, one more call, and one more model turn per import, for a provider name `read` can return itself.
- Keep the selector's provider files holding only the JSON shapes: a file read on every run for fields the tool's help can carry and test.
- Leave the contract in prose: always loaded, read on no branch, and free to drift from the tool.

## Consequences

A GitHub import drops from about 8.2k characters and eight calls to 5.2k and five calls; the selector hand-over drops from about 14.3k to 10.1k. The help grows (`read --help` 0.6k to 2.4k, `select --help` 0.6k to 3.4k), read only when the agent needs a field. The user sees the same questions, stops, and report.

## Provenance

Change `skills-prompt-standard`, decisions "FB.1 — Pass `providers/registry.json` by path; never read it", "FB.4 — `from-backlog.js --help` owns statuses, fields, exit codes, and accepted references", "FB.5 — Provider files keep only what the model acts on", "FB.6 — One `read` call resolves and reads", "FN.1 — Selection fields live in `select --help`; the three provider files retire", and "FN.2 — `select --help` owns statuses and exit codes; the skill keeps the decisions".
