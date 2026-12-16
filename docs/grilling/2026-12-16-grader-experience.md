# Grilling record — Reviewing the lift bridge independently

Held on 2026-12-16 by Alef Keuffer in T3 Code with Codex (GPT-6.3-astra), using `grill-with-docs`, `grilling` and `domain-modeling`. Cite questions as “Grader experience, Q1”.

The [assignment](../assignment/brief.md) gives equal weight to product and process. The repository opens with setup instructions, and the [earlier site design](2026-12-10-site-for-grading.md) leaves the process evidence on GitHub. How can a teacher assess both without a presenter?

## Decisions

| # | Decision | Notes |
| :- | :- | :- |
| Q1 | Design first for a teacher reviewing the project independently. Give the oral demonstration its own guided route. | Revises Site for grading Q1. |
| Q2 | Reconsider the README, navigation, visual identity and content hierarchy across the site. Preserve the player, comparison, traceability and model-checking capabilities. | [ADR-0015](../adr/0015-showcase-replays-captured-runs.md) governs replay. |
| Q3 | Use the lift bridge to show how the team worked from one specification, built three implementations, checked them independently and took responsibility for decisions. | |
| Q4 | Give every assessment criterion an obvious destination. Keep grades and percentages off the site. | [Assignment section 9](../assignment/brief.md). |
| Q5 | Present the engineering process on the site, including a timeline, individual contributions, consequential decisions and corrections to agent work. Link to the original evidence and preserve each student's own account as authoritative. | Revises Site for grading Q5. |
| Q6 | Make the bridge the visual centrepiece. Draw on engineering diagrams and operational signals, keep technical text readable and use motion and figures only where they explain the work. | |
| Q7 | Make the README an executive summary with a bridge visual, results, team responsibilities, links to the site and deliverables, and commands for all three implementations. Link the site from GitHub About. | The website is the interactive report. |
| Q8 | Provide persistent navigation to Overview, Specification, Simulation, Verification, Process and Demonstration. Keep the specialised tools and direct links to the original documents. | |
| Q9 | Open with the central claim, a short introduction, links to the simulation and process, and the animated S1 replay. Show implementation, scenario and execution counts from the capture with its date and commit available. | |
| Q10 | Walk through the problem, specification, three implementations, verification, human contributions and lessons learned. Give a concrete example and a route to more detail at each step. | |
| Q11 | Explain the architecture, three state machines, selected requirements and decisions visually. Extract diagrams and requirements from the source documents where practical. | SPEC.md remains authoritative. |
| Q12 | Show each student's responsibilities, decisions, at least two documented corrections or rejections of agent work, selected pull requests and reviews, and personal reflection. | |
| Q13 | Pin execution evidence to the captured commit. Use current reviewed documentation on main for process evidence. Label both sources and derive counts where practical. | Replaces the earlier use of the capture commit for process documents. |
| Q14 | Explain every deliverable on the site, with GitHub links for deeper inspection and reproduction. Support the oral discussion locally with unreliable internet. | |
| Q15 | Preserve the complete current static site independently at `/liftbridge-controller/classic/`, including its own scripts, styles, captured runs and captured sources. Keep a Git reference for recovery. | The baseline tree is at `557a95fd2934`. The original site retains its external dependencies. |
| Q16 | Open the redesigned site by default. Put a discreet “Classic version” link in the footer and keep the original directly bookmarkable. | |
| Q17 | Redesign all pages consistently, including the player, comparison, traceability and model pages. Preserve the existing functionality and underlying logic. | |
| Q18 | Use an engineering publication style for overview, specification and process, and a control room style for simulation and verification. Share navigation, typography and colours. | |
| Q19 | Make a more detailed bridge illustration the visual centrepiece. Drive operational indications and movement from captured events. | |
| Q20 | Make the redesigned presentation fully usable offline, including diagrams, captured sources, replay and the demonstration. External GitHub destinations still require connectivity. | Classic stays unchanged. |
| Q21 | Prototype the homepage and simulation page first. Review both visually with the team before extending the design to the remaining pages. | |
| Q22 | Follow S5 from P1 through T5 and T6, the expected log, all three implementations, the observed wait for SpanClear before Release, and both checker results. Explain why the long stay puts this run outside P4's waiting bound. | [S5 expected log](../../scenarios/s5_car_stays.expected.txt). |
| Q23 | Let readers step through S5 with the scene, requirement, transition and log line in sync. Allow pausing, opening source and continuing in the full player at the same event. | |
| Q24 | Feature S3 in “When two events race”. Compare the two observed outcomes side by side and distinguish them from all permitted alternatives. | At capture `66a6c80`, 29 runs matched alternative 2 and Ada run 8 matched alternative 3. Alternatives 1 and 4 were unobserved. |
| Q25 | Give expected logs, whole-log safety checks, unit tests, TLC, GNATprove and human review a verification matrix. For each, explain scope, assumptions, limits and evidence. Explain where deterministic tests and model checking are needed. | [Test criteria](../../TEST.md#1-criteria). |
| Q26 | Use existing mutant models to show a deliberate defect, a counterexample and the property that exposes it. | Leave the controllers and frozen specification unchanged. |
| Q27 | Guide presenters through S1, S5, S3, S14, S20, language comparison, verification with a counterexample, and human decisions and corrections. Start scenarios at relevant events and let presenters jump or skip stops. | |
| Q28 | Offer presenter notes hidden by default. Give the point to communicate, relevant ids, evidence to inspect and a likely technical question. | |
| Q29 | Organise Process around the team, working practices, timeline, design decisions, agent mistakes and retrospective. Each student kept their implementation. Alef reports no rotation between students and confirms separate agent roles for Ada/SPARK. | [ADR-0007](../adr/0007-three-implementations-one-owner-each.md) describes a change of phase as rotation. Distinguish the plan from actual practice. |
| Q29a | Describe shared specification work, continuous ownership by language and agent roles where documented. Do not claim formal student rotation. | Alef reports the group's agreement that if a single canonical implementation is required, it is Ada/SPARK. |
| Q30 | Use a weekly timeline of documented milestones, including work that overlapped, such as the Rust skeleton preceding the freeze. | |
| Q31 | Illustrate the workflow interactively. Check claims against each implementation's records before describing a practice as shared. | |
| Q31a | Show the shared relationship between specification, expected logs, implementations and verification once. Describe each owner's actual workflow separately using logs and personal reflections. Omit unsupported claims. | |
| Q32 | For each example, show the proposal, defect, how and by whom it was found, outcome and original evidence. Distinguish authorship from detection. | |
| Q32a | Feature Alef's safety-checker timing helper and GNATprove investigation, Diogo's waiting-car ordering and run limit and T20 confirmation fixes, and Luís's road occupancy and give-up race corrections. Discuss rejected PR #41 separately as a tooling decision. | [Safety checker](../../agent-log/2026-12-02-1741Z-shared-safety-checker.md), [proof](../../agent-log/2026-12-10-2048Z-ada-log-writer-proof-steps.md), [Java driver](../../agent-log/2026-12-09-2058Z-pr181-java-driver-review-fixes.md), [Java S2](../../agent-log/2026-12-09-2250Z-pr184-java-s2-review-fixes.md), [Rust S1](../../agent-log/2026-12-07-0743Z-rust-s1-passes.md), [Rust give-up](../../agent-log/2026-12-07-0811Z-rust-give-up.md), [role enforcement](2026-12-02-role-fencing.md). |
| Q33 | Connect the give-up wording, confirmation rule, formal model, implementation reviews and S3 replay in a cross-team case study. | |
| Q34 | Generate changing process metrics during deployment and keep the dated, commit-labelled data with the offline site. Count dated log entries, since a session can have several. Include GitHub metrics only when reliably verifiable. | Preserve historical numbers in the original reflections. |
| Q35 | Present the shared retrospective and each student's original writing verbatim with individual navigation. | |
| Q36 | Give difficulties, consequences, changes and unresolved issues prominent space, including review cost, different workflows, token limits, test duration and specification ambiguity. | |
| Q37 | Use automation and/or agents for the Process page factual check. There is no time for an additional sign-off by each student. | |
| Q38 | Present the implementations equally and select Ada/SPARK by default for demonstrations. State in the README and team section that the group designates Ada/SPARK if assessment requires one implementation. | SPEC.md remains authoritative. |
| Q39 | Generate the Process presentation from structured records. Cite evidence for each substantive historical claim, including dates, milestones, contributions, workflows and corrections. Make the evidence easy for graders to see and inspect. | |
| Q40 | Combine deterministic CI checks, independent comparison of claims with original sources, and resolution of disagreements before publication. Review substantive changes again. | No extra per-student sign-off. Existing PR review requirements remain. |
| Q41 | Use four fresh review contexts, one for each implementation and one for shared claims, chronology, specification evolution and assignment alignment. Require cited findings and have the author resolve them. | Run these reviews during development, outside GitHub Actions. |
| Q42 | Publish supported claims, narrow partially supported claims, correct or remove contradictions, and omit unverifiable claims. Attribute personal accounts and preserve their wording. | |
| Q43 | Regenerate affected content and metrics when relevant documents change. Check sources, references and freshness in CI. Flag changes to source passages for renewed agent review of the affected narrative. | Execution evidence remains pinned to the capture. |
| Q44 | Include “About this site” explaining execution data, computed statistics, review of historical claims, AI assistance, student authorship and how to inspect and reproduce the evidence. | |
| Q45 | Put recognisable evidence links beside significant claims throughout the site. Open the relevant passage in the site where available, with a GitHub permalink. | |
| Q46 | Give Process a visible “How we verified this account” section. Explain the checks and review method. Report actual findings and corrections only after review. | |
| Q47 | Require publication-quality typography, a distinctive and accurate bridge, consistent navigation, readable layouts on a 1366×768 projector, desktop and phone, keyboard access, visible focus, contrast and reduced motion. Keep the bridge, event and controls together on desktop. | The homepage should convey the project's significance within thirty seconds. |
| Q47a | Pause replay for focused source inspection and return to the same scenario, implementation, run and step. Allow side-by-side inspection where space permits. Apply the same focus principle to comparison, verification and traceability. | |
| Q47b | Check layouts at 360×740, 390×844, 1366×650, 1366×768, 1440×900, 1920×1080 and above Full HD. Test high-density MacBook rendering separately from available layout space. Check visual regressions, keyboard controls, scrolling, clipping and overlap in browsers. | Proposed test sizes for the additional checks are 2560×1600 CSS pixels and 1728×1117 CSS pixels at 2× density (3456×2234 rendered pixels). |
| Q48 | Support light and dark themes with system preference detection, a persistent manual override and readable diagrams in both. | |
| Q49 | Keep HTML, CSS, JavaScript and Python. Generate static documentation, evidence and metrics deterministically. Bundle required third-party resources locally with licences. | Choose for reproducibility and offline use independently of schedule. |
| Q50 | Preserve existing links for scenarios, implementations, steps, sources and comparisons. Protect behaviour with regression tests, verify layouts in browsers and exercise the offline site from an empty cache with external access blocked. | |
| Q51 | Sequence Classic and regression protection, two prototypes, visual review, shared design and offline infrastructure, specification and verification walkthroughs, Process and evidence, independent checks, guided demonstration, then README, discoverability and final checks. | Preserve the current public experience during development. |
| Q52 | Give each implementation ticket its own pull request. | |
| Q52a | Develop outside the published directory. Review locally and run CI for both versions. Merge individual PRs into main, using stacks for dependencies, then change the default deployment in one release PR. | The repository is public. Unfinished pages stay outside the Pages artifact. |
| Q53 | Plan for the full scope. No time-based reduction is needed. | |
| Q54 | Provide a way to restore Classic as the default deployment without reverting the individual redesign PRs. Keep its direct URL available. | |
| Q55 | Retain the full redesign, iterate on the two prototypes and verify quality before release. | |

## Handoff for ticket planning

Alef confirmed the design on 2026-12-16. The following groups connect the decisions to existing evidence and dependencies. They do not prescribe ticket sizes. Under [ADR-0015](../adr/0015-showcase-replays-captured-runs.md) the showcase belongs to the Ada/SPARK owner's test-driver role. [ADR-0016](../adr/0016-separate-execution-and-process-evidence.md) explains the added generation step and the two revisions. Use [SPEC.md](../../SPEC.md) for bridge requirements and [TEST.md](../../TEST.md) for test criteria. Keep the freeze intact.

| Stage | Decisions | What to verify |
| --- | --- | --- |
| Preserve the working site | Q15–Q17, Q50, Q52–Q54 | Open Classic directly, follow a deep link and replay its own captured run independently of redesigned assets. Preserve the existing local live mode separately from static replay. |
| Review the two prototypes | Q1–Q10, Q18–Q21, Q47–Q48, Q55 | Review the homepage and dense player together before rolling out the design. At laptop height keep the current event, scene, diagram and controls readable. Let the log follow the event while Step stays in place. Return from inspection to the same event. |
| Establish shared infrastructure | Q8, Q13–Q14, Q20, Q34, Q43, Q45, Q49–Q52a | Exercise both versions in CI. Check navigation, themes, evidence links and local HTTP replay with no external network. The current [Pages workflow](../../.github/workflows/pages.yml) publishes all of `site/` and stamps top-level HTML only. Keep the redesign outside that artifact until release. |
| Explain the engineering | Q11, Q22–Q26, Q33 | Use the [capture summary](../../site/runs/summary.json) for results. At `66a6c80` the three implementations each ran 19 scenarios over 28 executions. In S5 step from BarriersDown through SpanClear and Release to Motor(Raise). Compare S3's observed alternatives against the [expected log](../../scenarios/s3_give_up_race.expected.txt). Explain T19 and T35 coverage. Distinguish the [BrokenBarriers counterexample](../../site/runs/model/BrokenBarriers.json) from witness traces of the unchanged model. |
| Build and verify Process | Q5, Q12–Q13, Q29–Q46 | Use [agent instructions](../../AGENTS.md), [individual entries](../../agent-log/), [overview](../../AGENT_LOG.md), [decisions](../adr/) and [reflections](../../RETROSPECTIVE.md). Check required fields, references, dates, ids and counts. Exercise a changed source passage and show which claim needs review. Resolve findings from the four reviews before reporting outcomes. |
| Rehearse the demonstration | Q27–Q28, Q38, Q47–Q50 | Check jumping between stops, optional notes and resuming playback offline. S14 shows an unconfirmed raise followed by an alarm. S20 revisits the S5 wait during three openings. |
| Publish and recover | Q7, Q16, Q38, Q50–Q55 | Check README commands and links, GitHub About, all eight display configurations and previous deep links. Verify the default deployment can switch back to Classic while the original Classic address keeps working. |

Use the [stacked PR conventions](../agents/stacked-prs.md) when one change depends on another. Keep the final deployment switch separate from implementation PRs. No implementation or ticket creation was part of this design session.
