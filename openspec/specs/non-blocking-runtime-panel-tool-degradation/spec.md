# non-blocking-runtime-panel-tool-degradation Specification

## Purpose
TBD: Define non-blocking behavior when a declared native panel tool is unavailable at runtime.

## Requirements

### Requirement: Declared panel-tool unavailability degrades presentation only

No coordinator SHALL call a native task-panel tool, so no panel-tool unavailability notice is recorded and no panel degradation state exists. Routed plans and the `sai-explore` list SHALL render no presentation through a panel.

#### Scenario: Routed panel rendering continues after unavailable tooling
- **WHEN** a routed plan or `sai-explore` would previously call a panel tool
- **THEN** no panel call is made, no degradation notice is printed, and the lifecycle continues without panel rendering
