# ADR 0343: Workers read only their own report shapes, from `validate --help --command <name>`

<!-- adr-index: refs 0304, refs 0288 -->

## Status

Accepted. Refs ADR 0304, whose report schema lives in the validator's help, and ADR 0288, whose declared notes are part of every tool help.

## Context

Every worker prompt pointed to `node sai/tools/worker-report-validator.js validate --help` for its report shape. That help prints the schema head, the role row of all fourteen commands, and fifteen content examples, one per command plus a progress report (13.8k), while a worker reports under one command and needs about 0.6k of it. `--command` was accepted next to `--help` but ignored, and the `implement` example showed no `plan_tests`, the field the plan RED's report exists for.

## Decision

`worker-report-validator.js validate --help --command <name>` prints the usage, the schema head, only that command's role row, and only its content example; an unknown name with `--help` is a usage error (exit 2). The `implement` filtered example also carries a valid `plan_tests` and `modified_tests`. Without `--command` the help is byte-identical to before, and `validate` itself is unchanged. Each worker prompt points to its own command's help: `implement/worker-common.md` (`implement`), `plan/worker-common.md` (`spec`, or `design` for the design worker), `explore/direct-build-worker.md` (`direct-build`), `backfill/worker.md`, `archive/worker.md`, `review/worker.md`, and `audit/worker-common.md` (`<audit>`). `subagent-coordinator.md` keeps the unfiltered help for coordinators. A test passes every filtered example through the validator.

## Alternatives Considered

- Keep one help for everyone: each worker reads thirteen shapes it never writes.
- Add the plan RED fields to the unfiltered `implement` example: it changes the help every coordinator reads, for a field only one worker writes.

## Consequences

A worker that reads its report shape loads 1.7k to 2.4k instead of 13.8k. The validator stays the single source of every shape; a new command gets its filtered help without a prompt change.

## Provenance

Change `plan-red-worker-prompt-standard`, decision "RW.9 — `validate --help --command <name>` prints one command's shapes; every worker prompt points there".
