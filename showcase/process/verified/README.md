# How the account was verified

`index.html` is Process's "How we verified this account" section (#318;
grader experience, Q37, Q40–Q43, Q46). It explains the CI checks on the
claims, the four independent reviews of [`../reviews/`](../reviews/README.md),
how their findings were resolved, and what they found and changed.

The page is written by hand from the four review records. Its counts carry
`data-scope` (`ada`, `java`, `rust`, `shared`) with `data-verdict` or
`data-outcome`, and each changed claim it names carries `data-claim`,
`data-scope` and `data-outcome`. `test_verified.py` checks them offline
against the records: the verdict and outcome counts of each scope, that
every section of a record has a resolution, that every claim whose
resolution is not `published` is named with that outcome, and that links to
the records resolve. After a new review or resolution, update the page and
run `python3 -m unittest discover showcase/process/verified`.
