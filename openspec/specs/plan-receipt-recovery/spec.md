# plan-receipt-recovery Specification

## Purpose

TBD - created by archiving change plan-run-does-not-complete. Update Purpose after archive.

## Requirements

### Requirement: The Plan coordinator requests a missing receipt once

When a `/sai-plan` report is marked `receipts: "absent"` and its step has checks, or when verification finds that an unmarked report lacks some receipts, the coordinator SHALL open the proof channel if it is not open and SHALL request the missing receipts from the same producer, once per report and without spending an attempt. When a report introduces commands the coordinator did not know, the coordinator SHALL approve them before the request, in every step turn. A marked report whose step has no checks SHALL get no request and no recorded reason.

#### Scenario: A marked report with checks gets one request

- **WHEN** a marked report arrives for a step that has checks
- **THEN** the coordinator requests its receipts once from the same producer and spends no attempt

#### Scenario: Plan RED introduces commands

- **WHEN** a Plan RED report of any step turn introduces commands and carries no receipts
- **THEN** the coordinator approves those commands and then requests their receipts

#### Scenario: A step without checks needs nothing

- **WHEN** a marked report closes an intermediate step, a hand-off, or the design contrast of the expert
- **THEN** the coordinator makes no request and records no reason

#### Scenario: Only some receipts arrive with the report

- **WHEN** an unmarked report carries only some of the receipts its checks need
- **THEN** verification detects the missing ones and the coordinator requests them once

#### Scenario: A receipt arrives and fails verification

- **WHEN** a requested receipt has an invalid signature, changed inputs, or a failed check
- **THEN** the existing verification rules apply unchanged

### Requirement: The Plan coordinator runs a check whose receipt never arrives

When the reply lacks all or part of the requested receipts, when the producer is gone, or when the proof channel cannot be opened, the coordinator SHALL make no further request, SHALL run each check still without a receipt itself, SHALL append the reason with its check and producer to `receipt-gaps.md` in the run directory, and SHALL continue. A check that fails in that run SHALL follow the rules of a failed check. The coordinator SHALL read `receipt-gaps.md` before the run closes and SHALL list each reason as a warning of the closing report. A missing receipt SHALL NOT abort the run and, under `--unattended`, SHALL produce no question and no stop.

#### Scenario: The reply lacks a receipt

- **WHEN** the reply to the request lacks a receipt, or the producer is gone
- **THEN** the coordinator runs that check itself, records the reason, makes no second request, and continues when the check passes

#### Scenario: The proof channel cannot be opened

- **WHEN** a marked report needs receipts and the proof channel cannot be opened
- **THEN** the coordinator requests no receipt, runs the checks itself, records the reason, and continues when they pass

#### Scenario: The coordinator's run fails

- **WHEN** a check fails in the coordinator's own run
- **THEN** the failure is handled as any failed check of that gate

#### Scenario: The closing report lists the reasons

- **WHEN** a run that recorded a reason closes, even after a compaction
- **THEN** the closing report lists each reason with its check and producer as a warning
