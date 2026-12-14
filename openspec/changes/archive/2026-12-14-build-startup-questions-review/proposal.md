> **⚠ POST-HOC RECORD** — This proposal records the corrections approved by the second-pass review of section 2 (Questions before the first worker) of the `/sai-build` walk (decisions RB2.1–RB2.7). Sections 1 and 3 are unchanged.

## Why

The review walked Build's startup questions against the code that unified startup and recovery and found one dead end, one load regression, one lost guardrail, one unstated tool contract and three fidelity slips. An inspection that refused unreadable, foreign, unbound legacy or inconsistent state printed a detail that named neither the preserved file nor a way out, so every later `/sai-build` or `/sai-deep-review` of the change refused the same way. The Build expert stage created the expert through `expert.md` § Worker pass without loading it when the answer came from a flag, a setting or a recorded answer. The Build answer round had lost its native-picker restatement, which ADR 0272 keeps at every closed-choice call site, and repeated its load condition twice. `build-open --help` did not map inspection sources to `--publication-source`. The ownership question offered an impossible "unrecorded base" branch, `build/publication.md` pointed at a section that no longer exists, and the section 2 diagram linked a worker it does not draw.

## What Changes

**Behavior and load fixes**

- RB2.1: every inspection refusal of unreadable, foreign, unbound legacy or inconsistent state (shared by `implement-inspect`, `implement-discard` and `build-open`) appends the preserved session file path and the manual way out: finish the run from the worktree that owns it, or, after checking it, move or delete that file and rerun. The tool still never retires, rewrites or quarantines the file. The `implement-inspect` help says the refusal names the preserved file; the Build and Deep Review user docs gain one sentence each.
- RB2.4: `build/expert-checkpoint.md` fetches `expert.md` where the expert stage creates the expert through its § Worker pass, so the stage has the policy and its `expert-worker.md` binding whatever the answer source. Build's entry still defers `expert.md` to an outstanding expert question.

**Guardrail restoration**

- RB2.5: Build's answer round asks through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), and its two conditional loads (`question-rounds.md`, `question-context.md`) share one "If any remains" bullet. The plain-text fallback and the dismissal rule are unchanged.

**Tool contract**

- RB2.6: `build-open --help` states that `--publication-source recorded` applies only when `implement-inspect` reports the publication source `recorded`; a flag, setting or question answer is `fresh`. No behavior change.

**Text and documentation fidelity**

- RB2.2: the shared ownership question names `{build_base}` alone (a conflict always has a recorded base), and the discard call reads "run `sai-state implement-discard` once (see `--help`)".
- RB2.3: `build/publication.md` points at Build's § Answers.
- RB2.7: the `/sai-build` command diagram § 2 no longer links `sai-expert-worker`; its answer round names the native picker, and § 3 and the coordinator page mark the `expert.md` load at the expert stage.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None: no specification statement became false or stale.

## Impact

- Both harnesses share the edited card, satellites, policy and CLI; wrappers and `sai/install-manifest.json` are unchanged. The README row and `docs/project-settings.md` are unchanged.
- ADR 0290 § Consequences is amended: a blocked inspection names the preserved session file for manual recovery. ADR 0272 is not amended; RB2.5 restores compliance with it. No new decision record.
- The Build coordinator's measured initial load is 40,829 characters on each harness (previously 40,749). An expert stage with an answer resolved without a question loads `expert.md` again (+10.3k, one fetch), as before the startup unification.

No design or task artifacts were generated for this post-hoc record.
