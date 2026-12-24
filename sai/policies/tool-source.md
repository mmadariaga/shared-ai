# Tool Source

Objective: an agent works from a SAI tool's `--help` and output, reads its source only for a result they leave unexplained, and names what was missing, so the help or error text can be fixed.

Scope: SAI tools, on Claude Code and opencode alike: `sai/tools/`, `bin/sai-state.js`, and the fetch and wait scripts. Project and third-party tools are outside the rule, and so is reading a tool that your task is to change, review, or audit.

## Working from help and output

Act on what the output states. When it does not settle what to do, run the tool's `--help` and act on that. A result they explain needs no source.

## When source may be read

Read source when a result you must act on stays unexplained after the output and the help. Search it for the message the tool printed or, when there is no message, for the subcommand or field that produced the result, and read only the part the search finds.

When `--help` cannot run (the call is denied or the tool crashes), you may read the part that matches your call; the cause is the gap.

## Naming the gap

A tool gap is the information whose absence made you read source. Name each one once, as the tool and the missing information, even when it changed no outcome. Without a read there is no gap to name.

- A worker or budget agent names it in its answer: `summary` for a routed worker, with no new report field. The coordinator carries it to the closing report.
- A command names it in its closing report. A run that has none, or that stops early, names it in its final or stop message.
