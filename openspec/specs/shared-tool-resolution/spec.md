# shared-tool-resolution Specification

## Purpose
Keep SAI tool-copy selection deterministic across Claude Code and opencode while preserving each consuming gate's declared missing-tool behavior.

## Requirements

### Requirement: Shared tool resolution order

The system SHALL resolve every installed tool copy with the fetch tool in path mode, the same tool that resolves every `Fetch @` directive, passing the tool's subpath and never a path composed from a root string: `sai/tools/<name>` for a tool of `sai/tools/`, `sai/bin/sai-state.js` for the state CLI, and `skills/sai-cache-warmer/wait.js` for the cache-warm wait tool. A step that needs one tool SHALL name its subpath twice in one call, so the call prints a tree whose root line carries the absolute resolved path and no file content. The fetch tool looks in the project-local root of the working directory and then in the one user-global root it resolves itself (`CLAUDE_CONFIG_DIR`, else `~/.claude`, on Claude Code; the reported opencode config directory, else `$XDG_CONFIG_HOME/opencode`, else `~/.config/opencode`, on opencode); the first copy it returns wins and defines the version. The installed instruction files SHALL list no home-directory root candidates of their own. A root line carrying ` (project)` SHALL run as the project-local form exactly as written, relative to the working directory. A root line with no suffix SHALL run as the absolute path it printed, double-quoted (`node "<absolute path>"`), so no `~` text reaches the shell. The same rule SHALL apply to the cache-warming `<wait-path>` in `sai/policies/cache-warming.md`. If the fetch tool resolves no copy, the system SHALL name the paths its stderr message lists and stop with no prose fallback, except when the consuming instruction explicitly declares its gate optional on a missing tool; then only that gate is skipped, without replacing the check in prose.

#### Scenario: Resolve tool copy

- **WHEN** a command needs `sai/tools/<name>`
- **THEN** it uses the copy the fetch tool returns in path mode by naming the subpath twice, and stops naming the paths the tool wrote on stderr when it returns none, unless the consuming instruction explicitly declares the missing-tool exception for that gate

#### Scenario: Optional gate declares a missing-tool exception

- **WHEN** an instruction explicitly permits skipping its named gate if no tool copy resolves
- **THEN** it names the paths the tool tried, skips only that gate, and performs no prose replacement check

#### Scenario: Global candidate runs from the returned absolute path

- **WHEN** the fetch tool's tree root line for a tool carries no root suffix on Claude Code or opencode
- **THEN** the agent runs `node "<absolute path>"` with the path that root line printed, in Bash and PowerShell 7 alike

#### Scenario: Project-local candidate runs as written

- **WHEN** the fetch tool's tree root line for a tool carries ` (project)`
- **THEN** the agent runs `.claude/sai/tools/<name>` or `.opencode/sai/tools/<name>` exactly as written, relative to the working directory

#### Scenario: Bare bin subpath is out of scope

- **WHEN** an agent passes `bin/sai-state.js` as the subpath
- **THEN** the fetch scope rejects it, and the state CLI resolves through `sai/bin/sai-state.js`

### Requirement: Byte-identical invocation after resolution

The system SHALL keep each tool's own accepted flag set unchanged after resolution and SHALL NOT change invocation semantics beyond path resolution. The invocation SHALL keep one form within one harness, so the installed permission rules cover it with a rule for the project-local form, the `~` form, and the absolute form of this install.

#### Scenario: Invoke resolved copy

- **WHEN** a resolved tool copy is invoked
- **THEN** the invocation is byte-identical apart from the resolved path

### Requirement: Extended Apply invocation preserves required execution references

Shared tool-resolution instructions SHALL describe Apply's accepted preflight, baseline, dispatch-check, inspect, restore-unrelated-index, checkpoint-plan, verify, and close invocation forms for both Claude Code and opencode.

Baseline SHALL require the coordinator's stable run identity and exact planning paths on stdin. Dispatch-check SHALL require baseline, Step, and dispatch kind. Verify SHALL require those references plus the retained checkpoint and field-8 paths, unless explicit baseline-only compatibility mode is used. Close SHALL require baseline and explicit guard-base even for dry-run or mark-only. Later calls SHALL carry settled state when present; close MAY carry the authorized coordinator plan checkpoint.

These forms SHALL preserve existing per-harness copy resolution and one-JSON-object output. Resolution SHALL not relax required flags or change business-rule ownership.

#### Scenario: Close authorization is declined
- **WHEN** the coordinator invokes mark-only through the resolved tool
- **THEN** the invocation still carries the immutable baseline and explicit current guard reference

#### Scenario: Both harnesses invoke preflight
- **WHEN** Claude Code or opencode resolves the installed Apply tool for plan validation
- **THEN** it invokes the same read-only preflight form apart from the resolved tool path

### Requirement: Decision-record inventory invocation form

Shared tool-resolution instructions SHALL declare that `decision-records.js` always prints one JSON object with `index_exists`, `records`, `next_number`, and `duplicates`, read from `docs/<family>/` and its `archive/` on disk, and SHALL leave its invocation form to the tool's `--help` and the consuming card. The invocation SHALL be the same for Claude Code and opencode apart from the resolved tool path.

#### Scenario: Both harnesses invoke the inventory

- **WHEN** Claude Code or opencode resolves the installed `decision-records.js` copy
- **THEN** it invokes the same form, given by the consuming card or `inventory --help`, apart from the resolved tool path, and reads the one JSON object the policy describes

### Requirement: Risk-signals invocation form

Shared tool-resolution instructions SHALL declare that `risk-signals.js` always prints one JSON object: `status: ok` with the merge-base, fingerprint, and floors, or with the stored block's `state`; or `status: blocked` with a `message`. They SHALL leave its invocation form to the tool's `--help` and the consuming card. The invocation SHALL be the same for Claude Code and opencode apart from the resolved tool path.

#### Scenario: Both harnesses invoke the risk signals
- **WHEN** Claude Code or opencode resolves the installed `risk-signals.js` copy
- **THEN** it invokes the same form, given by the consuming card or `compute --help`, apart from the resolved tool path, and reads the one JSON object the policy describes

### Requirement: Tool help is the source of invocation forms

The shared tool-resolution policy SHALL name `node <tool-path> <subcommand> --help` (`node <tool-path> --help` for a tool without subcommands) as the source of a tool's invocation form, to be run when an agent is unsure of the form of a call or a call ends with a usage error, and SHALL NOT keep a catalog of per-tool invocation forms. It SHALL state that the subcommand and the options come from `--help` and that the path always comes from the resolution, never from the repository path the usage and examples show. `to-pr.js`, `to-backlog.js`, and `from-backlog.js` SHALL remain called as their owning universal skill defines. The policy SHALL keep what `--help` does not carry: the meaning of each tool's verdicts, printed fields, and exit codes, the structured-input `--input-file` rule, the ` (project)` and suffix-free root-line rule, and what to do when a tool does not resolve. Command cards and other policies SHALL keep their own exact invocation lines. The rule SHALL apply identically on Claude Code and opencode.

#### Scenario: Agent unsure of an invocation form

- **WHEN** an agent on Claude Code or opencode is unsure of the form of a resolved tool's call, or the call ends with a usage error
- **THEN** it runs the tool's `--help` for that subcommand and uses the usage and examples it prints for the subcommand and the options, with the resolved path, not a form restated in the tool-resolution policy

#### Scenario: Policy keeps result meanings

- **WHEN** an agent reads the tool-resolution policy to interpret a tool's output
- **THEN** the policy states the verdicts, printed fields, and exit codes of that tool and carries no catalog of invocation forms

#### Scenario: Call sites keep their invocation lines

- **WHEN** a command card or another policy runs a tool
- **THEN** it keeps its exact invocation line at the point of use and does not defer to `--help`

#### Scenario: Help examples show a repository path

- **WHEN** the `--help` of a resolved tool prints an example that starts with `node sai/tools/`
- **THEN** the agent takes the subcommand and the options from the example and runs them with the resolved path of the tool

### Requirement: Tool source is read only for unexplained results

The shared tool-resolution policy and the subagent worker policy SHALL direct an agent to act on a SAI tool's `--help` and output, and SHALL allow reading that tool's source only for a result the agent must act on that stays unexplained after them. The rule SHALL be stated once in `sai/policies/tool-source.md`, fetched by `sai/policies/tool-resolution.md` and `sai/policies/subagent-worker.md`, and SHALL apply identically on Claude Code and opencode. The expert worker prompt, which reads no policy, SHALL carry the rule in short form. The rule SHALL cover SAI tools (`sai/tools/`, `bin/sai-state.js`, and the fetch and wait scripts) and no project or third-party tool.

#### Scenario: Help explains the result

- **WHEN** an agent acts on a SAI tool result that the tool's `--help` and output explain
- **THEN** the agent opens no source file of that tool

#### Scenario: Unexplained result

- **WHEN** a result the agent must act on stays unexplained after the `--help` and the output
- **THEN** the agent searches the source for the message the tool printed, or for the subcommand or field that produced the result when there is no message, and reads only the part the search finds

#### Scenario: Help cannot run

- **WHEN** the tool's `--help` call is denied or crashes
- **THEN** the agent may read the part of the source that matches its call, and names the cause as the gap

#### Scenario: Change or audit of the tool

- **WHEN** the task is to change, review, or audit the tool itself
- **THEN** the rule does not limit reading its source

### Requirement: A tool source read is named as a gap

Each gap that made an agent read a SAI tool's source SHALL be named in the closing report of its command as the tool and the missing information, one entry per gap, even when the outcome is unchanged; without a read there SHALL be no entry. A worker or budget agent SHALL name the gap in its answer (`summary` for a routed worker), with no new report field, and the coordinator SHALL carry it to the closing report. A run that stops early, or that has no closing report, SHALL name the gap in its final or stop message.

#### Scenario: Gap named in the closing report

- **WHEN** a command completes after it read a SAI tool's source for an unexplained result
- **THEN** the closing report names that tool and the missing information in one entry, even when the outcome is unchanged

#### Scenario: Worker names the gap

- **WHEN** a routed worker reads a SAI tool's source for an unexplained result
- **THEN** its `summary` names the tool and the missing information, and the coordinator carries the gap to the closing report

#### Scenario: Stopped run names the gap

- **WHEN** a run that has no closing report, or that stops early, made such a read
- **THEN** its final or stop message names the tool and the missing information
