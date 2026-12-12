'use strict';

const crypto = require('node:crypto');
const { splitCustomizations } = require('./managed-customizations');

function digest(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function matchesManagedIdentity(bytes, retirement) {
  const hashes = retirement.managedHashes || retirement.acceptedHashes;
  if (hashes.includes(digest(bytes))) return true;
  if (!retirement.managedBodyHashes || !retirement.tunableKeys) return false;
  // Lazy loading avoids the installer/uninstaller dependency cycle.
  const { stripTunableLines } = require('./install-flow');
  return retirement.managedBodyHashes.includes(digest(stripTunableLines(bytes, retirement.tunableKeys)));
}

// A retirement that names a successor may carry user text below the
// customization marker. Compare the managed portion as well, so text the
// install is about to carry into the successor does not hide a managed copy.
// The managed file ends at the marker line and may include its line ending.
function recognizedRetirement(bytes, retirement) {
  if (matchesManagedIdentity(bytes, retirement)) return true;
  if (!retirement.customizationsTo) return false;
  const split = splitCustomizations(bytes.toString('utf8'));
  if (!split.hasMarker) return false;
  const candidates = [split.managed];
  if (split.suffix.startsWith('\r\n')) candidates.push(`${split.managed}\r\n`);
  else if (split.suffix.startsWith('\n')) candidates.push(`${split.managed}\n`);
  return candidates.some(candidate => matchesManagedIdentity(Buffer.from(candidate, 'utf8'), retirement));
}

module.exports = { recognizedRetirement };
