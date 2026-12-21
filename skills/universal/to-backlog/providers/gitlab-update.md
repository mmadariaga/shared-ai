# GitLab origin update

`read-update` takes the complete origin `reference` URL. Retain the returned
`baseline_digest` (it covers the entire baseline, including `updated_at`), and run `query-update`, `update` (with
the prepared `receipt`), and `recover-update` per their `--help`.

On glab authentication, permission or compatibility errors, retain the
draft and report the error without switching destinations or creating a replacement.

## Required note before approval

Only the reviewed titles and descriptions will change. Comments, state, boards, labels and assignments remain
unchanged. The adapter rereads immediately before PUT, but GitLab does not provide
an atomic compare-and-swap here; a concurrent edit after that read is still
possible.
