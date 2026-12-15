# agent-self-warming Specification

## Purpose
TBD - created by archiving change subagent-cache-warming-core. Update Purpose after archive.

## Requirements

### Requirement: Single cache-warming policy

`sai/policies/cache-warming.md` SHALL be the single source of the rules an agent follows for cache warming: the warming switch, `begin`, the foreground arm check, arming, waking, the `max` window, the `warming: true|false` diagnostic, and the hand-off wait. `skills/sai-cache-warmer/wait.js` SHALL own the protocol mechanics: the chain, the timings, the foreground arm check, the owner lease and single live wait of a chain, and the window. The policy SHALL define no `warm-up` order and no "final response" classification. It SHALL NOT define when a worker or helper ends: disposing SHALL belong to `sai/policies/worker-lifecycle.md`, to which `cache-warming.md` SHALL point, and the `warming` diagnostic SHALL gate no stop. Its "Stop your own wait" SHALL end the session's own background wait and then dispose every worker and helper still alive under `worker-lifecycle.md`. Worker binding templates, budget helper skills on both harnesses, helper output contracts, and the coordinator cards that dispatch workers SHALL fetch or point to `cache-warming.md` rather than restate it. The user-invoked `/sai-cache-warmer` SHALL keep its own `prepare` and `wait` behavior.

#### Scenario: Binding template fetches the policy
- **WHEN** a Claude Code or opencode standalone worker binding template is rendered
- **THEN** it carries a `Warm and dispose` section that fetches `@sai/policies/cache-warming.md` and `@sai/policies/worker-lifecycle.md`, states that the coordinator ends every task message and continuation with the warming switch because it disposes the worker, points to the `Warming diagnostic` section, and states that the coordinator disposes the worker whatever the warming setting

#### Scenario: User-invoked warmer is unchanged
- **WHEN** a user runs `/sai-cache-warmer`
- **THEN** `wait.js` still accepts its `prepare` and `wait` subcommands with their existing behavior

#### Scenario: Stopping your own wait disposes live agents
- **WHEN** a session stops the wait it armed itself through "Stop your own wait"
- **THEN** it ends its background wait task and disposes every worker and helper still alive under `worker-lifecycle.md`, whatever their `warming` diagnostic

### Requirement: Arm after each response

An agent whose `begin` returned timings SHALL, before ending each turn with its response, run the foreground arm check `node "<wait-path>" arm --chain <chain>`, and SHALL launch one background wait without awaiting it only when the check prints `launch: true`: `node "<wait-path>" warm --chain <chain>`, through Claude Code `Bash` with `run_in_background: true` and the description `cache-warm`, or the opencode background shell, where `<wait-path>` is the installed `sai-cache-warmer/wait.js`. `warm` SHALL take no `--interval` or `--max`. The JSON forms of `warm` (`--input-file <path>` or stdin) SHALL stay accepted but SHALL NOT be prescribed. It SHALL arm after every response, a result, a question (`needs_input`), and a step report alike, until its dispatcher disposes it or its `max` window closes; a main session, which is never disposed, SHALL instead retire its chain at its command's terminal output (see the requirement "Main session retires its chain at terminal output") and SHALL NOT keep arming after it. When the check or the launch fails (no shell, a permission refusal, a missing script, or an earlier installed `wait.js` that does not know `begin` or `arm`), the agent SHALL stop warming without retrying, a subagent SHALL declare `warming: false` in that same message, and its task outcome and report SHALL NOT otherwise change. The same rule SHALL apply on Claude Code and opencode. A completed wait SHALL return `state_token`, the returned state encoded as one base64url token with no brace or quote, beside `status`, `waited_ms`, `state`, and `wake_local`, and a re-arm SHALL pass it unchanged as `--state <state_token>` with no other flag. A hand-off wait (see the requirement "Hand-off wait with a fixed deadline") is the exception for a main session: it arms only at the end of the hand-off close, not after later responses.

#### Scenario: Worker arms after its report
- **WHEN** a worker whose `begin` returned timings returns a step report, a `needs_input` question, or a terminal result
- **THEN** it runs the foreground arm check, launches the one background `warm --chain <chain>` that a `launch: true` answer allows, and ends the turn with its response unchanged except for its `warming: true` line

#### Scenario: No arm after a final response
- **WHEN** a `budget-executor` returns its result, or an agent whose `begin` returned `off` returns its final response
- **THEN** it launches no wait and ends the turn with the response unchanged

#### Scenario: Arming fails
- **WHEN** the arm check or the background wait cannot be run because of a missing script or a permission refusal
- **THEN** the agent stops warming without retrying, declares `warming: false` in that message, and its report is otherwise unchanged

#### Scenario: Re-arm with the state token
- **WHEN** a wait completes with `continue` and returns a `state_token`
- **THEN** the agent re-arms with `warm --state <state_token>` unchanged, typing no JSON, brace, or quote

#### Scenario: Malformed state token is rejected
- **WHEN** `warm --state` receives a value that does not decode to a state object
- **THEN** `wait.js` fails with exit 2 and an error that names `--state`, and arms no wait

#### Scenario: Main session after its terminal output
- **WHEN** a main session has retired its chain at its command's terminal output
- **THEN** it launches no further wait for that chain until a later command invocation runs `begin`

### Requirement: Wake performs no work

On a wake, an agent SHALL act on the wait result: on `continue` it SHALL re-arm at once with `warm --state <state_token>` carrying the returned token unchanged; on `finished` it SHALL arm nothing for that wait. A main session SHALL apply the continuation check on arm responses and normal warm results: it SHALL check the current conversation and active command contract for an unhandled user response or actionable authorized work, meaning work permitted now without another response, authorization, or result. It SHALL handle that response or continue that work before ending the turn, and, when the turn was opened only by its own wake (a `continue` or `finished` wake, a hand-off wait included) or by a subagent's wake acknowledgement and there is nothing to handle, SHALL print the main-session literal `➡️ Warming context cache up - <wake_local>.`, with the `wake_local` the wait result carries, as the only text of the turn; a result that carries no `wake_local`, such as one from an earlier installed `wait.js`, SHALL print the no-time form `➡️ Warming context cache up.` with no added call. When there is a response or work to handle, it SHALL handle it and print no literal. One exception to the literal: while the main session waits for the result of a worker, a turn opened only by its own wake with nothing else to handle SHALL run the one-shot `subagent-reports.js status` query for each waited-on worker and SHALL print the activity line of each, naming the worker role, in place of the main-session literal; that line SHALL stay unchanged and carry no time, and a report that the query lists as unreceived SHALL be received in the same turn. The reminder SHALL grant no permission and confirm no decision. The main session SHALL preserve legitimate waits and completed commands, invent no response, repeat no already-answered question, duplicate no running work, and reopen no completed command. A `finished` result SHALL end that wait, not necessarily the command's work; it SHALL NOT revive the finished wait or disturb a newer wait.

A subagent SHALL reply with the wake literal `warming context cache up` on `continue`, except that a worker whose last real message was a result (a message that carries the reference of a saved report) and that has received no real message since SHALL reply with that last message verbatim (the same reference and the same `warming:` line, and nothing else, with no literal added) instead of the wake literal; on `finished` it SHALL reply with the wake literal and arm nothing, because `finished` also returns when a newer wait superseded the earlier one and the cache is still warm. The repeat SHALL compose nothing new, SHALL NOT be a new real message, and SHALL restart no window. Once the dispatcher sends the worker a real message, the worker's wakes SHALL reply with the wake literal again. `wait.js` SHALL resolve the timings again from the identity in the chain record at every wake: when the setting turned `off`, the wait SHALL return `finished`, and a new `interval` SHALL apply from that wait, with no agent restart. A subagent whose latest real message carried no warming switch SHALL arm nothing after it. A subagent wake SHALL run no tool other than the re-arm, send no report, emit no stage or progress event, and write nothing. A message that is exactly `dispose` SHALL be answered with the stop literal `cache warming stopped`, and from then on the agent SHALL answer every wake with the stop literal and arm nothing. A hand-off wait whose timings came from the user's answers (see the requirement "Hand-off wait with a fixed deadline") keeps those timings at every wake instead of resolving the setting. These rules SHALL apply to Claude Code and opencode alike.

#### Scenario: Continue wake re-arms
- **WHEN** a wait completes with status `continue` and the agent has no unconfirmed result to repeat or main-session response or authorized work to handle
- **THEN** the agent re-arms with the unchanged state token; a subagent replies only the wake literal `warming context cache up`, and a main session prints only the main-session literal `➡️ Warming context cache up - <wake_local>.`, or its no-time form when the result carries none, or the activity lines of `subagent-reports.js status` while it waits for a worker

#### Scenario: Dispose message ends warming
- **WHEN** an agent receives the message `dispose`
- **THEN** it replies with the stop literal `cache warming stopped`, arms no further wait, and answers each later wake of a wait it armed with the stop literal alone

#### Scenario: Setting turned off while warming
- **WHEN** the `warming` setting turns the agent off while its wait is armed and the agent re-arms after a wake
- **THEN** the re-armed wait returns `finished` and the agent arms nothing for it; a subagent replies with the wake literal, while a main session checks for a response or actionable authorized work and prints the main-session literal only when there is nothing to handle

#### Scenario: Worker repeats an unconfirmed result on a wake
- **WHEN** a worker whose last real message carried a report reference has received no real message since and a wait completes with status `continue`
- **THEN** the worker re-arms and replies with that last message verbatim instead of the wake literal, with no literal added

#### Scenario: A real message ends the repeat
- **WHEN** the dispatcher has sent the worker a real message after the worker's last result and a wait completes with status `continue`
- **THEN** the worker re-arms and replies only the wake literal

#### Scenario: User response arrives with a notification
- **WHEN** a user response and a warming notification are available together to the main session
- **THEN** the main session handles the actual response under the active command contract and prints no main-session literal, and the notification supplies no decision

#### Scenario: Authorized work remains actionable
- **WHEN** the main session receives an arm response or normal warm result and its current command permits pending work now without another response, authorization, or result
- **THEN** it continues that work before ending the turn without treating the reminder as new permission

#### Scenario: Legitimate waiting remains waiting
- **WHEN** the main session is waiting for the user, a tool, or a worker
- **THEN** it preserves that wait, invents no response, repeats no already-answered question, and duplicates no running work

#### Scenario: Notification after command completion
- **WHEN** a warming notification reaches the main session after its command completed
- **THEN** it preserves completion, reopens no command, and repeats no completed action

#### Scenario: Finished wait with unfinished command
- **WHEN** a main-session wait returns `finished` while a user response or actionable authorized command work remains
- **THEN** the main session handles that response or work without rearming the finished wait, and a superseded wait's result does not end a newer live wait

#### Scenario: Superseded wait wakes a subagent
- **WHEN** a subagent's wait returns `finished` because a newer wait of its chain superseded it
- **THEN** the subagent replies with the wake literal `warming context cache up` and arms nothing for that wait

#### Scenario: Turn opened only by warming in the main session
- **WHEN** a main-session turn is opened only by its own wake or by a subagent's wake acknowledgement, the continuation check finds nothing to handle, and the session waits for no worker
- **THEN** the main session prints exactly `➡️ Warming context cache up - <wake_local>.` with the time its wait result carries, or the no-time form `➡️ Warming context cache up.` when the result carries none, as the only text of the turn

#### Scenario: Coordinator wake during a worker wait
- **WHEN** a coordinator's own cache-warm wake opens a turn while it waits for a worker and there is nothing else to handle
- **THEN** it runs `subagent-reports.js status` for that worker and prints its activity line, which names the worker role and carries no time, in place of `➡️ Warming context cache up - <wake_local>.`

### Requirement: Bounded warming window

The `warm` subcommand of `wait.js` SHALL wait with the timings in minutes resolved from the chain record, with no target time and no closing margin, and timings that are non-positive or whose `max` is below `interval` SHALL be rejected. Each `warm --chain` SHALL open a window that closes `max` minutes after that arm. A live wait SHALL sleep in short chunks and, after each chunk, renew its owner lease and re-read the chain's generation and closing instant, so it picks up a window the arm check extended and retires within one chunk when it loses ownership. A re-arm after a wake SHALL pass the returned state back unchanged and SHALL keep the closing instant, while a freshly resolved `interval` applies without moving it. Each real task or continuation SHALL start a new window, and a real message that arrives while a wait is armed SHALL be handled as normal work, after which the agent arms again through the arm check; the earlier wait is superseded and retires within one chunk. An agent that is never disposed SHALL stop arming once `max` minutes have passed since its last real message. A chain whose record holds a fixed deadline (see the requirement "Hand-off wait with a fixed deadline") is the exception: every `warm --chain` on it SHALL supersede the earlier wait and keep the window's closing instant at the stored deadline, and an arm at or after the deadline SHALL return `finished` with `waited_ms` 0 and open no new generation.

#### Scenario: Window closes after max
- **WHEN** `max` minutes have passed since the agent's last real task or continuation
- **THEN** the next wake returns `finished` and the agent arms nothing

#### Scenario: Re-arm with a new interval keeps the closing instant
- **WHEN** the setting's `interval` changes while an agent warms and the agent re-arms after a wake
- **THEN** the wait uses the new interval and the window still closes at the original instant

#### Scenario: Arm on a chain with a fixed deadline
- **WHEN** `warm --chain <chain>` runs again on a chain whose record holds a fixed deadline that has not passed
- **THEN** the earlier wait is superseded and the new wait closes at the stored deadline, not `max` minutes after this arm

#### Scenario: Arm after the fixed deadline
- **WHEN** `warm --chain <chain>` runs at or after the chain's fixed deadline
- **THEN** it returns `finished` with `waited_ms` 0 and the chain's generation does not change

#### Scenario: Arm check extends the live window
- **WHEN** the arm check reuses a live wait
- **THEN** it moves the closing instant to now plus `max`, and the live wait picks up that instant within one chunk

### Requirement: Explorer shell grant for the wait

The explorer's shell restriction SHALL allow, besides `git grep`, `codegraph explore`, and the fetch tool of the fetch skill run in the form its `SKILL.md` gives, only the three `wait.js` commands that `cache-warming.md` defines, the foreground `begin`, the foreground arm check, and the background `warm`, and the installed `research` and `coordinator` capability profiles SHALL grant `node {skills}/sai-cache-warmer/wait.js *`.

#### Scenario: Explorer arms its wait
- **WHEN** an explorer whose task message ends with the warming switch ends its response
- **THEN** its shell restriction permits the foreground `wait.js begin`, the foreground `wait.js arm`, and the background `wait.js warm`

### Requirement: Single live wait chain per agent

Each agent SHALL own one chain of waits. `begin` SHALL return the chain id, and `wait.js` SHALL offer no separate `chain` subcommand. `warm` SHALL require `--chain <id>` or `--state <token>`: a `warm` with neither, in the argv form or the JSON forms, SHALL exit 2 as a usage error and arm nothing; `--chain` together with `--state` SHALL be a usage error; a chain with no `begin` record SHALL be rejected as a usage error; and a `warm` with no arguments and no input SHALL fail after a short grace period instead of hanging. The chain record SHALL hold the generation, the owner token of the wait that currently owns the chain, that owner's lease with its last renewal instant, and the waiting window. Each `warm --chain` SHALL take ownership under an exclusive lock on the record: it SHALL store a new random owner token, bump the generation, and start its interval only after the previous owner released its lease or the lease went stale. A live wait SHALL renew its lease every few seconds; a lease that stopped renewing for a fixed small multiple of the renewal period SHALL count as stale. A wait that no longer owns the chain — its generation is no longer current, its owner token differs, its lease cannot be renewed, or a cutoff mark is newer than its arm instant — SHALL return `finished` within one chunk and clear its lease. No PID SHALL be stored and no process SHALL be killed. One agent's arm SHALL NOT supersede another agent's chain. `wait.js` SHALL reject a chain id that is not 16 lowercase hexadecimal characters. It SHALL keep a chain record when that chain's window closes or its setting turns off, so the same agent can arm again with the same chain while the generation keeps counting up; it SHALL refresh the record's modification time at every `begin`, arm, and wake; and it SHALL prune records whose modification time is older than 24 hours, so the prune never reaches a chain that still arms, whatever `max` is. A lock file older than its staleness bound SHALL be removed, so a crashed writer never blocks the chain. The mechanism SHALL be identical on Claude Code and opencode.

#### Scenario: A real message supersedes the earlier wait
- **WHEN** an agent arms again with `warm --chain <chain>` after a real message while an earlier wait of its chain is armed
- **THEN** the earlier wait returns `finished` within one chunk and only the newest generation stays live

#### Scenario: Chains of different agents are independent
- **WHEN** two agents warming in parallel each arm with their own chain id
- **THEN** neither arm supersedes the other agent's wait

#### Scenario: Chain id request
- **WHEN** an agent runs `begin` and the warming is on
- **THEN** `begin` prints a chain id of 16 lowercase hexadecimal characters, which the agent passes with every later `warm --chain`

#### Scenario: Path-like chain id
- **WHEN** a `warm` call carries a chain id that is not 16 lowercase hexadecimal characters
- **THEN** `wait.js` rejects it with exit 2 and writes no chain record

#### Scenario: Warm without a chain
- **WHEN** `warm` runs with neither `--chain` nor `--state`, in the argv form or a JSON form
- **THEN** it exits 2 as a usage error and arms nothing

#### Scenario: Reused agent warms again after its window closed
- **WHEN** an agent's window closed and a later real message reaches the same agent
- **THEN** its chain record still exists and the agent arms again with the same chain id

#### Scenario: Live chain survives the age prune
- **WHEN** a chain keeps arming or waking for longer than 24 hours since its `begin`
- **THEN** each arm and wake refreshes its record, and the prune does not remove it

#### Scenario: Concurrent arms leave exactly one owner
- **WHEN** two `warm --chain` calls run at the same time on one chain
- **THEN** exactly one owns the chain with the later generation and the other returns `finished`

#### Scenario: A wait that loses ownership retires within one chunk
- **WHEN** a later arm takes the chain while an earlier wait sleeps
- **THEN** the earlier wait returns `finished` within one chunk

#### Scenario: A stale lease is replaced
- **WHEN** a wait crashed or was suspended and its lease is stale
- **THEN** the next arm check launches a new wait, and the old process exits with `finished` when it resumes

#### Scenario: A warm without an arm check takes ownership
- **WHEN** `warm --chain <chain>` runs without a preceding arm check
- **THEN** it takes ownership and the previous wait retires within one chunk

#### Scenario: A stale lock does not block the chain
- **WHEN** the chain record's lock file is older than its staleness bound
- **THEN** the next operation removes the lock and continues

### Requirement: Warming cutoff ends earlier chains

On every wake, `wait.js` SHALL read the cutoff mark `warming-cutoff.json` under the harness's SAI temp root, and a wait armed before the recorded cutoff instant SHALL return `finished`, whatever its agent. Waits armed after the cutoff SHALL follow the timings then in force. Because the mark lives in the harness's SAI temp root, it SHALL also end the chains of sessions in other projects on the same harness, which resume cold at their next real message.

#### Scenario: Wait armed before the cutoff
- **WHEN** a wait completes and the cutoff mark is newer than its arm instant
- **THEN** it returns `finished` and the agent arms nothing

#### Scenario: Wait armed after the cutoff
- **WHEN** a wait was armed after the cutoff mark was written
- **THEN** it follows its own window and timings

### Requirement: Wake acknowledgement is not a result

A dispatcher SHALL treat a subagent message that is the wake literal `warming context cache up`, the stop literal `cache warming stopped`, or the legacy alias `ok`, compared by normalized recognition (ignoring letter case, surrounding whitespace, and one trailing period), as the reply of a wake or of a `dispose`: it SHALL NOT process it as a report or a step result, SHALL spend no attempt on it, SHALL send no continuation, and SHALL keep waiting for the real result of the task. The acknowledgement SHALL NOT be a real message and SHALL carry no warming field. The stop literal SHALL NOT decide whether an agent has ended; only the stop call of `sai/policies/worker-lifecycle.md` SHALL. Any other text, such as a translation, a paraphrase, or a literal with words added, SHALL NOT be an acknowledgement and SHALL NOT be a result either: the dispatcher SHALL handle it as a reply without a reference under `sai/policies/worker-report-transport.md` § Undelivered reports. Recognition SHALL be an instruction rule for the dispatcher, and no tool SHALL parse the literals. `sai/policies/cache-warming.md` SHALL define this rule for Claude Code and opencode alike.

#### Scenario: Worker replies ok on a wake
- **WHEN** a coordinator waiting for a worker's result receives the message `ok` from a worker of an earlier install
- **THEN** it treats `ok` as the legacy alias, records no result and no attempt, and keeps waiting for the real result

#### Scenario: Worker replies with the wake literal
- **WHEN** a coordinator waiting for a worker's result receives exactly `warming context cache up`
- **THEN** it records no result and no attempt, sends no continuation, and keeps waiting for the real result

#### Scenario: Stop literal after a dispose
- **WHEN** a coordinator receives exactly `cache warming stopped` from a worker
- **THEN** it handles the message like the wake literal, and only the stop call decides whether the worker has ended

#### Scenario: Normalized literal
- **WHEN** a worker replies `Warming context cache up.` with surrounding whitespace
- **THEN** normalized recognition treats it as the wake literal

#### Scenario: Translated literal is not an acknowledgement
- **WHEN** a worker replies with a translation or a paraphrase of a literal, or a literal with words added
- **THEN** the coordinator treats it neither as an acknowledgement nor as a result, and runs the immediate scan of the worker's report directory for a reply without a reference

### Requirement: Hand-off wait with a fixed deadline

`sai/policies/cache-warming.md` SHALL define a hand-off wait for a command that sends the user to another chat and waits for the user's return: an ordinary `wait.js` chain of the main session whose window is a fixed deadline that `wait.js` owns. The command SHALL settle the timings (from the `warming` setting for the `agent` role, or from the user's answers to its question) and SHALL pass them explicitly as `begin --role agent --provider <provider> [--model <model>] --harness <claude|opencode> --interval <interval> --max <max> --fixed-deadline`. `begin` SHALL read `--interval` and `--max` with the same duration parser that `wait.js` uses for its other intervals (`intervalMilliseconds`), so each value SHALL be a positive number with an optional unit `s`, `sec`, `m`, `min`, `h`, or `hr`, a value with no unit counting in minutes (`20`, `30 min`, `4h`), and a compound such as `1h30` SHALL be refused; `begin` SHALL reject `--interval` and `--max` as a usage error unless both are given in an accepted form with `max` at least `interval`, and the usage message SHALL name the accepted forms. The chain record SHALL then hold the deadline, `max` minutes after that `begin`, and no arm or wake SHALL move it. The command SHALL run the foreground arm check and launch `warm --chain <chain>` only when it prints `launch: true`, only at the end of the hand-off close; the check SHALL reuse a live wait and never move the deadline, and after the deadline it SHALL launch nothing. A real message other than the event the command waits for SHALL re-arm nothing. The main session SHALL apply the continuation check on arm and wake responses, handling actual user responses under the active command contract while preserving the wait when the required human action has not arrived. A notification SHALL NOT supply that action, such as `next-slice`. While still waiting, a `continue` wake SHALL re-arm with `--state <state_token>` carrying the returned token unchanged and the main session SHALL print the main-session literal `➡️ Warming context cache up.` when there is nothing else to handle, and the command SHALL replace the task id it holds with the new background task's id while the chain stays the same. The timings SHALL stay as passed to `begin` at every wake. At the deadline the wait SHALL return `finished` and nothing SHALL be armed; the main session SHALL apply the continuation check and print the main-session literal `➡️ Warming context cache up.` when there is nothing to handle. The task id, chain, and answers SHALL live in the conversation only, never in the `sai-state` store or a repository file. The rule SHALL be the same on Claude Code and opencode.

#### Scenario: Wake with user-supplied timings
- **WHEN** a hand-off wait whose timings came from the user's answers wakes with `continue` while the required human action has not arrived
- **THEN** the command re-arms with `--state <state_token>` unchanged and no other flag, the wait keeps the timings passed to `begin`, and the command records the new task id

#### Scenario: Deadline reached
- **WHEN** the hand-off wait reaches its deadline
- **THEN** the wait returns `finished`, nothing is armed, and the command applies the continuation check and prints the main-session literal `➡️ Warming context cache up.` when there is nothing to handle

#### Scenario: Timings from the setting
- **WHEN** the hand-off timings come from the `warming` setting for the `agent` role
- **THEN** the command passes that `interval` and `max` to `begin` with `--fixed-deadline`, and a later wake keeps them without resolving the setting again

#### Scenario: Picker forms accepted by begin
- **WHEN** `begin --role agent` runs with `--interval "30 min"` and `--max 4h`, or with `--interval 20` and `--max "20 min"`, and `--fixed-deadline`
- **THEN** it stores a 30-minute interval and a 240-minute deadline, or a 20-minute interval and a 20-minute deadline, and returns a chain

#### Scenario: Compound duration refused by begin
- **WHEN** `begin --role agent` runs with `--max 1h30`
- **THEN** it fails as a usage error that names the accepted forms and writes no chain record

#### Scenario: Hand-off close runs the arm check
- **WHEN** the hand-off close arms its fixed-deadline wait
- **THEN** it runs the foreground arm check first and launches `warm --chain <chain>` only when the check prints `launch: true`, holding the task id only when a wait launched

#### Scenario: Warming notification does not supply the human action
- **WHEN** a hand-off arm response or wake arrives without the user action the command requires
- **THEN** the command does not invent `next-slice` or advance on the notification, preserves the fixed deadline, and rearms only under the existing hand-off rules

### Requirement: Stopping an ended wait is harmless

"Stop your own wait" in `sai/policies/cache-warming.md` SHALL apply to the hand-off wait as well as the benchmark measurement, and a stop that finds the background task already ended SHALL be harmless and SHALL spend no attempt.

#### Scenario: Stop after the deadline
- **WHEN** a command stops its hand-off wait after the wait already ended
- **THEN** the stop finds nothing to end, reports no failure, and spends no attempt

### Requirement: Foreground begin resolves the timings

`wait.js begin` SHALL run in the foreground in the first response of an agent that received the warming switch, and of a main session that runs a command, before its first arm. A subagent SHALL call `begin --agent <agent> --harness <claude|opencode>`, and `begin` SHALL read the provider and model from the `model` frontmatter of the installed agent file, searching the project-local agents folder, then the install root, then the user-global folder: on Claude Code the provider is `anthropic` and the model is the value as written; on opencode the value is `<provider>/<model>`. A main session SHALL call `begin --role agent --provider <provider> [--model <model>] --harness <claude|opencode>`. `begin` SHALL resolve the timings from the `warming` setting through `sai/tools/project-settings.js` and the SAI temp root through `sai/tools/temp-root.js`, store the agent's identity in its chain record, and print `{"chain": "<id>", "warming": {"interval", "max"}}`. When the setting has no entry for the agent or turns it off, `begin` SHALL print `{"chain": null, "warming": "off"}` and write no chain record, and the agent SHALL arm nothing for the session. `begin` SHALL reject `--agent` combined with `--role`, `--provider`, `--model`, `--interval`, or `--max`, and a harness other than `claude` or `opencode`, as a usage error with exit 2. `begin` SHALL accept the valueless switch `--fixed-deadline` for a main session only: it SHALL reject the switch as a usage error with exit 2 when `--interval` and `--max` are not both given or when `--agent` is given, and with the switch it SHALL store in the chain record a deadline `max` minutes after that `begin`. An ordinary `begin` of a chain that holds a live wait SHALL keep that wait's owner lease, interval, max, and closing instant, so the next arm check reuses the running wait; a `begin` with `--fixed-deadline` SHALL clear them and set the new deadline. A later `begin` of the same chain without the switch SHALL rewrite the record with no deadline. When the SAI temp root cannot be resolved (on Linux, a missing harness root, which SAI never creates), `begin` SHALL fail in the foreground with a non-zero exit and a message; the agent SHALL print one line naming that message, arm nothing, and finish its task unchanged. A main session's chain SHALL be derived from the harness session identifier (`CLAUDE_CODE_SESSION_ID` on Claude Code, `OPENCODE_SESSION_ID` on opencode, or an explicit `--session <id>`), so a later `begin` in the same chat returns the chain that chat already owns. A main-session `begin`, the hand-off `begin` included, that receives no session identifier SHALL fail as a usage error with a non-zero exit and a message that names the missing variable and states that nothing was armed, SHALL write no chain record, and SHALL NOT open a new chain, because a new chain for each call would allow two live waits of one main session; the session SHALL then run without warming, under the same one-line rule as any other failed `begin`. A subagent `begin` (`--agent`) SHALL need no session identifier and SHALL behave as before.

#### Scenario: Setting off
- **WHEN** `begin` runs and the `warming` setting has no entry for the agent, or turns it off
- **THEN** it prints `{"chain": null, "warming": "off"}`, writes no chain record, and the agent starts no background process

#### Scenario: Missing Linux harness root
- **WHEN** `begin` runs on Linux with warming on and the harness root does not exist
- **THEN** `begin` exits non-zero in the foreground, the agent prints a one-line notice, arms nothing, and finishes its task unchanged

#### Scenario: Subagent reads its installed agent file
- **WHEN** a subagent runs `begin --agent budget-explorer --harness claude`
- **THEN** the timings are resolved for provider `anthropic`, the model of the installed `budget-explorer.md`, and the `subagent` role

#### Scenario: Later invocation in the same chat
- **WHEN** a second command invocation in the same chat runs `begin --role agent`
- **THEN** it returns the chain the chat already owns, so at most one wait of the main session is live

#### Scenario: Subagent flags mixed with main-session flags
- **WHEN** `begin` receives `--agent` together with `--provider`
- **THEN** it exits 2 and writes no chain record

#### Scenario: Fixed deadline without explicit timings
- **WHEN** `begin --role agent` receives `--fixed-deadline` without both `--interval` and `--max`, or `begin --agent` receives `--fixed-deadline`
- **THEN** it exits 2 as a usage error

#### Scenario: Fixed deadline stored by begin
- **WHEN** `begin --role agent` runs with `--interval`, `--max`, and `--fixed-deadline`
- **THEN** the chain record holds a deadline `max` minutes after that `begin`, and a later `begin` of the same chain without the switch removes it

#### Scenario: Main session without a session id
- **WHEN** `begin --role agent --harness claude` runs with no `--session` and no `CLAUDE_CODE_SESSION_ID`, or `begin --role agent --harness opencode` runs with no `--session` and no `OPENCODE_SESSION_ID`
- **THEN** it fails as a usage error naming that variable, writes no chain record, and the session prints one line and arms nothing

#### Scenario: Subagent without a session id
- **WHEN** `begin --agent <agent>` runs with no harness session identifier
- **THEN** it resolves the timings and returns a chain as before

#### Scenario: Ordinary begin keeps the live wait
- **WHEN** an ordinary `begin` runs on a chain that already holds a live wait with its owner lease and window
- **THEN** the record keeps that lease, interval, max, and closing instant, and the next arm check reuses the running wait

#### Scenario: Fixed-deadline begin clears the live wait
- **WHEN** `begin` runs with `--interval`, `--max`, and `--fixed-deadline` on a chain that holds a live wait
- **THEN** the record clears the owner lease and window and sets the new deadline, so the next arm check launches a new wait

### Requirement: Dispatcher sends the warming switch

A dispatcher that disposes an agent SHALL end the task message and every continuation to it with the line `Warming: on, agent {agent}. Fetch @sai/policies/cache-warming.md and follow it as a subagent.`, naming the agent's installed name and carrying no timings. Workers and `budget-explorer` SHALL receive it, and a `budget-subagent` SHALL receive it only on a continuation that a card sends, because its one-shot task message is followed by its dispose. `budget-executor` SHALL never receive it and SHALL never arm. An opencode-routed agent (`sai/policies/opencode-dispatch.md`) SHALL never receive it and SHALL declare `warming: false`. A Claude-routed worker (`sai/policies/claude-dispatch.md`) SHALL never receive it and SHALL declare `warming: false`, because it runs from the Claude Code install and arms no opencode wait. A one-shot helper task and every message of a dispatcher that cannot dispose (a worker that dispatches its own helpers) SHALL carry no switch, so only an agent that disposes another one enables its warming. A message that carries no switch SHALL arm nothing for a subagent and SHALL supersede nothing: an earlier wait of that subagent's chain SHALL keep re-arming at each wake until its window closes or the agent is disposed. The dispatcher SHALL resolve no timings and SHALL keep no state about the agent's warming, except that on opencode it SHALL keep the `warming:` line of each worker's last real message with that worker's handle, which decides only whether a `none` shell listing at dispose still needs the `dispose` message.

#### Scenario: Worker continuation carries the switch

- **WHEN** a coordinator continues a worker it will dispose that is not opencode-routed or Claude-routed
- **THEN** the continuation ends with the warming switch naming the worker's installed agent and carries no interval or max

#### Scenario: Worker creation message carries the switch

- **WHEN** a coordinator creates a worker it will dispose that is not opencode-routed or Claude-routed, with its first task in the creation message
- **THEN** that creation message ends with the warming switch, because no ready-only message precedes the task

#### Scenario: Executor never receives the switch

- **WHEN** a coordinator sends a task to a `budget-executor`
- **THEN** the task message carries no warming switch and the executor arms nothing

#### Scenario: Helper of a worker

- **WHEN** a worker that cannot dispose dispatches its own helper
- **THEN** it sends no warming switch, so the helper never arms

#### Scenario: Message without a switch to a warming subagent

- **WHEN** a subagent whose wait is armed receives a real message that carries no switch
- **THEN** it arms nothing new, and its earlier wait keeps re-arming at each wake until its window closes or it is disposed

#### Scenario: opencode-routed agent receives no switch

- **WHEN** a coordinator sends a task message or continuation to an opencode-routed agent
- **THEN** the message carries no warming switch and the agent's messages declare `warming: false`

#### Scenario: Claude-routed worker receives no switch

- **WHEN** a coordinator sends a task message or continuation to a Claude-routed worker
- **THEN** the message carries no warming switch and the worker's messages declare `warming: false`

### Requirement: Foreground arm check decides whether to launch

After each response, an agent whose `begin` returned timings SHALL run `node "<wait-path>" arm --chain <chain>` in the foreground before ending the turn. The check SHALL print one JSON decision containing `launch: true|false` and the textual `reminder`, and the agent SHALL launch one background `warm --chain <chain>` only when `launch` is `true`. An `arm` without `--chain` SHALL exit 2 as a usage error and launch nothing. The agent SHALL NOT decide itself, and both harnesses SHALL follow the same rule. The main session SHALL apply the continuation check before ending its turn.

#### Scenario: Launch answer starts one wait
- **WHEN** the arm check prints JSON containing `launch: true` and the reminder
- **THEN** the agent launches one background `warm --chain <chain>` and ends the turn with its response after any applicable main-session continuation work

#### Scenario: No-launch answer starts nothing
- **WHEN** the arm check prints JSON containing `launch: false` and the reminder
- **THEN** the agent launches no wait and ends the turn with its response after any applicable main-session continuation work

#### Scenario: Arm without a chain
- **WHEN** `arm` runs without `--chain`
- **THEN** it exits 2 as a usage error and arms nothing

### Requirement: Arm check reuse and replacement rules

The arm check SHALL reuse a live wait with a fresh owner lease, the resolved interval and max, and an arm instant not earlier than the cutoff mark; it SHALL extend that wait's window to `now` plus `max` and print `launch: false`. Otherwise, with warming on, it SHALL print `launch: true`. A fixed-deadline chain SHALL reuse its wait and never move the deadline, printing `launch: false` after it; warming off SHALL print `launch: false`. Each decision SHALL also include the same textual reminder without changing these rules.

#### Scenario: A live valid wait is reused
- **WHEN** the arm check finds a live wait with a fresh lease, the same interval and max, and no newer cutoff mark
- **THEN** it extends the wait's window to now plus max and prints JSON containing `launch: false` and the reminder

#### Scenario: Changed timings launch a new wait
- **WHEN** the resolved interval or max differs from the live wait's
- **THEN** the arm check prints JSON containing `launch: true` and the reminder, and the agent launches a new wait

#### Scenario: Stale lease launches a new wait
- **WHEN** the live wait's lease is older than the staleness bound
- **THEN** the arm check prints JSON containing `launch: true` and the reminder

#### Scenario: Cutoff mark launches a new wait
- **WHEN** the cutoff mark is newer than the live wait's arm instant
- **THEN** the arm check prints JSON containing `launch: true` and the reminder

#### Scenario: Warming off launches nothing
- **WHEN** the warming setting resolves to off for the agent
- **THEN** the arm check prints JSON containing `launch: false` and the reminder

#### Scenario: Fixed deadline is reused and never moved
- **WHEN** the arm check runs on a fixed-deadline chain before its deadline
- **THEN** it reuses the live wait, keeps the deadline, and prints JSON containing `launch: false` and the reminder; at or after the deadline it prints the same decision without launching

### Requirement: Self-contained continuation reminder in warming responses

On Claude Code and opencode, `wait.js` SHALL add one textual `reminder` to every successful `arm` response and normal `warm` result, preserving existing fields. The reminder SHALL name the reply literals of `sai/policies/cache-warming.md`: the main-session literal, which is the template `➡️ Warming context cache up - HH:mm.` with the `HH:mm` slot filled from the result's `wake_local` and its no-time form `➡️ Warming context cache up.`, when nothing is left to handle, and the wake literal and the stop literal for a subagent, so each wake delivers the exact text at the moment the agent replies. No other `wait.js` behavior SHALL change. The reminder SHALL have one definition reused across those outputs and SHALL NOT enter chain records, `state`, or `state_token`. `begin`, independent `prepare` and `wait`, and usage errors SHALL keep their existing behavior.

#### Scenario: Both arm decisions carry the reminder
- **WHEN** the arm check returns either `launch: true` or `launch: false`
- **THEN** its JSON includes `reminder` with the exact text: "If you are the main session, check for an unhandled user response or actionable authorized work. Handle it before ending the turn; otherwise preserve the current wait or completed state, and when nothing is left to handle reply with exactly `➡️ Warming context cache up - HH:mm.`, with the `wake_local` of the result in place of `HH:mm`, or with exactly `➡️ Warming context cache up.` when the result carries no `wake_local`. If you are a subagent, follow your existing warming protocol: reply to a wake with exactly `warming context cache up`, and to `dispose` and every wake after it with exactly `cache warming stopped`."

#### Scenario: Both warm statuses carry the reminder
- **WHEN** a normal `warm` result returns `continue` or `finished`, from a chain or returned state
- **THEN** its JSON includes the same reminder while preserving the status, waited time, state, state-token meaning, and `wake_local`, including when warming is off, a deadline expires, or a wait is superseded

#### Scenario: Reminder is output only
- **WHEN** a reminder-bearing result is returned and its state token is decoded
- **THEN** neither the state nor the token's decoded state nor the persisted chain record includes the reminder or `wake_local`, and no next-action pointer is stored

#### Scenario: Coverage does not claim model compliance
- **WHEN** regression tests exercise reminder output and E1–E7 continuation scenarios
- **THEN** they check output fields, CLI transport, state isolation, and instruction coverage while distinguishing those checks from observing model compliance

### Requirement: Closed chain never warms again

`skills/sai-cache-warmer/wait.js` SHALL provide a `close --chain <id>` verb, exported as `closeChain`, that writes a `closed_ms` marker into the chain record under the chain's lock and prints one JSON object `{status}`. The status SHALL be `closed` when it wrote the marker, `already-closed` when the record already carried it, `absent` when no chain record exists, and `refused` when the record's `identity.role` is `agent`, the role a main session's `begin` records. The verb SHALL be idempotent, SHALL exit 1 only for `refused`, and SHALL exit 2 with a usage error when `--chain` is missing.

`wait.js` SHALL check the closed marker before any lease, timing, window, or cutoff rule. For a closed chain the arm check SHALL print `launch: false`, `warm --chain` and `warm --state` SHALL return `finished`, a wake SHALL not keep ownership, and the lease renewal of a wait already in flight SHALL fail, so that wait returns `finished` at its next renewal. These decisions SHALL hold even while the lease of a killed wait still looks live and even when the chain's window has not ended. The window, lease, timings, and cutoff rules SHALL stay unchanged for a chain that is not closed. `wait.js` SHALL export `decodeStateToken`, the decoder its `--state` parse uses, which returns `null` for a token that is not the encoding of a state object.

On Claude Code no chain SHALL be closed: `TaskStop` ends the agent and its wait together.

#### Scenario: Close a subagent chain
- **WHEN** `wait.js close --chain <id>` runs for a subagent chain that is not closed
- **THEN** it writes `closed_ms` into the record and prints `closed`

#### Scenario: Close is idempotent
- **WHEN** `close` runs again for the same chain
- **THEN** it prints `already-closed` and changes nothing

#### Scenario: Close of a missing chain
- **WHEN** `close` runs for a chain id that has no record
- **THEN** it prints `absent`

#### Scenario: Main-session chain is never closed
- **WHEN** `close` runs for a chain whose `identity.role` is `agent`
- **THEN** it prints `refused`, exits 1, and leaves the chain open, so a later command in the same chat keeps warming

#### Scenario: Arm check on a closed chain
- **WHEN** the arm check runs for a closed chain whose last wait still has a live lease
- **THEN** it prints `launch: false`

#### Scenario: Warm on a closed chain
- **WHEN** `warm --chain` or `warm --state` runs for a closed chain inside its window
- **THEN** it returns `finished` and waits for nothing

#### Scenario: Wait in flight when the chain closes
- **WHEN** a chain closes while one of its waits is running
- **THEN** that wait's next lease renewal fails and the wait returns `finished`

### Requirement: Error wake is treated as a dispose

`sai/policies/cache-warming.md` § Wake SHALL state that a wake that is not the JSON `wait.js` prints (a shell error such as `Shell.NotFoundError`, a non-zero exit, or output that does not parse) means the agent's shell was removed by a dispose, and that the agent SHALL treat it as the `dispose` message: reply with the stop literal `cache warming stopped`, run no tool, arm nothing again, and answer each later wake with the stop literal. The policy SHALL describe this rule as a fallback to the opencode dispose closing the chain. `sai/policies/cache-warming.md` § Dispose SHALL state that the opencode removal closes the chain of each `wait.js warm` shell it removes and that the main session's chain is never closed.

#### Scenario: Shell error wake
- **WHEN** a warming subagent is woken by `Shell.NotFoundError` instead of the `wait.js` JSON
- **THEN** it replies with the stop literal `cache warming stopped`, runs no tool, and arms nothing again

#### Scenario: Later wakes after an error wake
- **WHEN** another wake reaches the agent after it treated an error wake as a dispose
- **THEN** it replies with the stop literal and arms nothing

### Requirement: Warming reply literals are fixed protocol text defined once

`sai/policies/cache-warming.md` SHALL be the single source of three reply literals, each defined once in its Terms: the wake literal `warming context cache up`, the subagent reply to a `continue` or `finished` wake; the stop literal `cache warming stopped`, the subagent reply to the `dispose` message, to every wake after it, and to a wake that is not the JSON `wait.js` prints; and the main-session literal, the main-session reply on a turn that only warming opened and that has nothing to handle, which is the template `➡️ Warming context cache up - HH:mm.` whose `HH:mm` is the `wake_local` of the wait result, with its no-time form `➡️ Warming context cache up.` printed when the result carries no `wake_local`. It SHALL also be the single source of normalized recognition (comparison that ignores letter case, surrounding whitespace, and one trailing period) and of the legacy alias, a bare `ok` that an agent from an earlier install still sends. The literals SHALL be fixed English protocol text under `sai/policies/public-chat.md` § Protocol preservation and SHALL never be translated or reworded. The main-session literal SHALL be a template in which its marker, phrase, ` - ` separator, and final period are fixed text and only the `HH:mm` slot is data from the payload, printed verbatim; its no-time form SHALL keep the same fixed text. When a duplicate signal is on, the main-session literal SHALL carry one suffix after its final period, separated by one space: `Discarded duplicate reply from <role>: <count> in this chain.`, in which only `<role>` and `<count>` are data from the duplicate count result; the suffix SHALL appear only on a turn whose signal is on, and the literal without it SHALL stay exact on every other turn. A subagent reply SHALL be plain text without the `➡️` prefix; only the main-session literal SHALL carry it. `budget-executor`, which never arms, and the user-invoked `/sai-cache-warmer` and `/sai-context-cache-ttl-benchmark` commands SHALL keep their own replies. The literals and the recognition rule SHALL be the same on Claude Code and opencode.

#### Scenario: Reader looks up a reply literal
- **WHEN** a reader looks for the text an agent replies on a wake or after a dispose
- **THEN** `sai/policies/cache-warming.md` Terms define the wake literal, the stop literal, and the main-session literal once each, together with normalized recognition and the legacy alias `ok`

#### Scenario: Subagent reply carries no prefix
- **WHEN** a subagent answers a wake
- **THEN** it replies with exactly `warming context cache up`, untranslated and without the `➡️` prefix

#### Scenario: Commands outside the protocol keep their replies
- **WHEN** `budget-executor`, `/sai-cache-warmer`, or `/sai-context-cache-ttl-benchmark` replies
- **THEN** its reply is unchanged by the warming reply literals

#### Scenario: Template text is fixed and the time is data
- **WHEN** a main session prints the main-session literal with a `wake_local` value
- **THEN** only the `HH:mm` slot comes from the payload, the marker, phrase, separator, and final period are never translated or reworded, and a result without `wake_local` prints the no-time form

### Requirement: Main session retires its chain at terminal output

`sai/policies/cache-warming.md` SHALL single-source, in a `## Retire at terminal output` section, the rule that the main session ends its warming when its command finishes: right before it prints the terminal output of a SAI command (a completed close, a stop, a block, or an unanswered escalation, which is an escalation whose question the user dismissed or that could not reach the user), the main session SHALL run `node "<wait-path>" retire --chain <chain>` in the foreground with the chain its `begin` returned. A main session with no chain (`begin` printed `off` or failed) SHALL retire nothing, and a failed `retire` call SHALL print one line while the terminal output goes on. The live wait SHALL NOT be stopped: it SHALL finish its interval and its wake SHALL return `finished`. Only the last message of the outermost command SHALL retire the chain; the close of a segment of `/sai-plan`, `/sai-build`, or `/sai-deep-review` SHALL NOT. The `/sai-explore` hand-off close SHALL keep arming its fixed-deadline hand-off wait and SHALL NOT retire, and an ordinary `/sai-explore` discussion turn SHALL NOT count as a terminal output. The "Terminal output" bullet of `sai/policies/remember.md` SHALL point to that section without restating the rule, and the rule SHALL add no user question. Claude Code and opencode SHALL run the same call, with no task handle and no shell removal.

#### Scenario: Command prints its terminal output
- **WHEN** a main session whose `begin` returned a chain is about to print its command's terminal output
- **THEN** it runs `retire --chain <chain>` in the foreground first, and its live wait finishes its interval, wakes with `finished`, and nothing is re-armed

#### Scenario: Dismissed escalation is terminal output
- **WHEN** a command escalates and the user dismisses the question, or the question cannot reach the user
- **THEN** the escalation is unanswered, and the main session retires its chain right before it prints the stop report

#### Scenario: Hand-off close is not a retire
- **WHEN** `/sai-explore` reaches its hand-off close
- **THEN** the main session arms its fixed-deadline hand-off wait and does not run `retire`

#### Scenario: Remember points to the single source
- **WHEN** a reader looks up the "Terminal output" bullet of `sai/policies/remember.md`
- **THEN** it directs the main session to retire its chain as `sai/policies/cache-warming.md` § Retire at terminal output says, without restating the rule

### Requirement: Retired chain refuses re-arming until the next begin

`wait.js` SHALL provide `retire --chain <chain>`, which SHALL write a retired mark into a main-session chain record under the chain lock and print `{"status"}`: `retired` on the first call, `already-retired` on a repeat that keeps the first mark, `absent` when no record exists, and `refused` with exit 1 for a subagent chain, whose record SHALL stay untouched. `retire` without `--chain`, or with a path-like chain id, SHALL fail as a usage error with exit 2. On a retired chain, the foreground arm check SHALL return `launch: false`, and `warm --chain` and `warm --state` SHALL return `finished` without waiting and without taking ownership of the chain. A wait that was live when the chain was retired SHALL run its whole interval and SHALL then return `finished` instead of `continue`, releasing its lease. A main-session `begin` on the same chain SHALL clear the retired mark, so the chain arms and re-arms again. The same behavior SHALL apply on Claude Code and opencode.

#### Scenario: Retire is idempotent
- **WHEN** `retire` runs twice on the same main-session chain
- **THEN** the first call prints `retired`, the second prints `already-retired`, and the record keeps the instant of the first call

#### Scenario: Retire of a subagent chain
- **WHEN** `retire` runs on a chain whose identity is a subagent
- **THEN** it prints `refused`, exits 1, and leaves the record unchanged

#### Scenario: Arm and warm on a retired chain
- **WHEN** the arm check, `warm --chain`, or `warm --state` runs on a retired chain
- **THEN** the arm check returns `launch: false`, and both warm forms return `finished` without waiting and without changing the chain's generation

#### Scenario: Live wait finishes its interval after the retire
- **WHEN** a chain is retired while its wait is in flight
- **THEN** the wait runs its whole interval, returns `finished`, and releases its lease

#### Scenario: Next command reactivates the chain
- **WHEN** a later command invocation in the same chat runs a main-session `begin` on the retired chain
- **THEN** the retired mark is cleared, the arm check returns `launch: true`, and the next wake returns `continue`

### Requirement: Revived subagent session gets no chain

A subagent `begin` of `skills/sai-cache-warmer/wait.js` SHALL read the agent's own harness session through `sai/tools/harness-session.js` (`OPENCODE_SESSION_ID` on opencode, `CLAUDE_CODE_AGENT_ID` on Claude Code), or take it from an explicit `--session <id>`, which SHALL win over the environment. A session value that does not match the accepted identifier pattern SHALL count as unreadable. With a readable session, `begin` SHALL store the harness-qualified key `<harness>:<id>` on the chain record as `agent_session`. When a chain record that carries the same `agent_session` was closed by a dispose, `begin` SHALL print `{"chain": null, "warming": "off"}` and the agent SHALL arm nothing, because a worker whose chain a dispose closed and that starts warming again is a worker its harness revived after it was ended. When the session cannot be read, `begin` SHALL return a fresh chain with no refusal, as before. `sai/policies/cache-warming.md` § Begin SHALL document this `off` case and the unreadable-session fallback.

#### Scenario: Begin records the subagent session
- **WHEN** a subagent runs `begin` with a readable harness session and warming on
- **THEN** it returns a chain whose record carries `agent_session` as `<harness>:<id>`

#### Scenario: Begin from a session whose chain a dispose closed
- **WHEN** a subagent runs `begin` with a readable harness session and a chain record of that same session carries the closed marker
- **THEN** it prints `{"chain": null, "warming": "off"}` and the agent arms nothing

#### Scenario: Unreadable session keeps a fresh chain
- **WHEN** a subagent runs `begin` and its harness session is absent or does not match the accepted identifier pattern
- **THEN** it returns a fresh chain with no refusal

#### Scenario: Explicit session wins over the environment
- **WHEN** a subagent runs `begin --session <id>` while the environment names another session
- **THEN** the chain record and the closed-chain check use the explicit session

### Requirement: Warm results carry the wake time

Every `warm` result of `skills/sai-cache-warmer/wait.js` SHALL carry a top-level `wake_local` field holding the local time at which the result was produced, as `HH:mm` in 24-hour form at minute precision. The field SHALL accompany `status`, `waited_ms`, `state`, and `state_token` on every form of the result: a `continue`, a `finished` at the window end, and the immediate `finished` of a retired, closed, superseded, off, or past-deadline chain. The instant SHALL be read once, when the result resolves, through a dedicated `HH:mm` formatter; the seconds-bearing time helper SHALL NOT be reused, and no return path SHALL read the clock again for the field. The foreground `arm` check SHALL carry no `wake_local`, because it dates no wake. `wake_local` SHALL stay out of `state`, `state_token`, and the chain record, so a `warm --state` re-arm passes the returned token unchanged. A delayed delivery SHALL report the production time, never the delivery time. These rules SHALL apply on Claude Code and opencode alike.

#### Scenario: Continue result carries the wake time
- **WHEN** a chain's wait resolves with `continue` and the clock holds 16:00:45.123
- **THEN** the result carries the top-level `wake_local` `16:04`, the production minute rather than the clock's seconds

#### Scenario: Immediate finished carries the wake time
- **WHEN** `warm` returns `finished` at the window end, or immediately for a retired, closed, superseded, off, or past-deadline chain
- **THEN** the result carries `wake_local` for the minute in which it resolved

#### Scenario: Arm check dates no wake
- **WHEN** the foreground arm check returns either launch decision
- **THEN** its JSON carries the decision and the reminder and no `wake_local`

#### Scenario: Wake time stays out of the state
- **WHEN** a wake-bearing result's state, its `state_token`, and the persisted chain record are inspected
- **THEN** none of them includes `wake_local`, and a re-arm with the unchanged token behaves as before

#### Scenario: Delayed delivery keeps the production time
- **WHEN** a wake result reaches the agent later than the minute in which it was produced
- **THEN** `wake_local` names the production minute, and the delivery time appears only in the harness's own message timestamps

### Requirement: Duplicate repeats are counted and signalled sparingly

The main session SHALL count each repeated worker reference that it classifies as a duplicate, through `wait.js duplicate --chain <chain> --role <role>`, in its own warming chain record, one count per worker role. The count SHALL NOT be kept in the report directory ledger. The signal SHALL be on for the first duplicate of a role in a chain and for every count that is a multiple of five, and off otherwise. A duplicate SHALL spend no attempt and SHALL send no continuation whether or not its signal is on. A reference that finds no main-session chain, or that belongs to a subagent chain, SHALL be discarded with no signal.

#### Scenario: First and every fifth duplicate are signalled
- **WHEN** the main session classifies six repeated explorer references as duplicates within one chain
- **THEN** the first and the fifth carry the signal, the other four do not, and the recorded explorer count is six

#### Scenario: Counts are kept per role
- **WHEN** one duplicate of the `worker` role follows two duplicates of the `explorer` role in the same chain
- **THEN** the `worker` role's count is one and its signal is on, and the `explorer` count is unchanged

#### Scenario: Duplicate without a main-session chain
- **WHEN** the count call answers `absent` or `refused`
- **THEN** the duplicate is discarded with no signal and no attempt is spent
