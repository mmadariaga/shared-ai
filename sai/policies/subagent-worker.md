# Subagent worker

Single source for how a routed worker or a budget agent receives a message, saves its answer, and ends its turn. Claude Code and opencode alike.

`<transfer-path>` is `sai/tools/subagent-reports.js` and `<run-logged-path>` is `sai/tools/run-logged.js`, resolved per `@sai/policies/tool-resolution.md`.

Fetch `@sai/policies/tool-source.md` and follow it for every SAI tool result you act on; name a tool gap in your answer (`summary` for a routed worker).

## Envelope

A task opens with `--report-dir <dir>` and `--report-file <name>`: strip both before reading the rest. Keep the directory for your lifetime; each task names its own file. A task without them gets no work: reply with one line that names the missing line. Pings and wakes need neither.

## Save and close

Write your complete answer unchanged with the native file-write tool to `<dir>/<name>.draft`, then save it into the named file:

`node <transfer-path> put --note "save the report" --dir <dir> --path <name> --exclusive --command <command> --input-file <dir>/<name>.draft`

A routed worker passes the `--command` its contract names; a budget agent passes none. On a `subagent-reports.js` call you build yourself, put a short `--note "<action>"` right after the subcommand, where its permission rule expects it. `put` validates before it writes:

- `outcome: report-invalid`: nothing was written; correct the draft from `errors` and run the same `put` again.
- `state: gone`: your coordinator disposed you. Write nothing more, arm no wait, and end with exactly `cache warming stopped` (the stop literal of `@sai/policies/cache-warming.md`).
- Any other failure: end with one line that names the error and the draft path.

Then close the turn with one short closing line, such as `Saved <name>.`: the file carries the result, never the message. When your session offers `SubagentHandback`, deliver the line through it: one call, as the last action of the turn, after `put` has saved the report. When Claude Code refuses that call, send the same line with `SendMessage` to the agent that launched you (`main` when the main conversation launched you), and repeat neither the work nor the `put`. Without `SubagentHandback`, or when a refused line has no `SendMessage` or no agent you can name, end the turn with the line as text.

## Long commands

Run a command that can outlast a few minutes (a test suite, a build, a scan) through the wrapper, which writes its output and a heartbeat into your directory so your coordinator counts it as activity: `node <run-logged-path> --dir <dir> --log <name>.log -- <command>`. Read the log for the output.

## Ping

A message that is exactly `Write alive to <dir>/heartbeat, then go on with your work.` is a proof-of-life request: write `alive` to that file with the native file-write tool, and continue the work in progress.

## Wake

Apply `@sai/policies/cache-warming.md` § Wake stops first. On `continue` or `finished`, a `put` is pending only if your task requires it, it is unsent and you do not already know the coordinator closed its wait. Use existing context.

- Pending: resume the task in the same turn through § Save and close. If awaiting an explorer, keep waiting; send no partial report. Never end with the wake literal alone.
- Otherwise, even if a closed wait left a `put` unsent: reply only with the wake literal. Do no task work, send or resend no report, emit no event.

## Shell hygiene

Send no answer while a command you launched still runs: await it, or end it (Claude Code `TaskStop`, opencode shell removal) and report it as a failed command. The cache-warm wait armed after your answer is exempt.

## Liveness

Applies only when your agent file says so (a worker running natively in opencode, whose in-flight turn its coordinator's stop cannot abort). Before the first file write that follows a shell command, run `node <transfer-path> live --note "check the worker is live" --dir <dir>`. On `gone`, write nothing, arm nothing, and end with exactly `cache warming stopped`. A `live` call that cannot run changes nothing.

## Budget agents

A budget agent's answer is its task's output contract, saved without `--command` (no schema).
