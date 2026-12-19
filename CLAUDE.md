# CLAUDE.md: AI rules for this test project

This repository tests an **external** open-source application: the Medusa v2 commerce
backend, its Next.js storefront, and the **Stripe** payment provider in test mode.
We do not own or modify the application. We only test it.

## What lives where
- `src/clients/`: API wrappers (Store API, Admin API, Stripe). All HTTP goes through these.
- `src/flows/`: business steps built from clients (`cartReadyForPayment`, `placePaidOrder`).
- `src/pages/`: Page Objects for the storefront. All UI selectors live here, never in specs.
- `src/data/`: test data (Stripe test cards, customer builders).
- `src/fixtures/`: Playwright fixtures. Specs import `test`/`expect` from here, never from `@playwright/test`.
- `tests/api/`, `tests/e2e/`: specs. `docs/test-plan.md` is the source of truth for test IDs.
- `medusa-env/`: scripts that install the app under test. Never edit `medusa-env/app` or `medusa-env/storefront`.

## Commands
- `npm run typecheck` and `npm run lint` must pass before any change is "done".
- `npm run test:api`, `npm run test:e2e`, `npm run test:smoke`
- One test: `npx playwright test -g "PAY-001"`

## Hard rules (never break these)
1. **Test mode only.** Use only `sk_test_`/`pk_test_` keys and Stripe test cards/tokens from
   `src/data/stripe-test-cards.ts`. Never write a real card number, a live key or a real customer's data.
2. **Never read, print or commit `.env`** or any secret. Refer to env vars by name.
3. **Never weaken a test to make it pass.** Do not delete assertions, loosen expected values,
   add `test.skip`, or raise timeouts to hide a failure. If you think the app is wrong,
   say so and write a bug report (`/triage-failure`). If you think the test is wrong, explain why first.
4. **No guessing about the app.** If you are not sure how a Medusa or Stripe endpoint behaves,
   say so and verify it (docs, a request against the running backend) before asserting on it.
   Mark unverified assumptions with a `// ASSUMPTION:` comment.
5. Every test has an ID from `docs/test-plan.md` in its title (e.g. `PAY-001 ...`). Add new IDs to
   the plan in the same change.

Detailed rules for writing tests are in `.claude/rules/` (loaded automatically for matching paths).

## How AI is used here
Agents in `.claude/agents/` and commands in `.claude/commands/` implement the workflow
plan → write → review → triage. See `docs/ai-workflow.md`. A human reviews every AI change before merge.
