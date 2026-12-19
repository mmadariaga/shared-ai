# ADR 0353: `fetch.js --help` owns its output contract

<!-- adr-index: refs 0273, refs 0288 -->

## Status

Accepted. Refs ADR 0273, which puts a machine's contract in the tool's help, and ADR 0288, which makes declared notes part of every tool help.

## Context

`skills/universal/fetch/fetch.js` answered `--help` with "Unknown option" and exit 2. Its output contract lived only in the `fetch` skill, which every SAI wrapper and agent file of both harnesses loads: the skill also carried the exit codes, the conditional-count property of the tree, and a restatement of the content shape, which the agent never acts on (it acts on the `!` lines and the stderr message). A rejected subpath also wrote its message to stderr twice.

## Decision

`fetch.js --help` (and `-h`) prints one JSON object and exits 0: the usage, the content and tree shapes, the `too-large` line, every line form of the tree (summary, legend, node, `(project)`, `?`, `[skill]`, alias, both unresolved forms), the scope rule, and the exit codes 0, 1, and 2. The skill keeps the shapes the agent acts on and gains no pointer to the help: a normal load never needs it. A rejected subpath's message is written to stderr once. Stdout, the exit codes, and the module API used by `bin/doctor.js`, `bin/install-flow.js`, and `test/helpers/flow-diagrams.js` are unchanged (the module also exports `HELP`). A test renders a fixture tree, classifies each printed line, and asserts the help names every form; another asserts the single stderr line.

## Alternatives Considered

- Keep the prose as the only contract: the exit codes and line forms would stay in a skill loaded by every caller, for no caller action, with no test against drift.
- Point the skill at `--help`: every load would pay the pointer and some agents would run the help for nothing.

## Consequences

The `fetch` skill drops from 11.7k to 10.4k characters on Claude Code and from 11.8k to 10.4k on opencode on every wrapper and agent-file load. Maintainers and the flow-diagram readers find the exit codes in the tool's help.

## Provenance

Change `skills-prompt-standard`, decisions "FE.1 — Tree shape: drop what the output or Batching already says", "FE.5 — `fetch.js --help` owns the output contract", and "FE.6 — `fetch.js` prints a rejected subpath's message once".
