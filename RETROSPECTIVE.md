# Retrospective

We decided to do 3 different implementations in 3 different languages to compare the process and design created by AI from the same specs and documentation.

## What worked well

The use of the Matt Pocock's skill grill with docs to discuss our problem with the AI and to create context.

Defining the documentation first and only starting the implementations afterwards made it easy to keep all implementations aligned.

## What didn't work well

Token limits were a problem, especially when reviewing pull requests, as going through changes and alternatives spent more tokens than actually implementing the features.

## What would we improve

Standardizing agent skills from the start, and defining a workflow for the entire team would've made for a smoother developing experience.

## How collaboration between people and agents worked

Rather than keeping custom skills in `.github/skills/`, we used external `mattpocock-skills:*` plugin skills (such as `grill-with-docs`, `to-tickets`, `implement`, and `code-review`), with the exact skills used for each session recorded in `agent-log/`.

Our aproach for the project was to create the documentation together, and then each student generated their own code in his chosen programming language. Each feature became a ticket on github and we used Matt Pocock's implementation skill to implement the ticket.

Using different agents for different tasks was the most useful way to use tokens, as some models are better for reasoning and defining the work, and others for implementing it.

## Agent's mistakes and how they were caught

Some agent mistakes caught with other agents reviewing the PRs made by the team members.

Not a mistake but the AI implemented the tests using real time originally, which made them very slow. This was caught when we saw how mych it took to run the CI.

## Personal reflections

### Diogo Ferreira

### Alef Keuffer

### Luis Arruda

Fast programming, controlling the AI's context was hard, but once it was done the code was easily made in the three programming language

