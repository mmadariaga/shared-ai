# Project settings

`.sai/settings.jsonc` in the project root holds committed, per-project answers to questions that commands otherwise ask each run. It is the same file for Claude Code and opencode. Edit it from the post-setup menu of `npx --allow-git=all github:mmadariaga/shared-ai setup` (see [Post-setup menu](#post-setup-menu)), or by hand. The menu edits the language and provider settings, `publication.autoApprove`, the four `expert.*` keys, and `experimental.changeTelemetry`, and opens the cache warming screen. A personal `.sai/settings.local.jsonc`, which you create by hand, overrides it key by key; see [Local overrides](#local-overrides).

The file is JSON with comments and trailing commas allowed. Setting ids are dotted key paths, so `backlog.provider` is the key `provider` inside the object `backlog`:

```jsonc
{
  "backlog": {
    // A self-hosted GitLab host does not identify its provider.
    "provider": "gitlab"
  }
}
```

## Catalogue

| Setting id | Value | Used by |
|------------|-------|---------|
| `backlog.provider` | A registered backlog provider id (`github`, `gitlab`, `azuredevops`) | `/to-backlog`, `/from-next-backlog-item`; `/from-backlog` for bare `N` and `#N` references and as a tie-breaker |
| `backlog.repository` | Repository address | `/to-backlog`, `/from-next-backlog-item` |
| `backlog.project` | Project, board, or team name or address | `/to-backlog`, `/from-next-backlog-item` |
| `backlog.organization` | Organization address | `/to-backlog`, `/from-next-backlog-item` |
| `pr.provider` | A registered `/to-pr` provider id (`github`, `gitlab`, `azuredevops`) | `/to-pr` |
| `pr.repository` | Repository address | `/to-pr` |
| `pr.organization` | Organization address | `/to-pr` |
| `pr.project` | Project name or address | `/to-pr` |
| `pr.language` | A language name, preferably its endonym (`Español`), or `English`; an absent key means `English` | `/to-pr` and the unattended publications of `/sai-plan`, `/sai-build`, and `/sai-direct-build` (see [PR/MR language](#prmr-language)) |
| `pr.publishAfterRun` | `ask`, `yes`, or `no`; an absent key means `ask` | `/sai-plan`, `/sai-build`, and `/sai-direct-build` publication question (see [Plan publication answer](#plan-publication-answer)) |
| `archive.pushAfterRun` | `ask`, `yes`, or `no`; an absent key means `ask` | `/sai-archive` push question after its archive commit: `yes` pushes without asking (a branch with no upstream that is not a change branch keeps the question), `no` never pushes, and `--push` overrides it |
| `publication.autoApprove` | `true` or `false`; an absent key means `false`; see [Publication auto-approval](#publication-auto-approval) | `/to-pr`, `/to-backlog`, and the round-2 publication approval of `/sai-explore`, on Claude Code and opencode |
| `expert.explore` | `no`, `auto`, or `ask`; an absent or invalid value asks the per-set mode question | `/sai-explore` expert checkpoint (see [Expert agent](#expert-agent)) |
| `expert.plan` | `no`, `auto`, or `ask`; an absent key means the Start question | `/sai-plan` |
| `expert.build` | `no`, `auto`, or `ask`; an absent key means the Start question in `/sai-build` and `/sai-direct-build` | `/sai-build` and `/sai-direct-build` |
| `expert.deepReview` | `no`, `auto`, or `ask`; an absent key means the Start question in `/sai-deep-review` | `/sai-deep-review` (its Assessment and expert stage) |
| `explore.readyToProposeLanguage` | A language name, preferably its endonym (`Español`), or `English` | `/sai-explore` crystallization language gate |
| `explore.chatPublicLanguage` | A language name, preferably its endonym, or `English` | Chat language of the `sai-*` commands and the segments they run, from the first explanatory message |
| `warming` | An object with `defaults` and `rules`, or one block per harness (`claude`, `opencode`) with that shape and a global fallback; see [Cache warming](#cache-warming) | Every SAI agent that keeps its prompt cache warm (`sai/policies/cache-warming.md`) |
| `experimental.changeTelemetry` | `true` or `false`; see [Change telemetry](#change-telemetry) | `/sai-plan`, `/sai-build`, and the `/sai-explore` in-session routes, on Claude Code and opencode |
| `implement.greenHandoffTokens` | A positive integer of context tokens; an absent key means 200000, and an invalid value or `ask` warns and means 200000; see [GREEN rotation](#green-rotation) | `/sai-build` and `/sai-deep-review`, which rotate their GREEN worker at a step close |
| `plan.redHandoffTokens` | A positive integer of context tokens; an absent key means 200000, and an invalid value or `ask` warns and means 200000; see [Plan RED rotation](#plan-red-rotation) | `/sai-plan`, which rotates its Plan RED worker between two steps of `tasks.md` |

Both `explore.*` language ids and `pr.language` accept any non-empty string as the language name; the endonym is recommended and never checked. `English`, `none`, and `ask` match case-insensitively, and the tool returns `English` in canonical form. In `explore.readyToProposeLanguage`, `explore.chatPublicLanguage`, and `pr.language`, `none` is invalid.

`explore.chatPublicLanguage` is the chat language of the `sai-*` commands (`/sai-explore`, `/sai-plan`, `/sai-build`, `/sai-deep-review`, `/sai-direct-build`, `/sai-merge`, `/sai-commit`, `/sai-archive`, `/sai-backfill`, `/sai-status`, `/sai-retrospective`, `/sai-retire-docs`, `/sai-worktree`), and of the segments they run. It always wins over the language you write in, so the chat stays in that language until you ask for another one; without the setting, the commands follow the language you write in. The rule is defined in `sai/policies/chat-language.md`. Only explanatory chat text changes: reasoning stays English, fixed literals such as STOP notices, halt messages, and picker labels stay as written, and the change document and every artifact keep the languages that their own settings and gates choose.

`pr.language` is the language of the PR/MR title subject and of the description that SAI drafts; see [PR/MR language](#prmr-language).

The work-item type has no setting; it is chosen at each creation. Provider ids come from the provider registries, never from this page.

## Cache warming

The `warming` setting lets SAI agents keep their prompt cache warm between continuations. After each response, a final result included, an agent runs a foreground arm check and launches one background wait only when that check says so; the wait re-arms on each wake until its `max` window passes since its last real task or continuation, or until the agent that dispatched it disposes it. The `wait.js` tool owns the chain, the timings, the window, and the decision to launch; a coordinator that disposes a worker or helper turns its warming on with a `Warming: on` line in its messages. Warming never decides when an agent ends: a coordinator disposes every worker and helper it creates at its last use, whatever the setting, and the dispose closes that agent's warming chain (`sai/policies/subagent-coordinator.md` § Dispose), and the main session retires its chain at the terminal output of its command, so its live wait finishes its interval and nothing is re-armed (`sai/policies/cache-warming.md` § Retire at terminal output; the next command in the same chat reactivates the chain). Each agent keeps a single live chain of waits: a newer wait supersedes the earlier one, which ends within seconds. The same applies on Claude Code and opencode. Without the setting, nothing warms. Each wake costs two short requests and some usage allowance, which the `max` window bounds; a pause longer than `max` still resumes cold. A wake never repeats an earlier result. Whether or not warming is on, a coordinator watches each worker's report directory in the background while it waits: after 20 minutes with no file activity there it asks the worker for a proof of life (except on a cross-harness route, which no message reaches), and a worker that shows none within 5 more minutes is treated as hung and replaced (`sai/policies/subagent-coordinator.md` § Watch).

On Claude Code and opencode, arm responses and normal warm results include a short `reminder`. Every warm result also carries `wake_local`, the local `HH:mm` in 24-hour form at which the result was produced. The reminder asks the main session to handle an unhandled user response or work that the current command already permits, rather than automatically ending with a bare acknowledgement. Otherwise the session preserves its wait or completed state; a turn that only warming opened ends with `➡️ Warming context cache up - HH:mm.`, taking `HH:mm` from `wake_local` verbatim, or with the no-time form `➡️ Warming context cache up.` when the result carries none. A subagent answers a wake with `warming context cache up`, and once it learns it was disposed it answers every wake with `cache warming stopped`; a bare `ok` from an earlier install is still recognized. The literals are fixed English text and are never translated (`sai/policies/cache-warming.md`). A `finished` result ends the warming wait, not necessarily the command's work. The reminder grants no permission, supplies no human action, and changes neither the subagent protocol nor rearming limits. It is a continuity aid, not a guarantee of model compliance or harness delivery; no next-action state is stored.

`interval` and `max` are numbers of minutes, and `max` is at least `interval`. The value is one object under the single id `warming`. It holds one block per harness under `claude` and `opencode`; a top-level `defaults` and `rules` pair is the legacy global value that a harness without a block still reads:

```jsonc
{
  "warming": {
    // Per-harness blocks: each role default applies only in its own harness.
    "claude": {
      // One entry per role: `agent` is a main session that runs a command, `subagent` is a worker or helper.
      "defaults": {
        "agent": { "interval": 4, "max": 30 },
        "subagent": false
      },
      // Rules are keyed by provider, an optional model, and a role. Model ids are values, never keys.
      "rules": [
        { "provider": "anthropic", "model": "haiku", "role": "subagent", "interval": 4, "max": 20 },
        { "provider": "anthropic", "role": "agent", "enabled": false }
      ]
    },
    "opencode": {
      "defaults": { "agent": { "interval": 4, "max": 30 } }
    }
  }
}
```

A legacy global value keeps working until a harness is edited; once `claude` and `opencode` both exist, the top-level keys are ignored and stay in the file:

```jsonc
{
  "warming": {
    // The fallback that both harnesses read until they have a block of their own.
    "defaults": { "agent": { "interval": 4, "max": 30 } },
    "rules": [{ "provider": "anthropic", "role": "subagent", "enabled": false }],
    // The first edit of a harness writes its block, seeded from the global defaults and rules above.
    "claude": {
      "defaults": { "agent": { "interval": 4, "max": 30 } },
      "rules": [{ "provider": "anthropic", "role": "subagent", "enabled": false }]
    }
  }
}
```

- A `defaults` entry is `{ "interval", "max" }` or `false`. A rule carries `provider`, an optional `model`, `role`, and either `interval` and `max` or `"enabled": false`.
- Resolution runs per harness: the harness's own block when it has one, and otherwise the top-level global value. Within the chosen value it runs separately for each role: the first rule that matches the provider, the model, and the role; then, for the provider `anthropic`, the first rule whose model is the model family of the runtime id; then the first rule that matches the provider and the role and has no `model`; then `defaults` for the role. When none applies, or the winning entry is `false`, the agent does not warm.
- The model family is the version-less alias of a Claude model: the runtime id `claude-opus-5-5` belongs to the family `opus`, so a rule for `opus` applies to it when no rule names the full id. The tool derives the family from ids of the form `claude-<family>-...`; an id of another shape, or a provider other than `anthropic`, has no family and skips this step. A command on Claude Code declares an alias such as `opus`, while the running session reports the full id, which is why the family step exists.
- The provider and model of a worker or helper come from the `model` frontmatter of its installed agent file. On Claude Code the provider is `anthropic` and the model is the frontmatter value as written (for example `haiku`). On opencode the value is `<provider>/<model>`, so `opencode-go/deepseek-v4.1-flash` is the provider `opencode-go` and the model `deepseek-v4.1-flash`.
- Timings are resolved again for every arm, so a change in either settings file, a local override included, applies from the next arm without restarting any agent. The local file replaces the whole `warming` value, as it replaces any key: a local value with per-harness blocks applies only to the harnesses it names, and an unnamed harness reads `off`.
- An invalid `warming` value is dropped with a warning, and nothing warms.


Print the effective values for one agent:

```sh
node sai/tools/project-settings.js warming --provider anthropic --model haiku --role subagent --harness claude --json --cwd <project-root>
```

It prints `{warming, origin, warnings}`, where `warming` is `{interval, max}` or `off`, and `origin` is `model`, `family`, `provider`, `defaults`, or `none`.

### Cache warming screen

Run `npx --allow-git=all github:mmadariaga/shared-ai setup`, and choose **Cache warming** in the post-setup menu. You can still edit the file by hand. The screen asks which harness to configure first (`Claude Code` or `OpenCode`), then shows that harness's role defaults and rules:

- **Role defaults**: `Default for agent` and `Default for subagent`. Each is `off` or `every <interval> min, up to <max> min`. A new project shows both as `off`, so nothing warms until you enable one.
- **Guided rules**: one row for each (provider, model) pair that an installed SAI file of the chosen harness declares in its `model` frontmatter, with any effort or variant suffix (`#xhigh`) removed. The `agent` role lists the pairs of that harness's installed commands and utilities. The `subagent` role lists the pairs of its installed workers and helpers. A file without a `model` key adds no row; provider rules and the defaults cover it. The screen reads the files of both harnesses and writes nothing to them.
- **Existing rules** of the chosen harness that match no installed pair, for example a hand-written rule or one for a full model id, are listed with the note `(no installed file uses it)`. You can edit or remove them, and a save never drops them.
- **Harness isolation**: a row of one harness never appears under the other, even when both use the same provider and model. A rule saved under one harness does not change the other harness's effective warming. When the chosen harness has no block of its own but a legacy global value exists, the screen shows that global value and the first save writes the harness's block from it; the other harness keeps reading the global value until it is edited too.

Choose a row to **Enable** it, set it to **Off** (`false` for a default, `"enabled": false` for a rule), or, for a rule, **Remove rule**. **Enable** asks for the interval and the maximum in minutes. An empty answer keeps the pre-filled value, which is the current one or `4` and `30` when none exists. Values must be positive and `max` at least `interval`; the screen asks again otherwise, so it never writes an invalid value.

**Done** saves the edits of the chosen harness and leaves the screen; **Back** saves them and returns to the harness choice; **Back** or **Esc** at the harness choice returns to the post-setup menu. The screen writes only the `warming` key of `.sai/settings.jsonc` and keeps the other keys and comments, including the other harness's block and the legacy global keys. A session without an edit leaves the file byte-identical, and so does Ctrl-C, which discards the unsaved edits. A reinstall keeps the stored values and shows them again. When the stored `warming` value is invalid, the screen prints the warning and starts from empty values; the first save replaces it. When `.sai/settings.local.jsonc` defines `warming`, the screen warns that the local value replaces the one it writes, and it still writes only the base file.

### Editing `warming` by hand

Set `warming` by editing its key in `.sai/settings.jsonc`, or in `.sai/settings.local.jsonc` for a personal override. The value has the shape shown under [Cache warming](#cache-warming): one block per harness (`claude`, `opencode`), or the legacy top-level `defaults` and `rules` that both harnesses read until they have a block. The **Cache warming** entry of the [post-setup menu](#post-setup-menu) opens a screen that edits `warming`; see [Cache warming screen](#cache-warming-screen).

- A new project has no `warming` key, so nothing warms until you add one.
- Edit the `warming` key only; the other keys and comments of the file stay as they are, and a reinstall keeps the stored values.
- Values must be positive, and `max` at least `interval`. An invalid `warming` value is dropped with a warning and nothing warms, as described under [Cache warming](#cache-warming).
- When `.sai/settings.local.jsonc` defines `warming`, its value replaces the whole value of `.sai/settings.jsonc`; a local value with per-harness blocks applies only to the harnesses it names, and an unnamed harness reads `off`.
- Check the result with the resolver command shown under [Cache warming](#cache-warming).

The `/sai-context-cache-ttl-benchmark` command turns warming off in `.sai/settings.local.jsonc` while it measures and restores the file afterwards; see its [command page](commands/sai-context-cache-ttl-benchmark.md#warming-override).

## Plan RED rotation

`plan.redHandoffTokens` is the context size, in tokens, above which the Plan RED worker of `/sai-plan` is replaced between two steps of the plan, so its context does not keep growing across a long plan. The plan RED works one step of the provisional `tasks.md` at a time; after a step closes, and while a step is still pending, the worker is replaced when its context is above the threshold. The replacement receives a hand-off that the old worker writes, and the next step continues with the new worker. A step in progress is never interrupted, and a rotation is not counted as a failed attempt. Both rotation thresholds follow the same rules; see [GREEN rotation](#green-rotation).

## GREEN rotation

`implement.greenHandoffTokens` is the context size, in tokens, above which the GREEN worker of `/sai-build` and `/sai-deep-review` is replaced after a step it worked on closes, so its context does not keep growing over a long run. The replacement receives a hand-off that the old worker writes, and the next step continues with the new worker. The coordinator reads the value once at the start of each implement segment. Both rotation settings default to 200000 tokens, and a value set in the project settings is kept. The setting has no row in the post-setup menu: edit it by hand in `.sai/settings.jsonc`. A step in progress is never interrupted, and a rotation is not counted as a failed attempt.

## Change telemetry

`experimental.changeTelemetry` is a boolean, edited with the **Telemetry** row of the [post-setup menu](#post-setup-menu) or by hand. An absent key reads as `false`. This setting is experimental and its shape may change.

```jsonc
{
  "experimental": { "changeTelemetry": true }
}
```

With `true`, a direct `/sai-plan` or `/sai-build` run on Claude Code or opencode records the cost of the run in `telemetry.md` in the change's folder when it closes. The file is an optional artifact of the `sai-workflow` schema. Each run adds one section at the end, marked with its final status (`completed`, `failed`, `stopped`, `blocked`, or `unanswered`), and the change total at the top is recomputed. For the coordinator and every subagent, a section lists the model and variant, the requests, the tokens (input, output, reasoning, cache read, cache write), the cache hit share and the cache misses with their average overcost, the cost, the model time, the tool calls with their errors and a breakdown by tool, the subagents dispatched, and the cache-warming wakes (the turns that the completion of the agent's own wait opened). A `Cache-warming wakes` table then gives the requests and tokens those wake turns spent, per agent and in total; they are part of the figures above, not added to them. It also lists the review findings of each segment: found by the first review pass and still pending after the last one. Where a segment has no such tally, the section says `unavailable`. Each written file ends with a digest line; when you edit a collected `telemetry.md`, later runs leave it as it is and say so, and no run commits a file that changed after its collection. [Change telemetry](change-telemetry.md) explains every figure.

- Every figure is read after the run by `sai/tools/change-telemetry.js`: from `opencode.db` on opencode (through `node:sqlite`, which needs Node 22.13 or later; with an older Node, an opencode run writes no telemetry section and the closing report gives the reason, and an opencode exploration origin shows as `unavailable`), and from the Claude Code session transcripts (`projects/<project>/<session>.jsonl` and its `subagents/` folder under `CLAUDE_CONFIG_DIR`, default `~/.claude`) on Claude Code. A worker that a Claude Code run routes to opencode is read from `opencode.db` by its session, together with the helper sessions it starts itself, each a row under it. A datum that the harness did not record shows as `unavailable`, never as zero, and a total that depends on it is marked `≥`. Claude Code records no reasoning or variant, so those two show as `unavailable` in every row and total on Claude Code; its cache write is the sum of the 5-minute and 1-hour cache writes. It records no cost either: its cost is estimated from the dated price table in `sai/tools/model-prices.js` (published prices, kept up to date by hand) and marked `~`, each Claude Code section states the table date, and a model with no price there shows `unavailable`. A cache miss is a request whose cache read is smaller than the previous request's cache read plus cache write, so partial expiries count, and `Overcost/miss` is what a miss costs beyond a cache hit (rewritten tokens × (cache write price − cache read price), per miss; `n/a` with no misses). `Cache hit` is cache read ÷ (cache read + cache write + input). A `By command` table after the change total adds up the executions of each command, with the exploration as its own row. Sections written before these figures existed keep their text and show them as `unavailable`.
- The figures of the coordinator leave out its own closing turn, because that turn is still running when the collection starts.
- On opencode, only the V2 session schema is supported. When the database or the transcript folder cannot be read, or the run is not found in it (for example after `/clear` started a new Claude Code session in the middle of the run), the command still closes normally, writes nothing, and prints the reason.
- One `telemetry.md` can hold executions from both harnesses. Each section names its harness, and a change total adds each field over the executions that recorded it and is marked `≥` when an execution lacks that field.
- `/sai-explore` and `/sai-direct-build` record no telemetry: `/sai-explore` only hands the change off. `/sai-deep-review` records no telemetry.
- When the change's `.openspec.yaml` lists `explore_origin` sessions, the first run that writes `telemetry.md` also records the exploration that produced the change, in an `Exploration` section with one segment per listed session. The block's `Explore origin` line carries those sessions from `/sai-explore` (on opencode and on Claude Code, with this setting on; each entry names its harness, as in `claude <uuid>, opencode ses_…`), through a published backlog issue and a later re-crystallization, to the change. Each session is read with the reader of its own harness, so a Claude Code run can record an opencode origin and the other way round; the exploration of a Claude Code session shows an estimated cost and no reasoning or variant. A session missing from the data of its harness on the machine that collects (`opencode.db` or the Claude Code transcripts of the project) shows as `unavailable`. Several slices of one exploration each record it, marked shared, so adding their `telemetry.md` files counts it more than once. Every listed session ID is visible in a published issue.
- The command commits `telemetry.md` only when the project does not ignore it. A project that ignores `openspec/changes/` keeps the file on disk, and the closing report says so.

## Values and precedence

- A missing key, a missing file, or `"ask"` keeps the normal question, except in the `expert.*` keys, where `ask` is a value like `no` and `auto`.
- Precedence: an explicit override (an invocation flag, a direct statement in the conversation, or for `/from-backlog` the issue URL itself) beats a project setting, which beats a fast-track fixed value, which beats the normal question.
- When a setting answers a question, the command prints one line naming the setting id and its value.
- The explore language questions follow the same order. The crystallization language question takes the user's explicit statement, then `explore.readyToProposeLanguage`, then the normal question. It reads the setting only; an answer to the normal question stays in the conversation.
- Settings answer preferences only. Authorization gates (commit authorization, publication confirmation, safe-operations confirmations, route selection) always ask. The exceptions are `pr.publishAfterRun`, whose `yes` or `no` is the answer of the publication question of `/sai-plan`, `/sai-build`, and `/sai-direct-build` (the authorization the run holds); `archive.pushAfterRun`, whose `yes` or `no` is the answer of the `/sai-archive` push question (a `yes` on a branch with no upstream that is not a change branch keeps the question); `publication.autoApprove`, a standing project grant that removes the approval question of `/to-pr` and `/to-backlog` (see [Publication auto-approval](#publication-auto-approval)); and the four `expert.*` keys, whose `no`, `auto`, or `ask` is the answer of the expert agent question of the command each names (see [Expert agent](#expert-agent)).

`/from-backlog` resolves a bare `N` or `#N` in `backlog.provider`: GitLab and GitHub against the repository of the Git remotes, Azure DevOps against `backlog.organization` and `backlog.project` when both are set, otherwise against its existing context. Without the setting a bare reference keeps its current resolution. A full URL that matches a provider positively keeps that provider, and the command prints a line saying that the setting was overridden. Among providers that accept a URL only as a fallback, the setting breaks the tie. When the setting names a provider that does not accept the reference, the command stops with `provider-destination-conflict`.

`/to-pr` takes its code host from the `pr.*` keys, never from `backlog.*`: the backlog provider and the code host can differ (for example Azure Boards with the code on GitLab). The order is an explicit provider or repository, then `pr.*`, then `.to-pr.json`, then Git remotes. An explicit value that differs from a `pr.*` key wins, and the command prints a line saying so. With `pr.provider` set, a self-hosted host needs no provider question. `.to-pr.json` is deprecated: it works only when no valid `pr.*` key is set, with a warning, and `.to-backlog.json` is no longer read.

### Plan publication answer

`pr.publishAfterRun` answers the question `/sai-plan`, `/sai-build`, and `/sai-direct-build` ask at the start of a run: whether to publish a PR/MR when the run ends (a request ready for review or a draft for `/sai-build`, and a request ready for review for `/sai-direct-build`). `yes` and `no` remove the question; `ask`, an absent key, and an invalid value (which also prints the warning) leave it normal. It is not a destination field of `/to-pr`, so it never changes how the destination is resolved, and the `Backlog and PR settings` submenu edits it as the `Auto-publish PR/MR` row. It does not affect the `/sai-archive` push, which `archive.pushAfterRun` settles. An explicit `--publish [yes|no|draft]` argument of `/sai-plan` or `/sai-build` wins over it, and so does a valid recorded answer that `/sai-build` reuses for a same-run retry; `draft` makes `/sai-build` create or keep a draft and does the same as `yes` for the draft-only `/sai-plan` request. The setting never takes `draft`. Command invocation, a stale conversation, or a general grant never stand in for the answer: only the argument, the recorded answer, this setting, or the question itself do. `/sai-build` reads it only when the flag and a reusable recorded answer leave publication unresolved, in the same single settings read as an unresolved `expert.build`, prints warnings verbatim once per read, and asks only the still-open publication and expert questions together in its single answer round.

### Publication auto-approval

`publication.autoApprove` is a boolean in the `publication.*` group, shared by `/to-pr` and `/to-backlog`. An absent key reads as `false`, and a value that is not a boolean is dropped with a warning that the key must be true or false, so the approval questions stay. Edit it with the **Publish without human review of the PR message** row of the **Backlog and PR settings** submenu or by hand.

With the key `true`, each publication shows its complete proposal and then publishes with no approval question:

- `/to-pr` shows the title, description, destination, and the push target when a push is needed, then pushes without force and publishes with the unchanged push and publish tokens. The tool also refuses what unattended publication refuses (a force push, the default branch, a detached HEAD, a branch that is not at the shown commit, and a merged or closed request), and a refusal publishes nothing.
- `/to-backlog` shows the destination, visibility with the public warning, title, description, and planning changes (and for an update the baseline and the provider's non-atomic update note), then creates or updates with the unchanged confirmation token. A slice-set publication works the same way as a single item.
- `/sai-explore` drops the publication approval question; it still asks whether to create or update the backlog.

The key's value is part of the proposal that each confirmation token binds, so a key that changes after a proposal was shown invalidates the token and nothing is published: the skill shows a new proposal. The question is asked anyway when someone else changed the issue (a stale baseline or divergent remote content renews the proposal), when you ask in the conversation to review before publishing (the setting stays unchanged), and for a pending retry whose remote content no longer matches the baseline. Confirmations outside publication approval, such as issue assignment at implementation start and every `safe-operations` confirmation, stay asked. The unattended publications of `/sai-plan`, `/sai-build`, and Direct Build, and `pr.publishAfterRun`, keep their behavior.

### Expert agent

`expert.explore`, `expert.plan`, `expert.build`, and `expert.deepReview` answer the expert agent question of the command each names: whether an `sai-expert-worker` takes the draft and finishes it within the approved scope, correcting the defects it finds (`sai/policies/expert.md`). Each key takes `no`, `auto`, or `ask`, and here `ask` is a real value, not the absence marker: `no` skips the checkpoint, `auto` runs it and settles the corrections without asking you, and `ask` runs it and asks you which corrections to keep: once in `/sai-plan`, once per stage in `/sai-build`, in both only when a disagreement is left after the last feedback round. An absent key keeps each command's question: `/sai-explore` asks its per-set mode question, which offers the same three answers, and `/sai-plan`, `/sai-build`, `/sai-direct-build`, `/sai-deep-review`, and the Direct Build route of `/sai-explore` ask the Start question.

- `expert.explore` applies once per crystallized set in `/sai-explore`: `no` skips the checkpoint, `auto` runs it and settles the findings without asking, and `ask` runs it and asks which corrections to keep only when at least one exists. None of the three settings opens the mode question. When the setting is absent or invalid, the per-set answer is not saved.
- `expert.deepReview` is read by `/sai-deep-review`, once at Start after its ownership check clears. `auto` and `ask` run the expert Assessment and the expert stage, `no` runs the coordinator's own Assessment, and an absent key asks at Start, in the same round as the audit selection. The `--expert` argument of the command replaces it. Under `--unattended` the command asks nothing, an absent key becomes `auto`, and `ask` is applied as `auto`.
- `expert.plan` is read by `/sai-plan`. The explore `Plan` hand-off runs no plan and asks nothing; it leaves the answer to the `/sai-plan` invocation in the other chat.
- `expert.build` is read by `/sai-build` and by `/sai-direct-build`. Direct Build runs its checkpoint at `step-6c`, after the backfill execution and before the archive preparation. All three values count there: `no` skips it, `auto` runs it and decides, and `ask` runs it and asks once, after the last feedback round, whether to keep the corrections. `/sai-direct-build` resolves the answer once at Start and keeps it in the conversation, and an absent, invalid, or unreadable setting reaches the Start question instead of resolving to `no`. `/sai-direct-build` also accepts `--expert [no|auto|ask]`, where a bare flag is `auto` and the argument wins over the setting. `/sai-build` resolves it inside its shared read-only inspection after ownership and continuity permit; `ask` is a resolved answer, a valid recorded answer is reused only for a same-run retry, and any unresolved answer joins the single Build answer round after the publication question. Without a native picker but with interactive chat, Build presents both outstanding questions as plain text and waits; when a required question cannot be asked at all, it stops before loading Implement rather than treating it as `no`.

An explicit `--expert` argument wins over the setting, and so does the answer a resumed run recorded. An invalid value is dropped with a warning naming the key and is treated as absent. Edit the four keys with the **Expert agent** section of the [post-setup menu](#post-setup-menu) or by hand.

### PR/MR language

`pr.language` selects the language that SAI uses for the title subject and the description of a PR/MR. The language in force for one publication is, in this order: a language you explicitly request for the PR/MR in the conversation with `/to-pr` (for that publication only; the setting stays unchanged), else `pr.language`, else English. The language you chat in and `explore.chatPublicLanguage` do not count as a request. `/sai-plan`, `/sai-build`, and `/sai-plan`, `/sai-build`, and `/sai-direct-build` publish without a conversation, so they use `pr.language` when it is set and English otherwise, and ask no language question.

- The `type(scope):` prefix of the title stays English so that changelog and release tooling keep parsing it. Only the subject follows the language, and the title rules (imperative, at most 70 characters, no trailing period) still apply. The description's section headings follow the language too.
- Machine-read content stays verbatim: closing keywords such as `Closes #473`, and the stored inherent-risk ratings block with its markers.
- On update, `/to-pr` drafts only its own content in the language; text it preserves stays as written.
- `pr.language` is not a destination field of `/to-pr`, so it never changes how the destination is resolved. `to-pr.js collect` returns the resolved value as `language`, with `English` for an absent or invalid key, and carries the settings `warnings`, which the skill and the unattended closing reports print, so an invalid value never falls back to English silently. A value that fails validation (empty, not a string, or `none`) is refused when you write it with the menu, and counts as absent when read. The value `English` behaves like an absent key.
- The setting does not change the language of commit messages, OpenSpec artifacts, or the change document, and `explore.readyToProposeLanguage` has no effect on the PR/MR.
- After a squash merge, the commit subject that the provider takes from the request title is in this language.

## Location

Every reader looks for `.sai/settings.jsonc` in the git top-level directory of the working directory, so a subdirectory works. In a linked worktree that has no file of its own, the readers use the main worktree's file and print a notice, because `.sai/` is often untracked; a worktree's own file wins. Outside a git repository only the working directory is read.

## Local overrides

`.sai/settings.local.jsonc` holds your personal values. The installer and the menu never create it and never edit any `.gitignore`; create the file by hand, and add it to your own `.gitignore` so that it is not committed.

- The file has the same format and the same ids as `.sai/settings.jsonc`.
- Readers merge the two files key by key: a key in the local file replaces the base value, even when its value equals the base value, and every other key keeps the base value. `"ask"` or an invalid value in the local file also replaces the base value and leaves the question normal, except in the `expert.*` keys, where `ask` is a value like `no` and `auto`.
- The local file is looked up in the same `.sai/` directory that supplies the base file, under the worktree rule above. With no base file, it is looked up in `.sai/` at the project root.
- An unknown id or an invalid value in the local file is handled as in the base file, with the warning naming `.sai/settings.local.jsonc`. A local file that cannot be parsed contributes nothing: its warning says that the local overrides are ignored and the base values apply, while an unparseable base file keeps its own warning that every setting asks its normal question.
- Every reader gets the merged value: the `get` command, the explore language gates, `/to-backlog`, `/from-backlog`, and `/to-pr`.

## Invalid input

- A file that cannot be parsed produces one warning naming the file and the parse error; every setting asks its normal question.
- An unknown setting id is ignored with a warning.
- A value outside its allowed set invalidates only that key, with a warning; the other keys still apply.
- A gate that cannot read a setting (an unreadable file, an invalid value, or an unavailable tool) treats it as absent, prints the warnings or one line naming the failure, and continues at the next level.

## Post-setup menu

Run `npx --allow-git=all github:mmadariaga/shared-ai setup`. When `setup` finishes in an interactive terminal, the `Post-setup customization:` menu lists these entries, in this order:

- **Model customization**: opens a submenu with `Customize models`, `Reset to default models`, `Save preset`, and `Load preset`; see [Model customization](models.md). When an action finishes or is cancelled, the menu returns to the main menu.
- **Language settings**: opens a submenu with `Ready to Propose language`, `Chat language`, and `PR/MR language`. Each row has a help line under it that states what the language governs and what it reads when absent (for example, `Chat language`: "Language of the messages SAI shows you. Absent: your own language."). The help lines are not selectable; the cursor skips them.
- **Backlog and PR settings**: opens a submenu with `Backlog provider`, `Pull requests provider`, `Auto-publish PR/MR`, `Publish without human review of the PR message`, and `Push after archiving`.
- **Expert agent**: opens a submenu with `Explore`, `Plan`, `Build`, and `Deep review`. Each row has a help line under it that states where the review runs and what happens when the key is absent (for example, `Plan`: "Independent review of the /sai-plan output. Absent: asks before running; skipped in unattended routes."). The help lines are not selectable; the cursor skips them.
- **Telemetry: on|off**: a value row that opens the `On`/`Off` picker and returns to the main menu with the new value.
- **Cache warming**: opens the [cache warming screen](#cache-warming-screen); leaving it returns to the main menu.
- **Exit**: closes the menu.

Each submenu row shows `<label>: <current value>`, and choosing a row opens that setting's value picker:

- **Ready to Propose language** (`explore.readyToProposeLanguage`): `ask`, `English`, or a language name you type.
- **Chat language** (`explore.chatPublicLanguage`): `follow my language`, `English`, or a language name you type. `follow my language` removes the key from the file that holds it.
- **PR/MR language** (`pr.language`): `English` or a language name you type. `English` removes the key from the file that holds it, because an absent key reads as `English`.
- **Backlog provider** (`backlog.provider`): `ask` or a provider id from the provider registries.
- **Pull requests provider** (`pr.provider`): `ask` or a provider id from the `/to-pr` registry.
- **Publish without human review of the PR message** (`publication.autoApprove`): `On` or `Off`; the row shows `on` or `off`, and an absent key shows `off`. `On` writes `true`. `Off` removes the key from `.sai/settings.jsonc`, because an absent key reads as `false`. When `.sai/settings.local.jsonc` holds the key, `Off` writes `false` there, so a `true` in the base file cannot apply.
- **Auto-publish PR/MR** (`pr.publishAfterRun`) and **Push after archiving** (`archive.pushAfterRun`): `ask`, `yes`, or `no`; an absent key shows `ask`. Choosing `ask` writes the string `"ask"`.
- **Explore**, **Plan**, **Build**, and **Deep review** (`expert.explore`, `expert.plan`, `expert.build`, `expert.deepReview`): each row shows the mode's behavior label: `No, never run it`, `Run it, then ask which corrections to keep`, or `Run it and apply corrections automatically`; an absent key shows `Ask me before running (default)`. The picker offers, in this order, `No, never run it`, `Ask me before running (default)`, `Run it, then ask which corrections to keep`, and `Run it and apply corrections automatically`. `Ask me before running (default)` removes the key from the file that holds it, and the three labels store `no`, `ask`, and `auto`. A stored invalid value shows `(invalid)`. Here `ask` is a real stored value, so choosing `Run it, then ask which corrections to keep` writes the string `"ask"`.
- **Telemetry** (`experimental.changeTelemetry`): `On` or `Off`; the row shows `on` or `off`, and an absent key shows `off`. `On` writes `true`. `Off` removes the key from `.sai/settings.jsonc`, because an absent key reads as `false`. When `.sai/settings.local.jsonc` holds the key, `Off` writes `false` there, so a `true` in the base file cannot apply.

Every value you choose is saved at once, so nothing is pending: after a choice in a submenu you stay in that submenu and its row shows the new value, **Back** or **Esc** in a submenu returns to the main menu with the cursor on that section, and Ctrl-C closes the menu and keeps every value already chosen. Leaving a picker with **Back** or **Esc**, or leaving the `Other language...` text empty, saves nothing. A save that fails (for example when the file cannot be written) shows the error, leaves the value as it was, and keeps you in the submenu.

`backlog.repository`, `backlog.project`, `backlog.organization`, and the other `pr.*` keys stay hand-edited; `pr.publishAfterRun` and `archive.pushAfterRun` are three-value rows of the Backlog and PR settings submenu (`ask`, `yes`, `no`; choosing `ask` writes `"ask"`). A typed language name is checked like the reader checks it, and an entry that is not accepted is asked again. The menu writes the canonical form (`English`, `None`).

Choosing `ask` writes the string `"ask"`, which keeps the normal question and keeps the key's comment in the file. A stored value outside its allowed set shows with the reader's warning when its submenu or picker opens, and you may replace it.

A key that `.sai/settings.local.jsonc` holds shows as an override: the base value struck through, then the local value, then the marker `(local)`. Without a TTY, or with `NO_COLOR` set, the strikethrough is dropped and the row reads `base -> local (local)`. The menu saves a key that the local file holds to the local file and leaves the base file unchanged. It saves every other key to the base file. It never creates the local file. Choosing `follow my language` for a key in the local file removes it there, so the base value applies again.

The files are edited in place: comments, other keys, and every byte outside the edited value stay as they were. The first save creates `.sai/settings.jsonc`. Choosing the value a key already holds touches nothing. A file that cannot be parsed, the local file included, is reported when its submenu or picker opens and is never rewritten. Without a TTY the menu is skipped.

## Reader

`sai/tools/project-settings.js` reads and validates both files and writes nothing. It has no dependencies. The screen writes through `bin/project-settings-writer.js`, which validates each value through the reader's catalogue and picks the target file per key.

```sh
node sai/tools/project-settings.js get backlog.provider --json --cwd <project-root>
```

It prints `{value, source, warnings}`, where `value` is the merged value, `source` is `setting` or `absent`, plus `notices` when it read the main worktree's file.
