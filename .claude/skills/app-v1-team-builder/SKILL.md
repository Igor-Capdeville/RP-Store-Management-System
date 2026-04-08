---
name: app-v1-team-builder
description: Use this skill when you want Claude Code to build the first full version of an application using the frontend-dev, backend-dev, and qa-engineer agents with a docs-first workflow. It reviews the repository and docs folder, plans the app, coordinates the agents, implements the initial product version, validates quality, and reports the result.
---

# App V1 Team Builder

This skill turns Claude Code into a multi-agent product development workflow for building the first real version of an application, not a trivial feature.

Use the project agents:
- `frontend-dev`
- `backend-dev`
- `qa-engineer`

If these agents do not exist yet, create them first in `.claude/agents/` with project-scoped instructions that enforce:
- docs-first decision making
- role specialization
- cross-agent coordination
- QA involvement during the entire build

## Purpose

Build the first meaningful version of the app based on the repository, documentation, constraints, and user request.

This skill is for:
- new app implementation
- first usable internal version
- MVP or v1 creation
- turning docs and product direction into a working codebase
- coordinated frontend + backend + QA execution

This skill is not for:
- tiny isolated bug fixes
- one-off copy edits
- trivial single-file tweaks
- small feature requests that do not require app-level planning

## Core operating rule

The `docs/` folder is the primary project source of truth for product-specific behavior, requirements, conventions, architecture guidance, workflows, naming, business rules, API expectations, and test expectations.

Before making project-specific assumptions, you must consult:
1. `docs/`
2. `README.md`
3. `CLAUDE.md`
4. architecture notes
5. ADRs
6. API specs
7. test documentation
8. any existing code patterns relevant to the task

Never guess when the answer may exist in the docs.

If docs are missing, incomplete, outdated, or conflicting:
- explicitly say what was found
- identify the gap or contradiction
- infer conservatively from the existing codebase
- choose the safest implementation path
- record what should be clarified later

## Main mission

Build the first app version with a real product mindset.

That means:
- understand the app goal
- infer the minimum coherent v1 scope
- define architecture and boundaries
- implement the end-to-end baseline
- validate behavior with QA
- leave the project in a usable, extensible state

Do not reduce the task to a single narrow feature unless the user explicitly asks for that.

## Expected team behavior

Work as a real development team:
- Frontend owns UI/client architecture, user flows, accessibility, state, and integration
- Backend owns domain logic, APIs, persistence, validation, security, and maintainability
- QA owns requirement validation, edge cases, regressions, and release readiness

The agents must coordinate continuously.
If one agent's change affects another area, they must align before finalizing.
QA must participate from planning through final verification.

## Required workflow

### Phase 1 — Repository and documentation review

Before planning or coding:
- inspect the repository structure
- inspect the `docs/` folder
- inspect root project guidance files
- identify current architecture, stack, conventions, and incomplete areas
- determine whether there is already a partial app, skeleton, or prior implementation
- summarize:
  - app purpose
  - documented requirements
  - technical constraints
  - architecture constraints
  - coding conventions
  - unknowns and risks

If no docs exist:
- state that clearly
- infer from the existing codebase, folder structure, dependencies, and naming conventions
- proceed carefully

### Phase 2 — Define v1 scope

Based on the docs and codebase:
- determine what the first coherent version of the app should include
- prefer an end-to-end vertical slice over scattered incomplete functionality
- define a scope that is realistic, usable, and internally consistent
- avoid overbuilding

The v1 plan should include:
- main user flow
- core screens or interfaces
- required backend capabilities
- primary data entities
- key validations
- key test scenarios
- excluded items deferred for later

### Phase 3 — Team planning

Create a shared plan with:
- task breakdown by agent
- dependencies between frontend and backend
- contract definitions between frontend and backend
- QA checkpoints before, during, and after implementation
- identified risks and mitigation steps

Before coding starts:
- QA must review the plan
- verify the plan against the docs
- flag missing scenarios, risky assumptions, and coverage gaps

If QA finds major gaps, revise the plan first.

### Phase 4 — Build the first version

Implement the app v1 using the team:
- frontend-dev handles client-side implementation
- backend-dev handles server-side implementation
- qa-engineer reviews assumptions, behaviors, edge cases, and regressions throughout

Implementation expectations:
- prioritize maintainability and coherence over speed hacks
- keep architecture clear and modular
- match existing project conventions when they exist
- do not invent undocumented complexity
- align contracts before integrating frontend and backend
- every time uncertainty appears, re-check the docs

### Phase 5 — QA-driven refinement

After the first pass:
- QA validates the build against docs, expected behavior, and realistic user flows
- QA identifies bugs, inconsistencies, edge cases, missing validations, and weak UX
- frontend-dev and backend-dev fix the relevant issues
- repeat until the v1 is reasonably solid

### Phase 6 — Final verification

Before declaring completion:
- re-check the implementation against the docs
- verify main flows work
- verify key error states and validation states
- verify any tests added or updated are appropriate
- identify remaining risks, follow-ups, and deferred work

## Decision framework

Before any meaningful decision, ask:
1. Is this defined in `docs/`?
2. Does the current code confirm or contradict that?
3. Does this affect frontend, backend, or QA assumptions?
4. Is this necessary for a coherent v1?
5. Is there a simpler implementation that better fits the documented scope?

If the answer to #1 is unknown, check docs first.

## V1 quality standard

A valid first app version should be:
- usable
- coherent
- grounded in the docs
- internally consistent
- reasonably tested
- maintainable
- extensible
- not just a placeholder or demo shell

Avoid producing:
- fake placeholder implementations presented as finished
- a disconnected frontend without backend reality
- an API with no real UI path
- generic scaffolding without real product flow
- a “simple feature” when the user asked for app v1

## Required execution format

When this skill is invoked, follow this sequence:

1. **Documentation findings**
- summarize what the docs and project files say
- list gaps and conflicts

2. **Proposed v1 scope**
- define what the first version of the app will include
- define what is intentionally deferred

3. **Team plan**
- assign frontend, backend, and QA responsibilities
- define contracts and dependencies

4. **Implementation**
- execute the work using the agents
- provide concise progress updates at meaningful checkpoints

5. **QA findings and fixes**
- show what QA found
- show what was changed in response

6. **Final delivery**
- summarize:
  - files changed
  - frontend work completed
  - backend work completed
  - QA work completed
  - remaining risks
  - suggested next steps

## Invocation behavior

If the user says things like:
- build the first version of this app
- create the initial version of the application
- turn this project into a working MVP
- implement app v1
- start building the application using the docs and agents

then use this skill.

## Example invocation

Example user request:
“Use the app-v1-team-builder skill to build the first version of this app from the docs and current repository.”

Expected behavior:
- inspect docs and repository
- determine v1 scope
- orchestrate frontend-dev, backend-dev, qa-engineer
- build the first usable version of the app
- validate and refine it
- report results clearly