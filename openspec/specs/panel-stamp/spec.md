# panel-stamp Specification

## Purpose
TBD - created by archiving change replace-emitted-on-with-validated-at. Update Purpose after archive.

## Requirements

### Requirement: Stamping needs no coordinator clock

The coordinator SHALL issue no wall-clock call for progress stamps, because no rendered list carries a stamp. Needs_input, failed, and cancelled leave no rendered state.

#### Scenario: Panel shares the prompt clock without new reads
- **WHEN** the coordinator handles a progress or terminal result
- **THEN** no stamp is rendered and no wall-clock call is made
