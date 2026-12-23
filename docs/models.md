# Model defaults and customization

Run project `setup`, choose **Model customization**, and then **Customize models**
to change individual models, or **Load preset** to start from a subscription-specific
mix. Both Claude Code
and opencode support project-local overrides. See
[model selection and presets](../README.md#models) for the quick guide.
Language, backlog, pull request, expert agent, telemetry, and cache warming settings, which are not
models, have their own entries in the same menu; see [project settings](project-settings.md).

OpenCode model and variant discovery works without opening its interface first.
Each query has a 30-second limit. While it runs, **Esc** goes back and **q** or
**Ctrl+C** cancels to the customization menu. A failed or cancelled query changes
no model settings and retains the selected targets for an explicit retry. Cleanup
targets only the query's own process tree and has a one-second wait limit.
Time spent choosing a provider, model, or variant does not count toward a query's
limit. On Claude Code, the nine coordinator commands run on your session model and
show `session inherited`, so you cannot select them. In `Customize models` and
`Reset to default models`, their rows show `[ ]` and the cursor skips them.
The whole row appears in grey and italic only on a TTY with `NO_COLOR` unset
or empty. Other model and effort selections are unchanged.
Claude Code agent rows also offer **OpenCode passthrough**
(see [below](#run-a-claude-code-agent-on-an-opencode-model)).

The opencode defaults below balance cost and reasoning demand. The command
coordinates the run; its worker does the technical work. Configure these roles
separately when you want stronger reasoning without paying the same rate for
every task. Helper agents handle bounded research, command execution, and small
delegated tasks.

- **CONTEXT:** expected task material, not the model's context-window size.
- **DIFFICULTY:** reasoning demand, from `↑` to `↑↑↑`.
- **SETTING:** provider/model and reasoning variant.

On opencode, choose the `/sai-plan` and design-worker models for planning quality and the
`/sai-build` coordinator for orchestration, test arbitration, and evidence-based
corrections to the plan. GREEN needs to follow the resulting contracts. These
roles do not imply a strict capability ranking: on Claude Code, `/sai-plan` and
`/sai-build` inherit the session model. The defaults use Haiku/high for the design worker and Opus/medium
for the expert worker, `/sai-retire-docs`, and `/sai-retrospective`. Validate a
model mix on your project rather than treating model families and effort levels
as one ordered scale.

The [cost strategy](../README.md#cheap-draft-expert-agent) uses low-cost
models for routine roles and a stronger model for the expert worker that
reviews the result of explore, plan, and build. Claude Code also uses a
stronger model for the two utilities named above.

## Full opencode defaults

```text
      TYPE          TARGET                       CONTEXT  DIFFICULTY  SETTING
      ────────────  ───────────────────────────  ───────  ──────────  ─────────────────────────────────────────────────
      AGENT         budget-subagent              Medium   ↑           opencode-go/deepseek-v4.1-flash (high)
      AGENT         budget-executor              Small    ↑           opencode-go/deepseek-v4.1-flash (high)
      AGENT         budget-explorer              Medium   ↑           opencode-go/deepseek-v4.1-flash (high)

      ORCHESTRATOR  sai-explore                  Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-direct-build-worker      Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-1-spec-proposal-worker   Medium   ↑↑          opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-2-design-worker          Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-2-red-worker             Medium   ↑↑          opencode-go/deepseek-v4.1-flash (max)
      ORCHESTRATOR  sai-plan                     Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)

      ORCHESTRATOR  sai-build                    Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)
      ORCHESTRATOR  sai-direct-build             Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-3-red-worker             Medium   ↑           opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-3-green-worker           Medium   ↑↑          opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-4-review-worker          Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-expert-worker  Medium  ↑↑↑  opencode-go/glm-5.3 (max)

      ORCHESTRATOR  sai-deep-review              Large    ↑↑          opencode-go/deepseek-v4.1-flash (high)
      WORKER        sai-5-security-worker        Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-6-performance-worker     Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-7-accessibility-worker   Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)

      ORCHESTRATOR  sai-backfill                 Medium   ↑↑          opencode-go/deepseek-v4.1-flash (high)
      WORKER        sai-backfill-worker          Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      ORCHESTRATOR  sai-archive                  Medium   ↑↑          opencode-go/deepseek-v4.1-flash (high)
      WORKER        sai-archive-worker           Medium   ↑           opencode-go/deepseek-v4.1-flash (high)
      ORCHESTRATOR  sai-merge                    Large    ↑↑↑         opencode-go/deepseek-v4.1-flash (max)
      WORKER        sai-merge-worker             Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      ORCHESTRATOR  sai-commit                   Small    ↑           opencode-go/deepseek-v4.1-flash (high)
      WORKER        sai-commit-worker            Small    ↑           opencode-go/deepseek-v4.1-flash (high)

      UTILITY       sai-retire-docs              Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      UTILITY       sai-retrospective            Large    ↑↑          opencode-go/deepseek-v4.1-flash (max)
      UTILITY       sai-status                   Small    ↑           opencode-go/deepseek-v4.1-flash (high)
      UTILITY       sai-worktree                 Small    ↑           opencode-go/deepseek-v4.1-flash (high)
```

Claude Code's shipped defaults match the `[sai-default]-Claude.json` preset.
The expert worker, `/sai-retire-docs`, and `/sai-retrospective` use Opus at
medium effort. The other preset roles use Haiku: medium effort for the
budget agents, the build RED worker, the commit and archive workers, and status
and worktree utilities; high effort otherwise. The nine Claude Code coordinator
commands (`sai-explore`, `sai-plan`, `sai-build`, `sai-direct-build`,
`sai-deep-review`, `sai-merge`, `sai-commit`, `sai-archive`, `sai-backfill`) are
not in the preset: they run on the session model. Saving a personal preset also
omits these commands. Loading an older preset ignores their entries and applies
the remaining settings.
These are starting points, not a guarantee for every project; test alternatives
on your own work before switching the whole pipeline.

## Keeping your configuration

Save custom mixes under a personal preset name. The `[sai-default]-` prefix is
reserved: distributed presets are refreshed on installation, but personal
presets and project model selections stay unchanged until you apply a preset.

Command and agent instructions remain managed even after you select a different
model. Installation preserves the selected `model` and `effort` (Claude Code, except on
the nine coordinators, whose `model` and `effort` lines it removes), or `model` and
`variant` (opencode), the `harness: opencode` line of a Claude Code
agent file and the `harness: claude` line of an opencode worker file, whether you
chose the passthrough option in setup or added the line by hand (see below), and
the exact text after
`<!-- User customizations below this line -->`. The rest of each definition is
replaced. Legacy files without the marker retain only their tunables, with no
backup of other edits. OpenCode commands keep the variant in `model#variant`;
agents keep a separate `variant` field.

The installer refreshes existing local overrides in its current git repository as
well as the global files. `setup <project-path>` refreshes that project's existing
overrides for both harnesses. On Claude Code, both operations also create the
project's missing command wrappers, because those exist only per project; a
wrapper is created from its package definition, and the model customization
menu reads a Claude Code command's factory settings from the package source. The
operations never scan other projects. `doctor` flags stale managed content, ignoring tunables
and the customization section.

Retired or renamed definitions are deleted, not upgraded or migrated: their old
models and custom text do not transfer to the new name. This applies to the
global installation and to existing local files in the project being refreshed.
Only exact retired paths from the install manifest are removed.

Only SAI commands and agents are model-customization targets. The universal
backlog and PR workflows run with the active session's model rather than a
separate model selection in this menu.

## Run a Claude Code agent on an OpenCode model

With Claude Code as your harness, you can run any agent on the model of its
OpenCode agent. In `setup`, choose **Model customization** → **Customize models**, then **Claude Code**,
select agent rows (AGENT and WORKER), and pick **OpenCode passthrough** as the
first setting option. Setup then writes one line in the project's
`.claude/agents/<name>.md`:

```yaml
harness: opencode
```

You can also add the line by hand to `~/.claude/agents/<name>.md` or to the
project file. Setup writes it only when you choose **OpenCode passthrough**;
installation never writes a default `harness:` line, keeps the line across
installs, and `doctor` reports no drift for it.

The option only routes the agent. It leaves the `model` and `effort` lines of
the Claude Code file as they are, because the runtime uses them as the fallback
model, and it does not edit OpenCode configuration: configure the routed model in
the OpenCode screen of the same menu, on the agent of the same name. The SETTING
column of a routed row reads `-> opencode: <model> (<variant>)` from that
OpenCode agent file, or `-> opencode: (unresolved)` when the file cannot be read
(for example an agent defined only in `opencode.json`, which still routes at
runtime). ORCHESTRATOR and UTILITY rows are command wrappers and are never
routed; in a selection that mixes both kinds, the option applies to the agent rows
only and a warning names the others. If the `opencode` command or the same-named
OpenCode agent is missing, setup still writes the line and warns, naming the agent
and the missing piece.

Choosing a Claude model on a routed row writes `model` and `effort` and removes
the `harness:` line. **Reset to default models** also removes it. **Save preset**
records for each Claude Code agent whether it is routed (`"harness": "opencode"`
or `null`), and **Load preset** writes or removes the line from that value; an
entry of an older preset without the value leaves the line as it is. The OpenCode
screen of the menu is unchanged.

A Claude Code coordinator then runs that agent with
`opencode run --format json`, one process per turn, and continues it with the
session ID. OpenCode must be installed and must have an agent of the same name;
the model, variant, permissions, and tools come from that OpenCode agent, not
from the Claude Code file. Without the line, or with `harness: claude`, the agent
runs through Claude Code as before.

When the `opencode` command or the same-named agent is missing, or the first turn
fails, the agent runs through Claude Code with the `model` of its Claude Code
file, and the coordinator prints one notice naming the agent and the cause.

Limits: each turn adds a few seconds of process startup, an OpenCode-routed agent
gets no cache warming, an `ask` permission in its OpenCode agent is rejected
instead of prompting you (nothing is auto-approved), and an OpenCode `shell`
deny is not a sandbox. With opencode as your harness the inverse applies, below.

## Run an opencode agent on a Claude Code model

With opencode as your harness, you can run any worker on the model and harness of
its Claude Code agent. In `setup`, choose **Model customization** → **Customize
models**, then **OpenCode**, select worker rows, and pick **Claude Code
passthrough** in the provider list. Setup then writes one line in the project's
`.opencode/agents/<name>.md`:

```yaml
harness: claude
```

You can also add the line by hand to `~/.config/opencode/agents/<name>.md` or to
the project file. Setup writes it only when you choose **Claude Code
passthrough**; installation never writes a default `harness:` line, keeps the
line across installs and project refreshes, and `doctor` reports no drift for it.

The option only routes the worker. It leaves the `model` and `variant` lines of
the opencode file as they are, and they are inert while the worker is routed: the
model, effort, `tools:`, and `permissionMode:` of the Claude Code agent file
apply. Model and effort are never passed as flags, because the file carries
them; the tools and the permission mode are, as `--allowedTools` and
`--permission-mode`. The SETTING column of a routed
row reads `-> claude: anthropic/<model> (<effort>)` from that Claude Code agent
file, or `-> claude: (unresolved)` when the file cannot be read. Only opencode
worker rows are routed: the three Generic Agents (AGENT rows) and command
wrappers never are, and in a selection that mixes both kinds the option applies
to the worker rows only and a warning names the others. If the `claude` command,
its signed-in session, or the same-named Claude Code agent file is missing, setup
still writes the line and warns, naming the worker and the missing piece.

Choosing an opencode model on a routed row removes the `harness:` line. **Reset to
default models** also removes it. **Save preset** records for each opencode
worker whether it is routed (`"harness": "claude"` or `null`), and **Load
preset** writes or removes the line from that value; an entry of an older preset
without the value leaves the line as it is.

An opencode coordinator then runs that worker through `claude -p`, one process
per turn, and continues it with the session UUID the first turn returns.
Claude Code must be installed, signed in, and have an agent of the same name;
the model, effort, permissions, and tools come from that Claude Code agent, not
from the opencode file. Without the line, or with any other value, the worker
runs through opencode as before.

When the `claude` command, its signed-in session, or the same-named Claude Code
agent file is missing, or the first turn fails, the worker runs through opencode
with the `model` of its opencode file, and the coordinator prints one notice
naming the worker and the cause.

Limits: each turn adds a few seconds of process startup, a Claude-routed worker
gets no cache warming, a tool call outside its Claude Code `tools:` list is
denied instead of prompting you (nothing is auto-approved), and with Claude Code
as your harness nothing changes.
