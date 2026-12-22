'use strict';

// The Claude Code coordinator commands that run on the session model. Their wrappers declare no `model` and no
// `effort`, so `install` and `setup` remove those lines and `setup` lists the rows as inherited, never selectable.
// opencode keeps its own model declarations for the same commands.
const CLAUDE_SESSION_COORDINATORS = Object.freeze([
  'sai-explore',
  'sai-plan',
  'sai-build',
  'sai-direct-build',
  'sai-deep-review',
  'sai-merge',
  'sai-commit',
  'sai-archive',
  'sai-backfill',
]);

const SESSION_INHERITED_LABEL = 'session inherited';

const COORDINATOR_NAME_SET = new Set(CLAUDE_SESSION_COORDINATORS);

function isClaudeSessionCoordinator(name) {
  return typeof name === 'string' && COORDINATOR_NAME_SET.has(name);
}

module.exports = {
  CLAUDE_SESSION_COORDINATORS,
  SESSION_INHERITED_LABEL,
  isClaudeSessionCoordinator,
};
