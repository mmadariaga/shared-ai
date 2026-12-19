# GitLab issue import

Requires authenticated `glab` with readable access to the issue's project.
Authentication, permission and compatibility errors remain blockers on this
same provider and destination.

The result includes canonical provenance, title, description, state, archived
state and all user comments (system activity notes are not comments). Preserve
retrieved content on `incomplete`; report the concrete failure and pending
comments.

When the result carries `native_dependency_status: unavailable`, show its
`native_dependency_notice` beside the source and explain that dependencies come
from written correspondence. A written marker alone never excuses an unread
native frontier: permission errors, missing items, malformed pages and failed
reads leave the import pending.
