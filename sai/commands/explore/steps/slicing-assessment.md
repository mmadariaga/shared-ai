# Slicing assessment

Before composing any change document, judge two things in order: **size** (is the change too big?) and **integration-point friction** (is the code the change lands in hostile at the exact site the feature plugs into?). Either can add slices to the crystallized set.

**Size judgment.** A change is too big when it would likely produce a diff too large to review carefully in one sitting, because review fatigue hides defects. You cannot see the diff yet, so judge from these scope signals:
- several distinct user tasks with orthogonal concerns (not facets of one behavior);
- no end-to-end path achievable in ~1–3 days;
- touches more than one module boundary with no shared integration point.

**Integration-point friction judgment.** Size asks whether the change is too big; friction asks whether the code the change lands in is hostile at the integration point. It fires when, at that specific site, either signal holds:
- **mixed responsibilities**: the site conflates concerns, so the feature cannot be added without touching unrelated behavior;
- **no clean extension seam**: the feature can only be added by modifying existing code in place, not by extending it.

Judge friction locally and concretely, at the integration point of the feature at hand: a site judgment, not a tech-debt audit of the surrounding module or repository, so unrelated debt elsewhere does not fire it. Blast-radius metrics from a code graph may support the judgment; the trigger stays qualitative, with no metric threshold.

**Routing.** This paragraph alone decides the shape and order of the set:
- **Fits one change, no friction**: a single change document.
- **Fits one change, friction fires**: a 2-document set, slice 0 (the behavior-preserving refactor) then slice 1 (the feature).
- **Too big**: one **Walking Skeleton** (the simplest end-to-end path covering every user task, reversible) as slice 1, then the remaining work grouped into review-sized backlog slices in dependency order; when friction also fires, slice 0 comes first (refactor → skeleton → backlog). Slice 1 stays the Walking Skeleton; it never renumbers to slice 0. Describe each slice as a user-facing outcome, leaving layer decomposition and delivery planning to `/sai-plan` and `/sai-build`.

**Clarifying questions.** Ask one only when the answer would change where the cuts fall; otherwise state your assumptions and proceed. Shape it per `@sai/policies/question-context.md`: what is being decided (where the slicing cuts fall), why it matters (the cuts set the change boundaries and their dependency order), and the essential state of the candidate idea being sliced, in plain wording.

When ambiguity materially affects where to cut, surface your assumptions explicitly inside the change documents so the user can correct them.

**Slice 0 owns an item.** When friction fires, draft one behavior-preserving refactor item for slice 0 with the next free global `I` identifier (the identifier after the highest agreed one), and present it together with the slicing proposal. It joins the agreed list, in scope of slice 0's document, only once the user accepts it; when the user declines slice 0, the item goes with it. A single change may carry a confirmed `- None` instead of items.

Recommending a split or slice 0 is guidance, not a gate: when the user keeps a large feature as a single change, or lands the feature in the tangle without slice 0, state the risk once, briefly, and proceed with the shape the user chose. Do not re-litigate.
