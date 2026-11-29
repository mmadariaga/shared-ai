# ADR 0253: Direct Build asks the expert review Start question instead of defaulting to no

<!-- adr-index: amends 0251 -->

## Status

Accepted. Amends ADR 0251 (Review the Direct Build change before archive), whose statement that neither Direct Build entry asks a Start question and that an unresolved answer is `no` no longer describes the code. ADR 0251 is not edited, because existing records are never edited in place.

## Context

`expertReview.build` had two defaults. `/sai-build` asked the adversarial expert review Start question when the key was absent, while both Direct Build entries — the `/sai-explore` route and `/sai-direct-build` — resolved an absent key to `no` and ran no checkpoint. The settings surface presented the divergence as intended: the Expert review help header ended `and Direct Build runs no review`, and the absent-key label all three keys share reads `Ask me before running (default)`, a promise the Direct Build entries broke. The same divergence was recorded in the project settings page, the command page, and the README.

A run that implements a change document without a human in the loop therefore had no way to discover the operator's intent: a configured `no` and an unconfigured project behaved the same, and a headless caller could not tell a deliberate skip from a missing answer.

## Decision

`expertReview.build` has one default. When no value is available, both Direct Build entries ask the Start question at the beginning of the run, before the implementer dispatch, with the wording and options `/sai-build` uses. The question text and options stay owned by `sai/policies/adversarial-expert-review.md` § The Start question, and neither coordinator copies them.

Each entry resolves the answer once at Start, skipping a source it does not have: the `--expert-review` argument (`/sai-direct-build` only), the recorded `expert_review` (the explore route only), the `expertReview.build` setting, then the Start question. An absent, invalid, or unreadable setting reaches the question and never resolves to `no`, and an explicit `--expert-review` wins over every other source and asks nothing. The explore route asks after the document verifies and the run's `start` is recorded, at Start step 3b, and emits `expert_review` to `direct-build-run@1` at that point whatever source answered, so the implementer worker never waits on the answer. `/sai-direct-build` asks after the document hash and `Change name:` checks, at Start step 5, checks the live tool catalog for the harness question tool before it asks, and keeps the answer in the conversation because it has no store.

Step 6c reads only the answer resolved at Start — the recorded value on the explore route, the held answer in `/sai-direct-build`'s conversation — and never reads the setting again, so a setting changed mid-run does not change the run and a resumed run asks nothing. `no` skips the checkpoint and records `expert_review_checkpoint: skipped`, creating no worker and no report directory; `auto` and `ask` run it and record `done`. A dismissed question is `no`. A question `/sai-direct-build` cannot present ends the run before any write, without its closing literal, with `Cannot start /sai-direct-build: no expert review answer; pass --expert-review no, auto or ask, or set expertReview.build.`; on the explore route an unpresentable question is force majeure under the card's Obstacles, never a hidden `no`.

The setting shape is unchanged: the three keys, the `Ask me before running (default)` absent label, the picker order, and the stored values stay, and the Expert review help header now states that Direct Build asks at Start. The POC `--no-specs` profile asks nothing and emits no `expert_review`, because it never reaches the checkpoint; a `Specs: none` change resolves the answer like any other run and reviews the code alone. The outcome benchmark passes `--expert-review no` for its `direct-build` route, so the benchmark never depends on delivering the question.

## Alternatives Considered

- **Ask only in the explore route and require an answer in the standalone.** Rejected because it leaves `/sai-direct-build` without the Start question the change asks for.
- **Keep `no` in the standalone with a visible notice.** Rejected because the default would stay `no` and the absent-key label would stay false for Direct Build.
- **Detect a non-interactive caller.** Rejected because neither harness exposes a reliable signal; the live-catalog availability check plus the benchmark's explicit flag cover the real cases without a new flag.
- **Keep ADR 0251's unresolved-answer rule and document the divergence.** Rejected because it makes the shared absent-key label wrong for two of the three keys' consumers and leaves a configured `ask` indistinguishable from an absent key.

## Consequences

- A headless `/sai-direct-build` run whose question cannot be delivered ends without its closing line, which its caller reads as an escalation; the alternative was a hidden `no`.
- The answer belongs to one run, so a new invocation asks again instead of reusing a previous session's choice.
- Two independent keys can ask two questions in one explore session, one per checkpoint.
- `direct-build-run@1` gains no field or event: `expert_review` is already a choice field accepted while the run is running, and `expert_review_checkpoint` keeps `done|skipped`; the archive checkpoint still requires the handled checkpoint.
- Step 6c has no setting read of its own, so the answer is resolved at one point and read at another without a second source of truth.
- The project setting, its absent label, and its warnings keep their meaning; only the Direct Build behavior and the Expert review help text change.

## Provenance

Change `direct-build-expert-review-start-question`, decision "Direct Build asks the expert review Start question when no source answers".
