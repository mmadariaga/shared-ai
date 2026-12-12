# Item 10: Direct Build supervision state

Fetch `@sai/policies/stage-machine-documents.md` for the block export this state definition names.

This is one chat-scoped supervision contract. It persists no state, discovers no repository changes, and leaves the post-crystallization `review-loop` contract (item 9) in force. Explore's manual post-crystallization Review Engine is the only explore surface that forms planning-artifact findings. Explore has no direct write tool; the explicitly user-selected **Direct build** route follows the Direct Build coordinator card (`sai/commands/explore/direct-build-coordinator.md`, loaded by `pipeline-direct-build.md`), which may dispatch only the existing `sai-direct-build-worker`, `sai-backfill-worker`, and `sai-archive-worker` bindings and, at its Step 6c, `sai-expert-worker`, which writes only the Step 6c product paths (the run's production files and the change artifacts under `openspec/changes/{name}/`). Every other delegated write is unauthorized. The **Plan** route hands the change to `/sai-plan` in another chat and dispatches nothing here; the **Parar** option starts no route.

The route choice itself — presentation, deterministic selection over pending slices, and the route steps — lives in `route-selector.md`, which loads this file for the state below.

**State contract**: Maintain these values in conversation only:
- the tracked crystallized set (`review-loop.md`, **Tracked crystallized set**): the review loop's (item 9) source only, never the deferred choice's dispatch source.
- `last_crystallization_set`: the ordered, duplicate-free `Change name:` values emitted by the **most recent** crystallization turn (items 5 and 6), in emission order. Each crystallization turn replaces it wholesale; it starts empty. It holds names only: the validated document text of each name lives only in the `sai-state` store and reaches a worker only through `node <sai-state-path> block --note "export the change document" <id> <change-name>`.
- `completed_changes`: names whose route ended with its applicable terminal result: Direct Build archived.
- `active_change`: the selected name from dispatch until the applicable terminal outcome; while non-null, another **Direct build** choice is acknowledged as already running and dispatches and queues nothing.

State is chat-scoped, in-conversation-only, and never read from or written to repository state. A non-clean Direct Build result leaves the change uncompleted and retryable by a later **Direct build** choice or by its pending-execution resume; its failure handling, attempts, and escalations belong to the Direct Build coordinator.
