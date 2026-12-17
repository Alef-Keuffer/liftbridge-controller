# Specification

Run `python3 -m http.server 8295 --bind 127.0.0.1` from the repository root
and open [Specification](http://127.0.0.1:8295/specification/). Stop with
Ctrl+C. It stays outside the Pages artifact.

The page quotes the captured `site/runs/src/SPEC.md`, never its own copy:
J1 and J2, Figure 2 with C1 and D1–D5, then M1–M3 (Figures 4–6) with
selected transitions, P1, D11, P2, P13, D12 and D20. Each item names the
id or transition it quotes, and the page stops with an error when SPEC.md
holds it in no place or in more than one. Each `SPEC.md:n` link opens that
line in the source inspector at the capture revision; a modified click
follows the GitHub permalink. Focusing or pointing at a transition
highlights its arrow in the diagram. Diagrams redraw in the chosen theme;
in the light theme their boundaries are drawn darker than Mermaid's
`neutral` default, to reach 3:1 against the page.

Run `node --test --test-name-pattern=Specification showcase/specification/browser.test.js`
for the browser checks: every quote against SPEC.md, keyboard order,
inspector return, contrast of text and figure boundaries in both themes
and phone width, offline.
