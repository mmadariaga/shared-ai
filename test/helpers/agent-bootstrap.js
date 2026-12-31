'use strict';

// The bootstrap that every managed agent file opens with: a preamble that loads
// the fetch skill from the active harness roots, then the skill's Fetch line.
const PREAMBLE_OPENING = 'Load your instructions only from the active harness roots.';
const FETCH_SKILL_LINE = 'Fetch `@skills/fetch/SKILL.md`';

function bodyOf(text) {
  return text.slice(text.indexOf('\n---\n') + '\n---\n'.length).trim();
}

// The opening paragraph of a body, which holds the whole preamble.
function preambleOf(body) {
  return body.split('\n\n')[0];
}

// True when the body opens with the preamble and the fetch skill line precedes every other Fetch line.
function bootstrapPrecedesFetches(body) {
  const skillAt = body.indexOf(`\n${FETCH_SKILL_LINE}\n`);
  if (!body.startsWith(PREAMBLE_OPENING) || skillAt <= 0) return false;
  const firstOther = body.search(/^Fetch [`@]/m);
  return firstOther === -1 || firstOther >= skillAt;
}

module.exports = { PREAMBLE_OPENING, FETCH_SKILL_LINE, bodyOf, preambleOf, bootstrapPrecedesFetches };
