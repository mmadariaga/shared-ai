# sandbox-kits Specification

## Purpose

TBD - created by archiving change add-docker-sandbox-kits. Update Purpose after archive.

## Requirements

### Requirement: Optional provider credentials
Each provider credential SHALL be optional. Credentials stored on the host with `sbx secret` SHALL work from the first start without manual import. Provider keys and tokens SHALL NOT enter the sandbox, except the Claude Code subscription sign-in, which is stored inside it.

#### Scenario: Sandbox starts with one configured provider
- **WHEN** a kit starts and only some of its providers are configured
- **THEN** the sandbox starts and works with the configured providers

#### Scenario: Host secret used on first start
- **WHEN** a credential is stored on the host with `sbx secret` before the first start
- **THEN** the agent uses it without any manual import or service restart

#### Scenario: Keys stay on the host
- **WHEN** a provider key or OAuth token is configured for a kit
- **THEN** the key or token is not copied into the sandbox filesystem

### Requirement: OpenCode start with the configured providers
In the `opencode` and `both` kits, every OpenCode launch SHALL receive the environment of the configured providers from the first launch of its background service. When an OpenAI sign-in is configured, the launch SHALL wait for the `sbx` credential file and import only its placeholder tokens, without duplicates on later starts. When OpenAI is not configured, it SHALL skip the wait and the import. The default model SHALL be `opencode-go/deepseek-v4.1-flash` when OpenCode Go is configured, otherwise `openai/gpt-5.6-luna` when OpenAI is configured. With neither, the kit SHALL set no default model.

#### Scenario: OpenAI sign-in on the host
- **WHEN** OpenCode starts and an OpenAI sign-in is stored on the host
- **THEN** OpenCode holds one OpenAI credential with placeholder tokens, and the real tokens stay on the host

#### Scenario: OpenCode Go and OpenAI configured
- **WHEN** OpenCode starts with both providers configured
- **THEN** the default model is `opencode-go/deepseek-v4.1-flash` and the OpenAI models are available

#### Scenario: Neither configured
- **WHEN** OpenCode starts without OpenCode Go and without OpenAI
- **THEN** it starts without a wait and without a default model from the kit

### Requirement: Installation inside the sandbox
The person SHALL install shared-ai once inside the sandbox with the shared-ai installer from a terminal. The shared-ai installer SHALL NOT gain a non-interactive installation mode.

#### Scenario: Installation inside the sandbox
- **WHEN** the person starts a sandbox for the first time
- **THEN** the person runs the shared-ai installer once inside it from a terminal

### Requirement: Default-deny network per kit
Each kit SHALL block network access by default and SHALL declare its own allow list, independent of the user's global policy. The allow list SHALL include installation and the supported providers of the included agents. The OpenCode model catalog host SHALL be allowed only in the `opencode` and `both` kits.

#### Scenario: Blocked host in the single-agent Claude kit
- **WHEN** the `claude` kit runs
- **THEN** the model catalog host of OpenCode is not in its allow list

#### Scenario: Allowed host in the OpenCode kits
- **WHEN** the `opencode` or `both` kit runs
- **THEN** the OpenCode model catalog host is in its allow list

### Requirement: Check script
Each sandbox SHALL ship a check script that fails on missing required tools, an unwritable mount, or failed network checks. The script SHALL distinguish HTTP 403 from success on allowed and blocked probes, and SHALL skip excluded agents and unconfigured provider probes.

#### Scenario: Blocked probe answers 403
- **WHEN** the check script probes a blocked host and the proxy answers HTTP 403
- **THEN** the probe is reported as blocked, not as successful

#### Scenario: Excluded agent skipped
- **WHEN** the check script runs in a sandbox that does not include an agent
- **THEN** the probes for that agent are skipped and a missing required binary still fails the check

### Requirement: Agent fallback in single-agent sandboxes
When an agent is missing or not signed in, shared-ai SHALL use the other available agent and SHALL warn. In a single-agent sandbox, the installer and `doctor` SHALL finish without errors.

#### Scenario: Missing OpenCode in the Claude kit
- **WHEN** the `claude` kit runs without an OpenCode sign-in
- **THEN** shared-ai uses Claude Code and prints a warning, and the installer and `doctor` finish without errors

### Requirement: Mounted folder access and worktrees
The mounted folder SHALL be writable and the agents SHALL work without asking for permission. The documentation SHALL warn that agents can read and change everything in the mounted folder, including `.env` files. When the mounted folder is a git worktree, the documentation SHALL explain how to mount the main repository too.

#### Scenario: Worktree mount documented
- **WHEN** the person mounts a git worktree into the sandbox
- **THEN** the documentation explains that the git history of the main repository is not visible and how to mount it too

### Requirement: Sandbox documentation
The usage, the sandbox lifecycle, and the platform status SHALL be documented in `docs/sandboxes.md`, and `README.md` SHALL link to it. The documentation SHALL state that Docker Sandboxes is Early Access. It SHALL describe starting a sandbox from the project root with `sbx run ./sandboxes/<kit>` after one run of `setup` on the host, the optional read-only mount of `sandboxes/` with `sbx run ./sandboxes/<kit> . ./sandboxes:ro`, and updating read-only kits by running `setup` on the host. Starting and stopping a sandbox SHALL keep the sign-in and the installation; removing it SHALL require reinstalling shared-ai and repeating the Claude Code `/login` if used.

#### Scenario: Lifecycle documented
- **WHEN** the person reads `docs/sandboxes.md`
- **THEN** the page states that stop and start keep the sign-in and installation, and that removal requires reinstalling shared-ai and repeating the Claude Code `/login` if used

#### Scenario: Platform support documented
- **WHEN** the person reads `docs/sandboxes.md`
- **THEN** the page states that Docker Sandboxes is Early Access

#### Scenario: Project-root start documented
- **WHEN** the person reads `docs/sandboxes.md`
- **THEN** the page shows `sbx run ./sandboxes/claude` run from the project root, after `setup` has copied the kits into the project

### Requirement: Kit validation tests
The repository tests SHALL validate all three kits without `sbx`. They SHALL check agent selection and version pins, optional credentials, startup and model selection with neither, either, or both of OpenCode Go and OpenAI configured, the per-kit network rules, and the check script outcomes.

#### Scenario: Tests run without sbx
- **WHEN** the test suite runs on a machine without `sbx`
- **THEN** the kit validation tests run and check the three kits without calling `sbx`

### Requirement: Kit per agent selection
The repository SHALL provide three `sbx` kits: `sandboxes/claude` for Claude Code only, `sandboxes/opencode` for OpenCode only, and `sandboxes/both` for both agents.

#### Scenario: Kit selection by provider
- **WHEN** a person chooses a sandbox for their providers
- **THEN** the kit for Claude Code only, OpenCode only, or both is available, and each kit includes only the agents it names

### Requirement: Published sandbox kits
The published package SHALL include the `sandboxes/` folder with every file of the three kits.

#### Scenario: Kits ship with the package
- **WHEN** the package is installed from its published form
- **THEN** the three kit folders are present in the installed package, so `setup` can copy them

### Requirement: Project sandbox kit copy
`setup` SHALL copy every file of each published kit into `sandboxes/<kit>` of the project. It SHALL copy missing files without a question, and it SHALL leave files the person added and other folders under `sandboxes/` untouched. A kit differs when a file present in both has different content. For a kit that differs, `setup` SHALL show the differences and ask once whether to overwrite that kit, with the default answer no; only `y` or `yes` overwrites it, and the answer also covers the missing files of that kit. A kit identical to the published one SHALL produce no question. Without an interactive terminal, `setup` SHALL keep the differing kits, show their differences, and finish successfully. Before each write, `setup` SHALL check every path level, and a symbolic link, a file in the place of a folder, or a folder in the place of a file SHALL be skipped with a notice together with everything below it, while the other files and kits continue.

#### Scenario: Fresh project gets the kits without a question
- **WHEN** `setup` runs on a project with no `sandboxes/` folder
- **THEN** `sandboxes/claude`, `sandboxes/opencode`, and `sandboxes/both` are created with the published files, and no question is asked

#### Scenario: Identical kit asks nothing
- **WHEN** `setup` runs on a project whose kits match the published kits
- **THEN** no question is asked and no file changes

#### Scenario: Differing kit is kept by default
- **WHEN** `setup` runs in a terminal, a project kit differs from the published one, and the person answers no or gives an empty answer
- **THEN** the kit keeps its local files, its missing files are not added, and the differences were shown before the question

#### Scenario: Differing kit is overwritten on yes
- **WHEN** the person answers `y` or `yes` to the question of a differing kit
- **THEN** the kit's differing files are replaced by the published content and its missing files are added

#### Scenario: No terminal keeps the differing kits
- **WHEN** `setup` runs without an interactive terminal and a project kit differs from the published one
- **THEN** no question is asked, the kit is kept, its differences are shown, and `setup` finishes successfully

#### Scenario: Link in the kit is skipped
- **WHEN** a kit folder in the project holds a symbolic link where a published file belongs
- **THEN** `setup` prints a notice, does not write through the link, and copies the other files
