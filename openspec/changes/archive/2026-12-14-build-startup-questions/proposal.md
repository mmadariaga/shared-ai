> **POST-HOC RECORD** — This proposal records the ten approved decisions from section 2 (Questions before the first worker) of the `/sai-build` walk. Section 1 landed separately. Implementation, expert stages and publication execution keep their existing scope.

## Why

Startup asked the coordinator to assemble ownership, two answer sources, multiple publication lookups and recovery from separate commands. Declining a conflict could still leave a state write, and a stale Build answer could be selected before the run was classified as a start-over. Partial opening also exposed state without a usable report directory.

## What Changes

**Approved behavior changes**

- Build and Deep Review inspect the shared session once without creating or changing it. The canonical worktree binding distinguishes the same change and HEAD in separate worktrees. Build classifies retry versus start-over before resolving publication and expert choices in one settings read when needed.
- A separate native ownership question requires explicit consent to discard. The tool restores recorded swaps before retirement, invalidates the discarded choices in the same store write, and cleans only verified owned resources. It leaves local temporary commits unsquashed.
- Plan and Build capture the exact publication target in one read-only operation and retain independent close-time checks. Build asks only outstanding questions in publication-then-expert order, using a native round or consecutive native calls. Interactive text is the approved fallback when the native picker is absent; consent to discard still requires a native picker.
- After answers, one `build-open` prepares the two baselines, opens or recovers Implement and binds resolved answers and applicable target evidence. Setup failure cannot expose a ready partial run. Safe recovery retains an escalation and its budget while replacing a lost report directory. Deep Review binds its own base before review commits and uses shared Implement opening for its scoped fix segment without publication.

**Prompt pruning**

- Startup cards keep timing, the human choices and stop conditions. CLI help owns argument and result formats; the shared ownership policy carries the reciprocal conflict question once.
- Implement consumes a successful opening verdict and keeps its Git and artifact evidence checks for recovery. Plan keeps its own lifecycle and answer timing.

## Capabilities

- `sai-build-command`, `deep-review-command`, `implement-green-cycle`, and `session-state-lifecycle`: inspection, consent, opening and recovery.
- `build-publication`, `publication-answer`, `expert-answer`, and `plan-artifact-publication`: answer sources, startup questions and exact target evidence.
- `project-settings`, `agent-tool-usage-help`, and `build-load-cap-measurement`: conditional lookup, validated CLI help and measured prompt loads.

## Impact

- Shared state, transfer, settings and publication tooling in both harness layouts.
- Build, Deep Review, Implement and Plan cards, shared policies, OpenSpec contracts and flow diagrams.
- Worktree ownership and exact-target startup decisions recorded in ADRs 0290 and 0291.

The checked initial Build load is 40,749 characters on Claude Code and opencode, down from 44,080. The Implement entry load is 161,147 on Claude Code and 162,839 on opencode. These are entry-load measurements, not estimates of runtime traffic or the diagram's conditional prompt totals.

No design or task artifacts were generated for this post-hoc record.
