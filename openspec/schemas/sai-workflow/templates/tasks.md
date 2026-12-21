## Step 1: <!-- Title -->

- [ ] Step 1: <!-- Title -->

**Tests**:
<!-- Step with tests: leave this field empty. The plan RED assigns the tests of the step in its report, and a deterministic write-back fills it with Markdown bullets (- <test path> :: <test name>, with " [regression guard]" for a test that passes before and after) and adds **Test Command** right below; never write them by hand. -->

## Step 2: <!-- Title -->

- [ ] Step 2: <!-- Title -->

**Files Affected**:
<!-- Step without tests (documentation, prompts, configuration, glue code). Markdown bullets: - <A|M|D|R> <path>, one entry per line; R uses <source> -> <destination>. Preserve None when empty. -->

**What Changes**: <!-- what changes in each file -->

**Closure criterion**: <!-- one checkable sentence that states when the step is done -->

## File Manifest

<!-- Written by file-manifest.js fold: the net fold of the Files Affected of the steps without tests as Markdown bullets (- <token> <path> (Step N)), one entry per line, or exactly: None — no files affected, or None — every file passes through the plan RED -->

## Implementation Context

**Test Command**:
<!-- `runnable suite command` then `parameterised scoping idiom` (two code spans), or None — no test runner in this project -->

<!-- Write-time authority: sai/commands/design/steps/tasks.md ## Generate tasks.md -->
