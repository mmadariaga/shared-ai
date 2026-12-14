> **⚠ POST-HOC RECORD** — This proposal records the corrections approved by the second-pass review of section 1 (Invocation and Start) of the `/sai-build` walk (decisions RB1.1–RB1.8). Behavior beyond the entry boundary is unchanged.

## Why

The review found load and prose that the entry verdict made redundant: Build read its cache-warming sections in the preamble, so a refused entry paid for a read it never used; the entry-verdict paragraph restated values and an order that their points of use already own; `cache-warming.md` carried a Build-only rule that no Build read reaches; and `expert.md` kept a sentence about a `--expert no` segment caller that no longer exists. It also found two misleading messages: an unknown option was refused as an extra change name, and Deep Review printed a `Cannot start /sai-build` refusal in a run where `/sai-build` was never invoked. The user doc described a refusal by a signal the check never reads, and the section 1 diagram did not draw what the coordinator loads before the verdict.

## What Changes

**Prose and load pruning**

- RB1.1: Build reads the selected `cache-warming.md` sections only after an accepted verdict, inside the acceptance rule, then runs § Begin before ownership and the first question or dispatch. A refused entry no longer reads them.
- RB1.2: the entry-verdict paragraph keeps only the refusal guardrail and the identity rule; `publish`, `expert`, `parent_branch` and the ownership/answer order stay where they are used.
- RB1.3: `cache-warming.md` § Build entry verdict is deleted; the rule lives in Build's card, where Build reads it.
- RB1.6: `expert.md` drops the stale sentence about a caller that runs `/sai-build` as a segment with `--expert no`.

**Message correctness**

- RB1.4: `invocation.js build` refuses the first remaining word that starts with `--` with `Cannot start /sai-build: unknown option <word>.`, before change selection. Plan and Direct Build are unchanged.
- RB1.5: the shared startability check returns only the refusal detail. `invocation.js build` heads it `Cannot start /sai-build for {name}:` (Build's texts unchanged); `file-manifest.js startable`, used by Deep Review, heads it `Cannot fix {name}:`, and `Cannot fix:` for an invalid name. The `ok` verdict is the same for both callers.

**Documentation fidelity**

- RB1.7: the `/sai-build` command diagram § 1 draws the preamble policies, `tool-results.md` on demand, and the selective `cache-warming.md` read after the verdict; Deep Review pages name the new refusal head.
- RB1.8: the `/sai-build` user doc lists the entry refusals (missing artifacts, an obsolete or incomplete plan, an invalid or extra name, an unknown option) and states that a missing `design.md` does not prevent the start. The unknown-option refusal is added to § Flags.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sai-build-command`: a scenario for the unknown-option refusal.

## Impact

- Both harnesses share the edited card, policies and tools; wrappers and `sai/install-manifest.json` are unchanged. The README row is unchanged.
- ADR 0287 § Consequences is amended: each caller heads the shared check's detail with its own command, and Build reads the warming policy only after an accepted verdict.
- The Build coordinator's measured initial load is 44,080 characters on each harness (previously 44,264). The measure still counts the warming sections at start, so it stays conservative; a refused entry now reads about 9.3k characters less.

No design or task artifacts were generated for this post-hoc record.
