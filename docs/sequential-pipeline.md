# Pipeline reference (segments)

All artifact paths below resolve under `openspec/changes/{change-name}/` (referred to as `{c}` for brevity).

The phases of the pipeline run as segments of the main commands; no segment has a command of its own. [`/sai-plan`](commands/sai-plan.md) chains the spec segment and the design segment, then an optional expert agent pass over the whole plan and one squashed commit. [`/sai-build`](commands/sai-build.md) chains the implement segment, an optional expert stage, a patch-mode review stage that always runs over the whole build, a final verification, and one squash commit. [`/sai-deep-review`](commands/sai-deep-review.md) chains the review segment, the audits you select at its start, an Assessment pass, an implement run for the findings the pass leaves, an optional expert stage, and one squash commit. The README emphasizes the composed workflow; this file describes what each segment does inside them.

| Segment | Run by | Output | Purpose |
|---------|--------|--------|---------|
| the spec segment | `/sai-plan` (change document, issue URL, or change name, each with optional feedback) | `{c}/proposal.md`, `specs/**` | Writes or completes the change from the change document of `/sai-explore`, the feedback, and what the change already holds; every `/sai-plan` runs it. The worker writes a proposal and acceptance criteria unattended and the segment runs its mechanical checks; it runs no review round and makes no commit of its own. Creates only proposal/spec artifacts plus permitted glossary updates. |
| the design segment | `/sai-plan` | `{c}/design.md` (decisions and risks), then, from the plan RED, interface stubs, plan tests, and `tasks.md` | Running `/sai-plan` approves the specs. Design and plan RED validate their work; without an expert, plan RED also validates the integrated plan before close. The plan tests fail by design until the build. The spec, design and plan RED workers fix an error outside their own scope when the fix follows from what is approved, and the closing report lists each such fix. |
| the implement segment | `/sai-build`, `/sai-deep-review` (`--parent-branch`) | Code, temporary step commits | Implements the change's `tasks.md` end to end with no human in the loop: a GREEN worker turns each step's plan tests green (or satisfies its closure criterion), the run reviews each step adversarially and commits it, then applies the open fixable findings of the review and audit reports (a fix RED writes a new test only for a finding that needs one). A worker that meets an error outside its own scope fixes it when the fix follows from the approved artifacts and delegates it otherwise; each such fix appears in the closing report. Each step runs its own tests plus the tests `codegraph affected` selects; a selection that cannot be trusted runs a reduced set and says why. The full suite runs once, in the final verification of the command, and the command squashes the step commits into its final commit. |
| the review segment | `/sai-deep-review` (diff, `--full`, `--path`, `--parent-branch`) | `{c}/review.md` | Reviews the scope in a fresh worker with 11 read-only analysis passes and an adversary challenge, commits `review.md`, and recommends specialized audits based on what changed. Fixes nothing. In `/sai-build`, the review worker runs instead in patch mode and writes no `review.md`. |
| the security segment | `/sai-deep-review` (`--full`, `--path`, `--parent-branch`) | `{c}/security.md` | Finds security vulnerabilities in the scope — points to exact file and line, explains the risk, and maps findings to known standards (OWASP, CVE). |
| the performance segment | `/sai-deep-review` (`--full`, `--path`, `--tier`, `--runtime`, `--parent-branch`) | `{c}/performance.md` | Flags real performance bottlenecks (slow queries, heavy renders, unbounded loops). Evidence-based — no guesswork. |
| the accessibility segment | `/sai-deep-review` (`--full`, `--path`, `--runtime`, `--url`, `--parent-branch`) | `{c}/accessibility.md` | Checks UI code for accessibility issues against WCAG 2.2 AA. Can also run browser-based tools for deeper analysis. |

### How commands are routed

Commands use a **coordinator** in your main session to direct the run and
**workers** for technical work. Their models can be configured separately through
project `setup`; see [model customization](models.md). This lets you balance
reasoning quality and cost by role.

Claude Code and opencode offer the same workflow and artifacts. Each command's
usage page explains its approvals, local commits, and recovery behavior. For
implementation details about routing and worker ownership, see
[AGENTS.md](../AGENTS.md#repository-structure).

## Fast-track mode (`--fast-track`)

Only two commands accept a `--fast-track` argument that activates fast-track
mode: `/sai-backfill` and `/sai-archive`.

See [On-demand commands](on-demand-commands.md#fast-track-mode---fast-track) for
banner behavior and the full fast-track contract.

| Command | What `--fast-track` skips |
|---------|---------------------------|
| `/sai-backfill` | Skips the generated reconciliation questions, auto-proceeds the spec-conflict gate after reporting it verbatim, and accepts the `Change name:` line of a change document's `## Change` section without confirming. |
| `/sai-archive` | Skips the commit selector after the archive and creates the local commit directly. Other safety confirmations remain. |

Everything else stays intact. Fast-track never suppresses a safe-operations confirmation, and never skips an input question (a missing diff-source token still asks).
