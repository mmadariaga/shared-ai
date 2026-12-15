# DDR 0166: The expert feature is named "Expert agent" and the old names are removed

<!-- ddr-index: refs adr:0264 -->

## Status

Accepted

## Context

ADR 0264 presented the routed worker as the owner that takes a draft and finishes it, but the live surface kept the noun "Expert review": the setup section, the `expertReview.*` settings, the `--expert-review` flag, the `expert_review` and `expert_review_checkpoint` run fields, and much of the prose. The noun names an action the expert does not perform, because the agent that produced the draft reviews the expert's version, and it collides with the review segment, `review.md`, the review worker, and `/sai-deep-review`. The README also promised an advanced model even though `/sai-explore` drafts in the main session.

## Decision

- The live feature name is **Expert agent**, and the promise is independence and ownership: an independent expert agent takes over the draft and finishes it. The expert's model is configured in Model customization and is not part of the promise.
- The project settings are `expert.explore`, `expert.plan`, `expert.build`, and `expert.deepReview`; the flag is `--expert [no|auto|ask]` on `/sai-plan`, `/sai-build`, `/sai-direct-build`, and `/sai-deep-review`; the recorded fields are `expert_answer` and `expert_checkpoint`.
- The worker-matrix phase is `expert`, and the live capability ids are `expert-answer`, `expert-worker`, `build-expert-stages`, and `plan-whole-plan-expert`.
- The installed cards are `sai/commands/build/expert-checkpoint.md` and `sai/commands/explore/direct-build-expert.md`; the manifest retirements remove the old paths on upgrade.
- The rename is complete: there is no alias, shim, or migration path for `expertReview.*`, `--expert-review`, `expert_review`, or `expert_review_checkpoint`. `package.json` moves to `2.0.0`. Historical records keep their wording, and a settings file that holds an old key reports it as unknown and ignores it.

## Alternatives Considered

- **"Expert hand-off".** Rejected because hand-off already names the worker handback, the backlog origin handoff, and the cache hand-off wait.
- **"Expert finish".** Rejected because it matches the cost story but not the deep-review Assessment pass, where the expert decides which audit findings to fix.
- **Keep "Expert review" and correct only the descriptions.** Rejected because the noun still names the wrong action and collides with the review segment.
- **Alias the old keys and flag.** Rejected in favor of one vocabulary and a major version.

## Consequences

- A project that set `expertReview.build: no` is asked again until it deletes the old line and sets `expert.build`.
- A saved command with `--expert-review` no longer sets an expert answer; each command handles the token as an unrecognized argument.
- A run that is live during the upgrade may repeat the checkpoint, because its recorded fields are no longer read.
- The diff is broad and mechanical: many live files change by one word, and 22 live capability specs change their wording.

## Provenance

Change `expert-agent-rename`, decision "Call the feature Expert agent and break the old names with no alias".
