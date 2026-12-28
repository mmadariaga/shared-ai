# Workers

Routed workers and subagents: their envelopes, reports, handles, recovery, and the agent runtime they run in.

## Language

**Ambient Agent**: "An agent session that is not running a SAI command — the audience for the **Orientation Index**, which it never auto-loads and reaches only through a pointer in a consumer project's own agent instructions."
*Avoid*: background agent, idle agent, non-SAI agent, ambient session

**Auto-Answer**: "A grounded answer that `sai-explore` gives to a backfill worker's question during **Direct Build - Unattended** on the user's behalf, without escalating, permitted only when its confidence in the answer is clearly above the qualitative **Confidence Threshold**."
*Avoid*: auto-reply, autonomous reply, silent answer, proxy answer

**Boot Request**: "Retired with the **Harness Boot Adapter**: the opaque adapter input that once carried `command_name` and `arguments_value` to a boot adapter. Wrappers now forward an `InvocationEnvelope` straight to their command card."
*Avoid*: adapter request, boot envelope, parsed request

**Broken Launcher**: "A launcher file of the command that is on `PATH` but whose real program cannot be located. It exists only on Windows, as a command or PowerShell shim that leads to no existing program file."
*Avoid*: dangling launcher, broken shim

**Confidence Threshold**: "The qualitative judgment — not a computed number — above which `sai-explore` may **Auto-Answer** a backfill worker question during **Direct Build - Unattended** and below or unclear of which it escalates the question to the user."
*Avoid*: confidence score, threshold value, certainty level, confidence cutoff

**Continuation/Transport Loss**: "The routing diagnosis that a recovery or ordinary continuation operation could not be delivered or produced no result at all."
*Avoid*: lost continuation, transport failure, missing worker result

**Envelope Contract Violation**: "A result that cannot be accepted under its closed lifecycle envelope because a required field is missing, a value is invalid, or an undeclared field is present."
*Avoid*: malformed result, output-shape error, protocol typo

**Failure Class**: "The closed machine-readable classification on a failed routed-worker outcome that identifies the repair boundary without relying on summary prose."
*Avoid*: failure kind, failure reason, error category

**Generic Agent**: "A managed non-worker subagent definition for one of the three budget delegation roles — research, execution, or a single task — carrying user-owned tunable `model` frontmatter under the tunable-seed lifecycle and a Fetch of its neutral behavior policy; registered as `budget-explorer`, `budget-executor`, or `budget-subagent` under both Claude Code and opencode, avoiding built-in explore identities."
*Avoid*: helper agent, cheap agent, delegation agent, bare "budget agent" (names the `budget` role, not the class)

**GREEN Conflict**: "The state where a **GREEN Worker** cannot make the RED worker's tests pass within bounded, test-file-untouching iteration, so it halts and reports to the coordinator for a human to decide whether the fault is the implementation, the test, or the interface."
*Avoid*: test failure, GREEN failure, broken test, unpassable step

**GREEN Worker**: "The the implement segment managed worker (`sai-3-green-worker`) that lives for the whole run and writes each step's production code, leaving the plan tests and the stub signatures as they are and forbidden from creating or modifying any test file; dispatched through the worker-matrix on the budget tier."
*Avoid*: implementation dispatch, impl agent, code worker, build dispatch, GREEN dispatch

**Hand-off**: "The notes file that a rotated worker writes at a path its coordinator chose, which its successor reads before its first brief: what the successor cannot derive from the brief or the code."
*Avoid*: handover, hand-over summary

**Handle**: "The harness-native resumable identifier the coordinator captures at dispatch return and retains before any guard snapshot or continuation."
*Avoid*: agent ID, task ID, continuation reference

**Handshake**: "The worker's trivial first nonterminal ready return before expensive work that gives the coordinator a resumable handle over the live worker."
*Avoid*: progress event, acknowledgement, status update

**Intent Reconciliation**: "The comparison of a **Backfilled Change**'s verified diff evidence with an optional user statement of capabilities and constraints, classified as matched, stated-but-unevidenced, or evidenced-but-unstated."
*Avoid*: intent merge, intent diff, blind backfill

**Managed Worker**: "A phase worker whose agent and harness-specific registration are installed and tracked by the shared-AI installer. The user owns the tunable frontmatter (`model` and `effort` for Claude; `model` and optional `variant` for opencode agents): the installer preserves those lines on every update while overwriting the managed body and non-tunable frontmatter."
*Avoid*: worker agent, installer worker, managed agent

**Orchestration Core**: "Retired: the shared `sai/orchestration/` coordinator and worker contracts (command runner, worker core, composition) that routed phases once ran on. Every command now runs on its own goal-driven card, and `sai/orchestration/` keeps only the per-harness standalone worker-binding templates."
*Avoid*: shared worker prompt, universal phase prompt, coordinator implementation

**Prerequisite Verdict**: "The single `pass` / `halt` outcome that the delegated prerequisite-check budget subagent returns to the `sai-explore` main agent, carrying the verbatim remediation literal from `sai/policies/prereqs-check.md` on halt."
*Avoid*: check result, prereq status, subagent report, pass/fail result, halt message

**Question Context Contract**: "The mandatory five-element anatomy of every user-facing decision prompt — what is being decided, why it matters, plain-language options, essential state context, and plain wording — single-sourced in `sai/policies/question-context.md` and required of worker `needs_input` questions, design notice messages, and the fixed instruction gates."
*Avoid*: decision prompt, question anatomy, prompt context, context contract, question template

**Recovery Policy**: "The optional static phase-adapter declaration that opts one routed invocation into the shared bounded same-worker recovery loop without choosing its budget."
*Avoid*: retry policy, recovery budget, recovery dispatch

**RED Worker**: "One of two managed workers that write failing tests and the interface stubs they import, with no production logic, dispatched through the worker-matrix on the budget tier: the **Plan RED Worker** and the fix RED (`sai-3-red-worker`), which writes the test of a review or audit finding during the implement segment."
*Avoid*: test dispatch, test agent, test-first subagent, RED writer

**Plan RED Worker**: "The design segment worker (`sai-2-red-worker`, card `sai/commands/design/red-worker.md`, own model) that writes interface stubs and failing **Plan Tests** one step of the provisional `tasks.md` at a time and can hand off to a successor between steps; telemetry attributes it to Design."
*Avoid*: design RED, test author, oracle writer

**Root Fix**: "A correction where the problem originates, so every file and caller that shares it behaves the same way."
*Avoid*: proper fix, real fix, deep fix

**Rotation**: "The replacement of a worker by a successor of the same role between two steps, when the worker's context passed the size threshold; the successor continues from its brief and the **Hand-off**, and the rotation spends no attempt."
*Avoid*: context reset, respawn, size restart

**Tool Fence**: "The Claude Code `allowed-tools` frontmatter list on a routed coordinator entrypoint that grants the coordinator's declared lifecycle tools while excluding capabilities outside that entrypoint's contract; opencode carries no equivalent and keeps the prose contract."
*Avoid*: allowed-tools list, tool scoping, tool restriction, bare "fence", opencode fence

**Tool Gap**: "Information missing from a SAI tool's `--help` or output that made an agent read the tool's source; the agent names the tool and the missing information, and the closing report carries it as a warning."
*Avoid*: tool bug, tool defect, source read, gap (without "Tool")

**Unrecoverability Veto**: "The worker-authored boolean on a failed outcome that stops the remaining bounded recovery attempts when worker-side evidence shows continuation cannot safely repair the failure."
*Avoid*: retry denial, hard failure flag, fatal error

**Verified Precondition Hand-back**: "A protocol-approved user-facing escalation that cites an unmet precondition only after its concrete file and key have been read and the destination command's ownership of that key has been confirmed."
*Avoid*: unverified hand-back, precondition redirect, backwards hand-off

**Workaround**: "A solution that avoids the symptom without correcting the cause."
*Avoid*: hack, symptom patch, quick fix

## Relationships

- A **Boot Request**, a **Command Bootstrap**, and a **Harness Boot Adapter** are retired: a /sai-* wrapper forwards its `InvocationEnvelope` straight to its **Command Card**.
- An **Envelope Contract Violation** is a **Failure Class** when a nested result cannot be trusted under its closed output shape.
- A **Failure Class** belongs to one failed routed-worker outcome.
- **Continuation/Transport Loss** spends zero additional recovery attempts and never dispatches a replacement from the recovery path.
- A **GREEN Conflict** is raised by a **GREEN Worker** and is resolved only by a human via the coordinator, never by the worker editing the test or interface.
- An **Intent Reconciliation** compares a **Backfilled Change**'s verified diff with its optional intent statement and never treats the two sources as interchangeable evidence.
- An **Intent Reconciliation** reports **Scope Drift** for evidenced work that the intent statement does not name, while still allowing the evidence-backed behavior to be specced.
- A **Recovery Policy** opts one routed invocation into the shared bounded distinct-diagnosis same-worker recovery loop; it does not choose the attempt budget.
- A **Verified Precondition Hand-back** is permitted only after the cited file and key have been read and the destination command has been confirmed as their writer; otherwise the coordinator asks the user instead.
- An **Unrecoverability Veto** belongs to one failed outcome and stops the remaining bounded recovery attempts without changing the failure's **Failure Class**.
- A **Question Context Contract** governs every user-facing decision prompt: worker `needs_input` questions, design notice messages, and the fixed instruction gates.
- A **Question Context Contract** is satisfied at the prompt's authoring surface — the worker or the instruction — and the coordinator forwards the question verbatim without rephrasing or adding context.
- A **Question Context Contract** prompt carries its own essential state context, which is one of the permitted grounding sources for an **Auto-Answer**.
- A **Tool Fence** belongs to a routed coordinator entrypoint (`commands/claude/sai-{1,2,3,5,6,7,8}-*.md`) and converts the coordinator's prose prohibition into a harness-enforced restriction; it is Claude Code frontmatter only.
- A **Prerequisite Verdict** is returned by the delegated prerequisite-check budget subagent to the `sai-explore` main agent; on `halt` it carries the verbatim remediation literal.
- An **Auto-Answer** is given only when confidence is clearly above the **Confidence Threshold**; unclear or below-threshold confidence escalates the worker question to the user instead of auto-answering.
- An **Ambient Agent** is the audience of an **Orientation Index** and never auto-loads it; it reaches the index only through a pointer in a consumer project's own agent instructions.
- A **Generic Agent** is a **Customization Target** of the `Workers` family and is distinct from a **Managed Worker**: a managed worker is a routed phase worker of the pipeline, while a generic agent serves one of the three budget delegation roles (`explore`, `executor`, or `budget`).

## Flagged ambiguities

- **Replacement and Rotation** (workers) — candidates: a worker that a coordinator replaces after an obstacle (handle reason `replace`), and a worker that a coordinator rotates by context size (handle reason `rotate`). **Resolution:** a replacement recovers from an obstacle and a rotation only passes the work on between steps; the handle reason is the only record that tells them apart.
