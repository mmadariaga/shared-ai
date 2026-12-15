'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const path = require('path');

const REPO_ROOT = path.join(__dirname, '..');
function available(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 10000 });
  return !result.error && result.status === 0;
}

function runPowerShell(script, timeout = 15000) {
  const encodedCommand = Buffer.from(script, 'utf16le').toString('base64');
  return spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedCommand], {
    cwd: REPO_ROOT,
    encoding: null,
    timeout,
  });
}

const BASH_AVAILABLE = available('bash', ['--noprofile', '--norc', '-c', 'exit 0']);
const PWSH_AVAILABLE = available('pwsh', ['-NoProfile', '-NonInteractive', '-Command', 'exit 0']);

const MESSAGE_BASE = [
  `feat: literal café with "double", 'single', $cash, and \`backticks`,
  '',
  'Body: 日本語 stays literal.',
  "'@",
].join('\n');

const MESSAGE_CASES = [
  { name: 'without a final LF', value: MESSAGE_BASE },
  { name: 'with a final LF', value: `${MESSAGE_BASE}\n` },
];

function bashSingleQuotedWord(value) {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function powershellMessageAssignment(value) {
  const lines = value.split('\n')
    .map(line => `  '${line.replace(/'/g, "''")}'`)
    .join('\n');
  return [
    '$message = [string]::Join("`n", [string[]]@(',
    lines,
    '))',
  ].join('\n');
}

for (const { name, value } of MESSAGE_CASES) {
  test(`Bash printf transport preserves literal message ${name}`, {
    skip: BASH_AVAILABLE ? false : 'Bash is unavailable in this environment',
  }, () => {
    const script = [
      'set -e -o pipefail',
      `message=${bashSingleQuotedWord(value)}`,
      `printf '%s' "$message" | node -e 'process.stdin.pipe(process.stdout)'`,
    ].join('\n');
    const result = spawnSync('bash', ['--noprofile', '--norc', '-s'], {
      cwd: REPO_ROOT,
      encoding: null,
      timeout: 10000,
      input: Buffer.from(script, 'utf8'),
    });

    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr.toString('utf8'));
    assert.deepEqual(result.stdout, Buffer.from(value, 'utf8'));
  });

  test(`PowerShell 7 ProcessStartInfo preserves literal message ${name}`, {
    skip: PWSH_AVAILABLE ? false : 'PowerShell 7 is unavailable in this environment',
  }, () => {
    const script = [
      powershellMessageAssignment(value),
      "$psi = [System.Diagnostics.ProcessStartInfo]::new('node')",
      '$psi.UseShellExecute = $false',
      "$psi.WorkingDirectory = (Get-Location).Path",
      '$psi.RedirectStandardInput = $true',
      '$psi.RedirectStandardOutput = $true',
      '$psi.RedirectStandardError = $true',
      '$psi.StandardInputEncoding = [System.Text.UTF8Encoding]::new($false)',
      "$psi.ArgumentList.Add('-e')",
      "$psi.ArgumentList.Add('const chunks = []; process.stdin.on(\"data\", chunk => chunks.push(chunk)); process.stdin.on(\"end\", () => process.stdout.write(Buffer.concat(chunks).toString(\"base64\")))')",
      '$process = [System.Diagnostics.Process]::Start($psi)',
      '$stdoutTask = $process.StandardOutput.ReadToEndAsync()',
      '$stderrTask = $process.StandardError.ReadToEndAsync()',
      '$process.StandardInput.Write($message)',
      '$process.StandardInput.Close()',
      '$process.WaitForExit()',
      'if ($process.ExitCode -ne 0) { [Console]::Error.Write($stderrTask.GetAwaiter().GetResult()); exit $process.ExitCode }',
      '[Console]::Write($stdoutTask.GetAwaiter().GetResult())',
    ].join('\n');
    const result = runPowerShell(script);

    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr.toString('utf8'));
    assert.deepEqual(Buffer.from(result.stdout.toString('ascii'), 'base64'), Buffer.from(value, 'utf8'));
  });
}

test('Bash message pipeline stops dependent work and exposes a failed child status', {
  skip: BASH_AVAILABLE ? false : 'Bash is unavailable in this environment',
}, () => {
  const script = [
    'set -e -o pipefail',
    `message=${bashSingleQuotedWord(MESSAGE_BASE)}`,
    `printf '%s' "$message" | node -e 'process.stdin.resume(); process.stdin.on("end", () => process.exit(7))'`,
    `node -e 'process.stdout.write("DEPENDENT")'`,
  ].join('\n');
  const result = spawnSync('bash', ['--noprofile', '--norc', '-s'], {
    cwd: REPO_ROOT,
    encoding: null,
    timeout: 10000,
    input: Buffer.from(script, 'utf8'),
  });

  assert.ifError(result.error);
  assert.equal(result.status, 7);
  assert.equal(result.stdout.length, 0);
});

test('PowerShell ProcessStartInfo stops dependent work and exposes the child exit code', {
  skip: PWSH_AVAILABLE ? false : 'PowerShell 7 is unavailable in this environment',
}, () => {
  const script = [
    powershellMessageAssignment(MESSAGE_BASE),
    "$psi = [System.Diagnostics.ProcessStartInfo]::new('node')",
    '$psi.UseShellExecute = $false',
    "$psi.WorkingDirectory = (Get-Location).Path",
    '$psi.RedirectStandardInput = $true',
    '$psi.RedirectStandardOutput = $true',
    '$psi.RedirectStandardError = $true',
    '$psi.StandardInputEncoding = [System.Text.UTF8Encoding]::new($false)',
    "$psi.ArgumentList.Add('-e')",
    "$psi.ArgumentList.Add('process.stdin.resume(); process.stdin.on(\"end\", () => process.exit(7))')",
    '$process = [System.Diagnostics.Process]::Start($psi)',
    '$stdoutTask = $process.StandardOutput.ReadToEndAsync()',
    '$stderrTask = $process.StandardError.ReadToEndAsync()',
    '$process.StandardInput.Write($message)',
    '$process.StandardInput.Close()',
    '$process.WaitForExit()',
    'if ($process.ExitCode -ne 0) { exit $process.ExitCode }',
    "$dependent = [System.Diagnostics.ProcessStartInfo]::new('node')",
    '$dependent.UseShellExecute = $false',
    '$dependent.RedirectStandardOutput = $true',
    "$dependent.ArgumentList.Add('-e')",
    "$dependent.ArgumentList.Add('process.stdout.write(\"DEPENDENT\")')",
    '$next = [System.Diagnostics.Process]::Start($dependent)',
    '$next.WaitForExit()',
    '[Console]::Write($next.StandardOutput.ReadToEnd())',
  ].join('\n');
  const result = runPowerShell(script);

  assert.ifError(result.error);
  assert.equal(result.status, 7, result.stderr.toString('utf8'));
  assert.equal(result.stdout.length, 0);
});
