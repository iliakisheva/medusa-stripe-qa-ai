# How I use AI in this testing project

AI (Claude Code) is a **team member with a defined role, rules and a reviewer**, not an
autocomplete. Everything it produces goes through the same checks as human work: typecheck,
lint, an AI review, a test run, and my review before merge.

## 1. Guardrails: rules the AI must follow
| File | Purpose |
|---|---|
| `CLAUDE.md` | Project context and **hard rules**: Stripe test mode only, never read `.env`, never weaken a test to make it pass, no guessing about API behaviour, a test ID in every title |
| `.claude/rules/test-writing.md` | Loaded only for `tests/**`: how specs must be written |
| `.claude/rules/framework-code.md` | Loaded only for `src/**`: layering, selectors, typing |
| `.claude/settings.json` | Permissions: the AI can run tests and lint, **cannot** read secrets, edit the app under test, or push |
| `eslint.config.mjs` | The same rules enforced by a linter, so a rule break fails the build even if AI ignores it |

## 2. Agents: one job each
| Agent | Role | Can edit files? |
|---|---|---|
| `test-planner` | Designs test cases with named techniques and cites docs | No |
| `test-writer` | Implements approved IDs, runs typecheck/lint/tests | Yes |
| `test-reviewer` | Finds false confidence, flakiness, rule breaks; uses "mutation thinking" | No |
| `failure-triager` | Classifies failures: product bug / test bug / environment / flaky | No |

Splitting the writer from the reviewer matters: the reviewer has no stake in the code
it reviews, and it has no edit rights.

## 3. Workflows: slash commands with human checkpoints
```
/plan-tests <feature>      planner -> I approve IDs -> plan updated
/generate-tests <IDs>      planner? -> writer -> reviewer -> (one fix loop) -> report to me
/review-tests              reviewer on my local diff
/triage-failure            triager on results.json -> draft bug reports -> I confirm
```
Human approval points: which test cases to automate, each bug report before it is filed, every merge.

## 4. AI in CI
- `.github/workflows/tests.yml`: when API tests fail on a PR, Claude reads the Playwright
  JSON report and backend log, then comments a triage table on the PR.
- `.github/workflows/ai-test-review.yml`: Claude reviews test-code PRs against the rules.
  Advisory only: a human approves the merge.

## 5. Verify AI output (what I check myself)
- Does every assertion fail if the feature breaks? (I break it on purpose: e.g. change the
  expected amount and confirm the test goes red.)
- Are API behaviours the AI assumed real? Check the `// ASSUMPTION:` comments against the Medusa/Stripe docs.
- Are UI selectors present in the storefront version I run?
- Did the AI "fix" a failing test by weakening it? (The reviewer agent looks for this too.)

## 6. Work log
Record real examples here. Interviewers care most about what the AI got wrong and how you caught it.

| Date | Task | Prompt / command | What AI produced | What I changed or rejected, and why |
|---|---|---|---|---|
| 2026-12-19 | Initial scaffold | Asked Claude Code to build a Medusa + Stripe Playwright project with agents, rules and CI | Framework, 14 test cases, agents, commands, CI workflows | _TODO: fill in after first run against the live backend: which selectors/endpoints needed fixes_ |
| | | | | |

## 7. Results
_TODO after running: number of tests, pass rate, bugs found, time saved vs. writing by hand (estimate honestly)._
