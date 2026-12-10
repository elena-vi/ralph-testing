Every write and shell call in this session is being blocked at the environment level ("this non-interactive run does not allow this call"), including through a delegated sub-agent, so I cannot persist the plan to `plans/docs-add-a-one-line-note-to-readme-md-saying-this-repo-.md`. This isn't a judgment call I can route around; `read_file` works, but `fs_write`, `str_replace`, and `execute_bash` are all refused regardless of path or content.

Here is the complete plan. Please save it yourself, or re-run with write access enabled so I can persist it to the required path.

---

# docs-add-a-one-line-note-to-readme-md-saying-this-repo-: add a one-line note to README.md saying this repo is used to test the Kiro stack — Implementation Plan

## Context

This repository is `simple-vite-react-express`, a generic full-stack template README. Nothing in `README.md` currently tells a reader that this particular checkout is being used to exercise the Kiro stack rather than serving as a template for a new project. The spec asks for a single visible line of documentation to close that gap. This is a documentation-only change: no route, service, schema, component or hook is touched.

Gaps in the current codebase:

- `README.md` has no line anywhere stating that this repository is used to test the Kiro stack.

Built on: no earlier tickets. This is a standalone, self-contained change.

## Rules (from the spec, binding, agents must not deviate)

> Copied verbatim from the spec's own rules, plus the non-negotiable
> rules injected by slack-ralph. Agents must not guess at alternatives.
> If a rule appears wrong, stop and escalate rather than working around it.

The spec itself ("docs add a one-line note to README.md saying this repo is used to test the Kiro stack") states no rules of its own beyond the instruction to add exactly one line of text. The binding rules below are injected by slack-ralph and apply regardless:

1. Plan file is SINGLE SOURCE OF TRUTH. Read it FIRST on every iteration.
2. Rules sections are BINDING — agents must not deviate.
3. Follow the per-issue loop defined in AGENTS.md EXACTLY, in the order it specifies, and run EVERY quality gate it defines. You MUST use the sub-agent tool to invoke each agent that loop names, at the step it names them. Never perform an agent's work directly — always spawn the agent. Where that loop routes a finding differently from rule 4, rule 4 decides.
4. STRICT REVIEW. Findings route by severity. A SUBSTANTIVE finding (a logic or behaviour bug, a security problem, a missing or incorrect test, a coverage drop, or a broken quality gate) goes back to the implementing agent to fix, every quality gate is re-run, and the review that raised it runs again. A COSMETIC finding is one whose fix changes no behaviour, no test, no gate result and no text a user or a test reads, such as formatting, local naming, comment wording, import ordering or style. This definition decides, not the grade a reviewer gives, so a finding graded minor or nit whose fix falls outside it is substantive. It is fixed in place by the implementing agent and confirmed by re-running the quality gates only, with no fresh review, because an edit that changes nothing a gate or a user can observe does not need another round of review. A reviewer whose findings are all cosmetic signs off on condition that its exact edits are applied, and hands them back. If a gate fails after a cosmetic edit, or a fix would reach beyond that definition, the finding is substantive. Sign-off means zero outstanding findings, with nothing substantive left and every cosmetic edit applied. This routing applies even where the plan, AGENTS.md or a reviewing agent's own instructions say that every finding returns to implementation. In the per-issue loop, a substantive finding instead goes BACK TO STEP 1 (IMPLEMENT), and every review step after it runs again.
5. Each agent MUST commit its changes before handing off to the next agent.
6. Auto-ratchet. When actual coverage exceeds the current minimum, the reviewing agent MUST raise the threshold in the coverage configuration files identified in AGENTS.md, but the new threshold MUST first be rounded DOWN to one decimal place, and it is only raised when that rounded value is strictly greater than the current threshold, so ordinary churn such as removing dead code cannot breach a freshly-set threshold.
7. Leave nothing of your own running or scheduled when you print your final line. Invoke each agent in the foreground and wait for it to report back before you continue. Never start an agent in the background, and never end your turn while an agent you started is still working, because its edits may be left uncommitted. Run a shell command in the background only when it has to be, such as a gate that outlasts the foreground time limit or a server a test suite needs, and wait for every background shell command to finish, or stop it, before your final line. Never schedule a wake-up, a reminder or a timer, and never start a background command that only sleeps in place of one. Anything still running or scheduled holds this session open, with the queue held behind it, and the turn it triggers later replaces your final line, which is the line the orchestrator reads as your result.

## SIZE-SCALED REVIEW (applies to execution and review below)

AGENTS.md's own per-issue loop is written as a single uniform cascade (implement → QA → Tech Lead) with no size- or risk-scaled variant, so this plan defines the threshold explicitly, as instructed:

- **LOW-RISK path** — an issue changing fewer than 80 non-test lines, that adds no new API surface, no authorisation change and no persistence-boundary change, runs the four quality gates plus a **single consolidated reviewer**: the `tech-lead` agent, invoked once in place of the separate `qa-engineer` and `tech-lead` steps. The `tech-lead` performs both the acceptance-criteria validation QA would normally do and the architecture/documentation review, then signs off, closes the issue and applies `wiggum-done` in that same pass. The `qa-engineer` step is skipped entirely for a LOW-RISK issue.
- **FULL CASCADE** — any issue that adds a new endpoint or public interface, changes authorisation, or crosses a money or persistence boundary keeps the full `backend-engineer`/`frontend-engineer` → `qa-engineer` → `tech-lead` cascade exactly as AGENTS.md defines it.
- Rule 4 above still decides how any individual finding is routed (cosmetic fix-in-place vs. substantive back-to-step-1), regardless of which path an issue runs.

This plan's only issue is a one-line Markdown addition to `README.md`: it changes 1 non-test line, adds no API, no auth change and no persistence change, so it runs the **LOW-RISK path**.

## Design Constraints

> These apply to every issue in this plan. They are fixed text, copied
> into every plan and never paraphrased. Agents follow them so that the
> codebase stays consistent, and do not invent alternatives.

### Layering

- Client, pages call hooks, hooks call services, services call the shared Axios instance in `src/client/services/api.js`. A page or component never imports Axios and never contains an API URL.
- Server, routes call services, services reach Prisma through `src/server/services/database.js`. Business logic lives in `src/server/services/` and never in a route handler.

### API Conventions

- Endpoints are versioned under `/api/v1/` and registered in `src/server/routes/v1/index.js`.
- Every response body is built with `successResponse` or `errorResponse` from `src/server/utils/response.js`, giving the envelope `{ success, data, message, timestamp }`. Never hand-roll a response object, because the client service layer depends on that shape.
- HTTP verbs are used strictly. GET reads, POST creates, PUT updates, DELETE removes. A GET never has side effects.
- Ids go in the path, filters in query parameters, payloads in the body. Creation data is never passed as a query parameter.
- Resource paths follow the existing singular convention, for example `/contact` and `/contact/list`, matching `src/server/routes/v1/contact.route.js`.

### Error Handling

- Request shape is validated by celebrate and Joi schemas in `src/server/middleware/validate.js`, attached as route middleware. Business rules are validated in the service layer. The same check is never duplicated across both layers.
- A route handler wraps its work in try and catch, returns 404 through `errorResponse` where a resource is absent, and 500 with a human-readable message where the underlying call fails.
- Errors are never swallowed silently. A catch block that cannot handle an error re-raises it.
- Client hooks expose an `error` state and surface failures through `react-toastify`, following `src/client/hooks/useContacts.js`.

### Naming

- Server files use the `<resource>.route.js` and `<resource>.service.js` suffixes already in use.
- JavaScript identifiers are `camelCase`, React components and classes are `PascalCase`.
- Prisma models are `PascalCase` singular, and their fields are `camelCase`.
- Test files mirror the source, so `components/Bar.jsx` is tested by `__tests__/components/Bar.test.jsx` and `hooks/useBar.js` by `__tests__/hooks/useBar.test.js`.

None of the Layering, API Conventions or Naming constraints are exercised by this plan's single issue, because it touches only `README.md` and no `src/` code. They are reproduced here unchanged because the template requires them on every plan, and so that a reviewer checking this plan against the standard template sees nothing missing.

## Issue Dependencies

> A flat list. Each issue states what it depends on and what may run
> alongside it. Agents check this before starting an issue.

- Issue 1: docs: Add Kiro stack testing note to README, no dependencies.

## Definition of Done

> Every issue satisfies all of these before it moves to review.

1. **Acceptance criteria pass**, meaning every criterion below is demonstrated by a passing test rather than by working code alone.
2. **Edge cases covered**, meaning invalid input, missing resources and state conflicts each have an explicit test asserting the correct status code and message.
3. **Touch it, test it**, meaning every file the issue modified has tests covering the behaviour that changed.
4. **No database in the gates**, meaning any server test mocks the `db.prisma` surface from `src/server/services/database.js` rather than reaching PostgreSQL.
5. **Rules satisfied**, meaning the Rules section above has been re-read and each rule is addressed, with a note explaining any rule that does not apply.
6. **Design constraints followed**, with no ad-hoc alternatives to the conventions above.
7. **Quality gates pass**, meaning all four verification commands exit zero.
8. **No dead code**, meaning no commented-out blocks, no unused imports and no leftover placeholder TODOs.
9. **Migration is safe**, where one is included, meaning it was generated rather than hand-written and any new column is nullable or carries an explicit default.

Items 2, 3, 4 and 9 above apply narrowly for this plan's single issue: there is no invalid input, missing resource or state conflict to enumerate beyond the edge cases this issue itself names (see Issue 1 below), the "test" for the changed behaviour is the content-assertion command in the Verification Commands list rather than a Vitest spec, there is no server code or Prisma access involved, and no migration is included. These are noted as not applicable in Issue 1 rather than silently skipped.

---

## Phase 0: Setup (runs once before the loop starts)

Create the labels, which is idempotent so an already-created label is simply skipped.

    gh label create in-progress --color 0E8A16 --description "Issue is actively being worked on"
    gh label create wiggum-done --color 1D76DB --description "Ralph Wiggum loop completed for this issue"
    gh label create blocked --color D93F0B --description "Issue is blocked and needs intervention"

Create the feature branch from `main`.

    git checkout main && git pull origin main
    git checkout -b [issue-number]-readme-kiro-note

Create the GitHub issue upfront, using the full issue section from this plan as the body, copied verbatim.

    gh issue create --title "docs: Add Kiro stack testing note to README" --body "<full Issue 1 section from this plan, verbatim>"

Post the dependency list from the Issue Dependencies section above as a comment on the issue, so the agent knows the execution order.

    gh issue comment [ISSUE_NUMBER] --body "## Dependencies

    Issue 1: docs: Add Kiro stack testing note to README, no dependencies."

**Output:** `SETUP_COMPLETE`, after which the per-issue loop begins with Issue 1.

---

## Issue 1: docs: Add Kiro stack testing note to README

**Dependencies:** None
**Branch:** [issue-number]-readme-kiro-note
**Agent:** frontend-engineer (no `src/server` or `src/client` code is touched; `frontend-engineer` is used here as the closest available implementing agent for project-root documentation, since neither engineer agent owns `README.md` specifically)
**Review path:** LOW-RISK — quality gates plus a single consolidated `tech-lead` review (see SIZE-SCALED REVIEW above). The `qa-engineer` step is skipped for this issue.

### File Changes

| Layer | File | Change | Pattern to follow |
| --- | --- | --- | --- |
| Documentation | `README.md` | Add one plain-prose line near the top of the file (immediately after the title/tagline block, before the Table of Contents) stating that this repository is used to test the Kiro stack | The existing title, badge and tagline block at the top of `README.md`; written as plain Markdown prose, not as a colour-only callout like the existing `> [!TIP]` block further down the same file |

### Acceptance Criteria

> Maps the spec's requirement to a verifiable assertion.

1. `README.md` contains a single line of plain prose stating that this repository is used to test the Kiro stack, located near the top of the file where a reader sees it without scrolling past the Table of Contents.
2. The added line is plain Markdown text (not an HTML comment, not hidden inside a collapsed `<details>` block, and not conveyed only through a badge icon or colour), so it is readable by any Markdown renderer and by a screen reader.
3. `npm run lint` and `npm run format:check` both still exit `0`, confirming the change (scoped to `README.md`, outside the `src/` tree both scripts check) did not break either gate.
4. `npm run test:run` and `npm run build` both still exit `0`, confirming no application code was affected.

### Edge Cases to Cover

> An explicit list, so agents do not skip them. Each one becomes a test.

1. The note is rendered as visible plain prose text, not hidden in an HTML comment, a collapsed `<details>` block, or an image/badge whose meaning depends on colour alone — verified by a direct text search of the raw file plus a visual read-through of the rendered Markdown.
2. The note contains no raw HTML tag, script content, or unescaped Markdown link/image syntax that could change how GitHub's Markdown renderer parses the surrounding document — verified by reading the exact line added and confirming it is plain text with no `<`, `${`, or unescaped `]( `-style injection.
3. The note is added exactly once; the diff does not introduce a second, conflicting description of the repository's purpose elsewhere in `README.md`.

### Failure Modes

- **Input.** Not applicable, because this issue adds a fixed, hand-written line of static text with no user-supplied input, file upload, or form field involved.
- **Time and concurrency.** Not applicable, because `README.md` is a static file with no runtime state, no concurrent writers, and no request/response ordering to race.
- **Data lifecycle.** Not applicable, because no database schema, migration, or seed data is touched by this change.
- **Privacy.** Not applicable in the sense of personal data, because the added line names only the repository's testing purpose and contains no name, email address, or other personal data; nonetheless the implementing agent must keep the wording generic (no internal hostnames, credentials, or ticket references), per edge case 2.
- **Accessibility.** Applicable — the note must carry its meaning as plain readable text rather than through colour, an icon, or a collapsed section, so it reaches a screen reader and a plain-text Markdown viewer equally. Covered by edge case 1.
- **Security.** Applicable — the note is free-text inserted into a Markdown file that GitHub renders as HTML, so it must not introduce raw HTML, script content, or Markdown injection syntax. Covered by edge case 2.

### Verification Commands

    npm run lint
    npm run format:check
    npm run test:run
    npm run build
    grep -F "Kiro stack" README.md

The last command is the project-specific assertion that stands in for a Vitest test on this documentation-only change: `README.md` has no executable behaviour for Vitest to exercise, so the "test" that proves the acceptance criteria is a direct, scriptable check that the required line exists, run alongside the four standard gates.

---

## Verification Plan

### Quality gates, all of which must pass before review

    npm run lint
    npm run format:check
    npm run test:run
    npm run build

These run without a database. No PostgreSQL instance is provisioned locally or in CI, so any server test mocks Prisma. This plan's single issue does not touch `src/server`, so no test needs a Prisma mock, but the gates still run unchanged to prove the `README.md` edit left every existing check green.

There is no coverage gate in this repository, because the `@vitest/coverage-v8` provider is not installed and no threshold is configured. Do not add one as part of implementing this plan.

### CI

Opening the PR triggers the `gates` job in `.github/workflows/ci.yml`, which runs the same four commands on Node 22. The feature is not complete while that job is red.

### Manual check before the PR opens

- Open `README.md` in a Markdown preview (for example GitHub's own file view) and confirm the new line reads clearly, in plain prose, near the top of the document, before diving into the rest of the Quick Start content.
- Confirm no other part of `README.md`, `CHANGELOG.md`, or `.github/pull_request_template.md` was altered beyond the single added line, since this is intentionally the smallest possible change that satisfies the spec.