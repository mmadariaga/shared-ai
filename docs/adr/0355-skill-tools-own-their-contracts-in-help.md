# ADR 0355: The cache skills' tools own their contracts in `--help`; the benchmark reads the warming policy by section on demand

<!-- adr-index: refs 0273, refs 0288, refs 0353 -->

## Status

Accepted. Refs ADR 0273, which puts a machine's contract in the tool's help, ADR 0288, which makes declared notes part of every tool help, and ADR 0353, which gives a skill tool outside `sai/tools/` its own JSON help.

## Context

Three skill tools had no help. `wait.js --help` read stdin (exit 1, or a hang on a TTY), `cache_ttl.js --help` failed with "Unknown option" (exit 2), and `warming_override.js --help` printed its usage as an error (exit 1). Their contracts lived in prose: the input forms and wait behavior in the `sai-cache-warmer` skill, and the runner's CLI, parameters, and outputs in `measurement.md`. Every benchmark run read that 11.9k file before preparing, on both harnesses and both modes, although the agent acted on one line of it, and several of its statements contradicted the code. The benchmark also loaded the whole `cache-warming.md` (18.3k) plus the `fetch` skill (10.4k) before its permission question, even when the user declined, and used only § Stop your own wait.

## Decision

- `wait.js`, `cache_ttl.js` (and each step subcommand), and `warming_override.js` answer `--help` and `-h` in any argument position, before any parse, stdin, file, or network access, with one JSON object and exit 0. Each help is written from the code. `cache_ttl.js` renders its parameter defaults from `engine.js` `DEFAULTS`. Every other call keeps its stdout, exit codes, and module exports; the modules also export `HELP`. Help-drift tests run each `prepare` example at a fixed clock, compare the runner's flags and defaults with what it accepts, and collect every status the override actions return in fixtures (plus `write-failed`, which a fixture cannot produce portably). None of the three joins the `agent-tool-usage-help` list.
- `measurement.md` retires (manifest retirement `retired-context-cache-benchmark-measurement`, with the hash of every committed version). The one agent action it alone held, a new private `--out` directory with an existing parent, moves into the skill's step 4. Its opencode mechanism validation and sources move to a maintainer comment in `adapters.js`.
- The benchmark loads `sai/policies/cache-warming.md` only when its session armed a wait, keeps an agent armed, or cannot tell. It then loads the `fetch` skill when it is not loaded, resolves the file with the fetch tool in path mode at Warming override step 4, before `verify`, and follows § Stop your own wait.
- The cache warmer names the transfer tool's location itself and writes the `ready` state once for the whole cycle.

## Alternatives Considered

- Keep `measurement.md` and load it on demand per harness: the stale statements would stay, and the CLI contract would still live apart from the code it describes.
- Read § Stop your own wait in path mode on every run: it would cost a fetch on the normal invocation, which holds no chain and no armed agent.
- Keep the whole-policy `Fetch` at the permission step: 28.7k loaded before the first question, and § The switch, which must not apply to the benchmark's probes, in context.

## Consequences

A benchmark run loads 11.9k less before the first probe, plus 28.7k less when the session holds no chain and no armed agent; otherwise it reads the policy at step 4 instead of step 2, and the `fetch` skill too when it is not loaded yet. A declined permission loads nothing more. A cache-warmer cycle costs one Write and one model round trip less per wait. Maintainers and agents read the tools' contracts with `--help`. When the code contradicts the prose, the help is the side the tests keep honest.

## Provenance

Change `skill-pages-prompt-standard`, decisions "CW.1 — `wait.js --help` owns the `prepare` / `wait` contract", "CB.1 — `cache_ttl.js --help` owns the runner contract", "CB.2 — `warming_override.js --help` owns the override contract", "CB.3 — `measurement.md` retires; the runner's help holds its contract", and "CB.5 — `cache-warming.md`: only § Stop your own wait, only when needed, at step 4".
