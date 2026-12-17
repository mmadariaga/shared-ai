# GitLab origin update

`read-update` takes the complete origin `reference` URL. Retain the entire
returned baseline, including `updated_at`, and run `query-update`, `update` (with
the prepared `receipt`), and `recover-update` per their `--help`.

Before common confirmation, explain: only this origin issue's title and
description will change. Comments, state, boards, labels and assignments remain
unchanged. The adapter rereads immediately before PUT, but GitLab does not provide
an atomic compare-and-swap here; a concurrent edit after that read is still
possible. On glab authentication, permission or compatibility errors, retain the
draft and report the error without switching destinations or creating a replacement.
