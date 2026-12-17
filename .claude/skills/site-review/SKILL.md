---
name: site-review
description: Visual review of every page of the report site by fresh reviewers, from screenshots at the eight Q47b viewports in light and dark, filing one needs-triage issue per confirmed finding. Use before a pull request that changes showcase/ or site/ merges, and before a release. Usage /site-review.
---

# /site-review

The page lint (`showcase/build/lint/`) fails on what a rule can express. This review catches the rest: what a reader sees. The decisions are in `docs/grilling/2026-12-17-site-polish-checks.md`, Q4, Q5 and Q6.

Claude Code reads this skill from `.claude/skills/site-review/` and Codex (`$site-review`) from `.agents/skills/site-review/`, a symlink to it. Run every command from the repo root. The review stays out of CI, and nothing it writes is committed: the screenshots and the raw reviews live in a temporary folder.

## 1. Screenshot every page

```sh
out=$(mktemp -d)
node .claude/skills/site-review/screenshots.js "$out"
```

It builds the offline report (`showcase/build/offline.py`, the artifact Pages deploys), serves it locally and loads each page in headless Chrome (set `CHROME` if it is not found) at the eight viewports of grader experience Q47b, in light and dark. It writes `$out/<page>/<width>x<height>-<theme>-<tile>.png`: one tile per 3000 CSS pixels of the page's height, up to five. A page longer than five tiles is cut, so its end is not reviewed. A run takes about six minutes.

## 2. One fresh reviewer per group

Count the tiles of each page with `for d in "$out"/*/ "$out"/*/*/; do echo "$d $(ls "$d"*.png 2>/dev/null | wc -l)"; done`. Group the pages by section, the first folder of the page path, so that a group holds at most about 100 tiles: a reviewer given more loses the early tiles from its context before it writes them up. A section with more tiles is split by page, and a single page with more is split by viewport. A run of 2026-12-17 needed about ten groups for the 846 tiles of 24 pages.

Start one fresh subagent per group, all in parallel (Claude Code `Agent`, Codex `spawn_agent`). Give each one only its page folders in `$out`, the checklist below, the report format and its notes file `$out/review-<group>.md`. Do not give it the code, the diff or a suspicion of your own: a reviewer handed a hypothesis tends to confirm it. Tell it to review one page at a time, to open every tile of the page at every viewport and in both themes, to append each finding to its notes file as soon as it sees it, and to end with the notes file's content and the number of tiles it opened. A reviewer that says it lost tiles from its context leaves those pages unreviewed: give them to a new reviewer.

The checklist:

1. **Readability**: text too small, too long a line, too little spacing, text over an image or a line.
2. **Raw syntax**: Markdown, HTML, JSON or template syntax shown in place of its rendering.
3. **Hierarchy**: headings, labels and emphasis that do not show what is most important or what belongs to what.
4. **Alignment**: columns, cards, controls or margins out of line with their neighbours.
5. **Truncation**: text, code, tables, diagrams or controls cut off, overlapping or wrapping badly.
6. **Sticky context**: a long table or list whose header, or a section whose title, scrolls out of view while its rows are read.
7. **Empty states**: an empty band, an empty panel, a placeholder ("Loading…") or a control that does nothing without saying why.
8. **Dark mode legibility**: text, lines, diagram labels or focus marks hard to see in dark mode.

The report format, one finding per entry:

```
page: <page folder>
at: <viewports and themes where it shows, e.g. 390x844 light and dark>
tiles: <the tile files that show it>
item: <checklist item>
seen: <what is wrong, in one or two sentences>
rule: <the lint rule that could catch it, in one line, or "none">
```

## 3. Confirm

For each finding, open the tiles it names and keep it only if you see the defect yourself. Then drop a finding that an open issue already covers:

```sh
gh issue list --state open --limit 200 --json number,title,body
```

Merge findings that are one defect seen on several pages or viewports.

## 4. File

File one issue per confirmed finding:

```sh
gh issue create --label needs-triage --assignee @me --title "<page>: <defect>" --body-file <file>
```

The body names the page, the viewports and themes, the checklist item and what is seen, says it was found by `/site-review` at `git rev-parse --short HEAD`, and ends with the line `rule: <the rule>` when a lint rule of `showcase/build/lint/rules/` could catch it (site polish, Q4: such a finding becomes a rule). No screenshot is attached or committed.

## 5. Report and clean up

Report each group's number of findings, the confirmed ones with their issue links, and the dropped ones with the reason, then remove the folder: `rm -rf "$out"`.
