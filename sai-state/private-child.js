'use strict';

const fs = require('node:fs');
const path = require('node:path');

// All directories opened by a Plan run are direct children of its harness root.
// Check the boundary before statting the child or passing it to transfer.
// Returns the directory when it exists and is private, null when it is absent,
// and throws when the recorded path is outside the root or unsafe.
function privateChild(root, dir) {
  if (!root || !path.isAbsolute(dir) || path.resolve(dir) !== dir || path.dirname(dir) !== root) {
    throw new Error(`Recorded directory is outside the authorized SAI temp root: ${dir || '(missing path)'}`);
  }
  let stat;
  try { stat = fs.lstatSync(dir); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      (process.getuid && (stat.uid !== process.getuid() || (stat.mode & 0o077)))) {
    throw new Error(`Recorded directory is not a private SAI directory: ${dir}`);
  }
  return dir;
}

module.exports = { privateChild };
