'use strict';

// An update or an origin names the baseline it was read at: the whole object (`baseline`, `origin_baseline`) or only its
// SHA-256 digest (`baseline_digest`, `origin_baseline_digest`), never both. A digest is the digest of the object alone.
const digest = value => require('./to-backlog-github').digest(value);

// `field` names the request field: `baseline` for an update, `origin_baseline` for a set origin.
// Throws for a request that gives both forms, neither, or a malformed digest; returns whether the read baseline matches.
function matches(request, current, field = 'baseline') {
  const whole = request[field], short = request[`${field}_digest`];
  if (whole !== undefined && short !== undefined) throw new Error(`Give ${field} or ${field}_digest, never both`);
  if (whole === undefined && short === undefined) throw new Error(`${field}_digest is required`);
  if (whole !== undefined) return digest(current) === digest(whole);
  if (typeof short !== 'string' || !/^[0-9a-f]{64}$/.test(short)) throw new Error(`${field}_digest must be a sha256 hex digest`);
  return digest(current) === short;
}

module.exports = { matches };
