'use strict';

// The state of one blocker issue, the same for every provider: `closed` (delivered), `closed-undelivered`,
// `open`, or `unknown` with the reason. Each provider adapter reads its own issue; this routes by the URL's host.

const STATES = Object.freeze(['closed', 'closed-undelivered', 'open', 'unknown']);

async function blockerState(url, io) {
  try {
    const identity = require('./backlog-slice-identity');
    const platform = identity.platformFor(url);
    const adapter = platform === 'github' ? require('./from-backlog-github')
      : platform === 'azuredevops' ? require('./from-backlog-azuredevops') : require('./from-backlog-gitlab');
    const known = await adapter.issueState(url, io);
    return STATES.includes(known.state) ? known : { state: 'unknown', reason: 'the provider returned no state' };
  } catch (error) {
    return { state: 'unknown', reason: error.message };
  }
}

module.exports = { blockerState, STATES };
