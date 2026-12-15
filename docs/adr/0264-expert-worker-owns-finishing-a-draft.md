# ADR 0264: The expert worker owns finishing a draft

<!-- adr-index: amends 0242 -->

## Status

Accepted.

## Context

The installed description, the worker card opening, the dispatch brief, and the checkpoint policy presented the expert as an adversarial, independent reviewer that finds and corrects defects. The commands that dispatch it use it as the owner that takes the draft produced by the other workers and finishes the work within the approved scope: in `/sai-build` a cheaper model starts the work and the expert improves and finishes it. The command directory, the policy file, and the report command key kept the adversarial framing, so the identity disagreed with the role across sources, tests, and documentation.

## Decision

The expert is named and described as the owner that receives the draft produced by the other workers and finishes the work within the approved scope. The three coupled names change together: `sai/commands/adversarial-expert-review/` becomes `sai/commands/expert/`, `sai/policies/adversarial-expert-review.md` becomes `sai/policies/expert.md`, and the report command key `adversarial-expert-review` becomes `expert` in the validator, the transport policy, and every `transfer.js receive --command` call site.

The installed identity is unchanged: the agent stays `sai-expert-worker`, the manifest phase stays `expert-review`, and the binding stays `expert`. The old report key gets no alias, because a mixed-version install is not a supported state and the installer refreshes all cards together. The installer removes the replaced policy and command files through manifest retirement entries on both harnesses. The checkpoint procedure is unchanged: modes, feedback rounds, accept/reject decisions, keep-or-revert, checks, repository operations, and failure reporting stay as they are.

## Alternatives Considered

- **Rename only the directory and the texts.** Rejected because "adversarial" would remain in the policy and the report key.
- **Keep a backward-compatible alias for the old report key.** Rejected because it would keep the retired identity alive and support a mixed-version install that the installer does not produce.
- **Rename the installed agent, the phase, and the checkpoint file.** Rejected because those names carry the checkpoint identity rather than the adversarial framing, and renaming them would touch install bindings and migrations without changing the role.

## Consequences

- The rename is mechanical and broad, touching the manifest, installer maps, tests, documentation, and generated diagrams. It is accepted for one coherent identity.
- A mixed-version install rejects reports sent with the old key; accepted because the installer refreshes all cards together.
- The phase and the checkpoint file keep `expert-review`; accepted to avoid a deeper install-surface change.

## Provenance

Change `expert-worker-rename`, decision "Present the expert as the owner that finishes a draft and name it `expert`".
