# Switch the default site

GitHub Pages serves one of two sites at `/liftbridge-controller/`, and
Classic, the site at the `classic-baseline` tag, at
`/liftbridge-controller/classic/` in both cases (grader experience, Q15, Q16,
Q54). `showcase/build/build.py OUT VERSION --default classic|redesign`
builds either artifact. Pages deploys `redesign` by default since the
release; the footer of every redesigned page links to Classic.

- `redesign`: the redesigned report (`showcase/build/offline.py`) at the
  root, which opens Overview. Each top-level page of the current site, such
  as `player.html`, moves to its copy under `site/` with the same query and
  fragment, so every bookmark keeps working (Q50).
- `classic`: the committed `site/` at the root, as before the release.

## Switch without a revert

1. Open Actions, choose **Pages**, then **Run workflow** on `main`.
2. Choose `classic` to roll back, or `redesign`, and run it. Its deploy replaces the site
   until the next push to `main` touching `site/`, `showcase/` or the
   workflow.
3. To keep that choice on later pushes, change the fallback of `DEFAULT` in
   `.github/workflows/pages.yml` in one pull request. No redesign pull
   request is reverted.
4. Check the root, `classic/player.html?run=s1_main#step=5`, and one
   bookmark from `showcase/build/bookmarks.json` at the root.

## Rehearsal

`browser.test.js` builds both artifacts, serves each under
`/liftbridge-controller/` in a fresh Chrome profile, and checks that:

- every bookmark in `showcase/build/bookmarks.json` shows what it recorded at
  the root, in both states, and loads at `classic/` without errors, keeping
  its address (Classic predates some recorded views, so what it shows is not
  compared);
- the redesigned root opens Overview, and every stop of the guided
  demonstration loads with external requests blocked.

```sh
node --test showcase/deployment/browser.test.js
```
