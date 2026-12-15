# Startup Handshake Specification

## Purpose
Establish a resumable worker session before expensive or mutating phase work begins.

## Requirements

### Requirement: early-startup-progress

A worker with a declared progress plan SHALL complete required change or scope resolution before dispatching subagents, writing artifacts, or beginning analysis or review work. A worker whose phase declares no step machine SHALL return its startup progress event as soon as that resolution completes. A step-machine worker SHALL instead follow the first filed step pointer disclosed with its task and report the startup step id together with that step's id in its first progress event, per `sai/policies/stage-machine.md` § Step machines (and, for the plan workers, `sai/commands/plan/worker-common.md` § Report); its resumable handle is the one its coordinator captured from the creation call that carried its first task, held from launch and never taken from worker text.

#### Scenario: worker establishes a resumable handle
- **WHEN** required resolution completes
- **THEN** the worker SHALL have started no expensive or mutating work before it completed, and SHALL either return its startup progress event before that work or, on a step-machine phase, report the startup id together with the first filed step id
- **AND** the coordinator SHALL retain the resumable worker session it captured at creation for continuation

#### Scenario: resolution failure
- **WHEN** the worker cannot complete required resolution
- **THEN** it SHALL return the applicable terminal failure or cancellation result instead of a startup handshake, emitting no progress event
