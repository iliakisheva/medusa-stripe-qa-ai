# AI-assisted QA: Medusa commerce + Stripe payments

Test automation for an **external open-source application**, the [Medusa](https://github.com/medusajs/medusa)
v2 commerce platform, and its **Stripe** payment provider. It also shows a structured way of
using **AI agents, rules and workflows** in day-to-day testing.

**Stack:** Playwright · TypeScript · Stripe test mode · GitHub Actions · Claude Code

## What is tested
The money path: cart → payment session (Stripe PaymentIntent) → authorization (success, 4
decline types, 3D Secure) → order → capture → full/partial/over-refund. Plus the storefront
checkout through Stripe Elements.

Each payment test checks **both systems**: what Medusa reports and what actually happened in Stripe.

## Documentation
| Document | Contents |
|----------|----------|
| [Project overview](docs/project-overview.md) | Background, epic, goals, deliverables, status and findings |
| [User stories](docs/user-stories.md) | 5 stories with acceptance criteria, each linked to its tests |
| [Test plan](docs/test-plan.md) | Scope, risks, approach, environment, tools and databases, the 14 test IDs |
| [Test cases](docs/test-cases.md) | Preconditions, steps, test data and expected results per test ID |

## How AI is used
See [docs/ai-workflow.md](docs/ai-workflow.md). In short:

```
CLAUDE.md + .claude/rules/      rules the AI must follow (test mode only, never weaken a test, ...)
.claude/agents/                 test-planner · test-writer · test-reviewer · failure-triager
.claude/commands/               /plan-tests · /generate-tests · /review-tests · /triage-failure
.github/workflows/              AI triage of failed CI runs, AI review of test PRs
```

## Project structure
```
src/
  clients/    Store API, Admin API, Stripe helper
  flows/      business steps (cart ready for payment, place paid order)
  pages/      storefront Page Objects
  data/       Stripe test cards, customer builder
  fixtures/   Playwright fixtures
  setup/      global setup (health check, enables Stripe on the region)
tests/
  api/        cart, stripe-checkout, capture-refund
  e2e/        storefront checkout
medusa-env/   scripts that install the app under test
docs/         test plan, AI workflow, bug template
```

## Run it locally
Needs Node 20+, Docker, git-bash (on Windows) and a free [Stripe account](https://dashboard.stripe.com/register) in **test mode**.

```bash
cp .env.example .env              # fill in Stripe test keys
set -a; source .env; set +a       # export the vars for the setup scripts

# 1. App under test
docker compose -f medusa-env/docker-compose.yml up -d
bash medusa-env/setup-backend.sh
(cd medusa-env/app && npm run dev)            # keep running, http://localhost:9000

# 1b. OR run the backend in Docker instead of the three lines above. Use this when native
#     Node modules can't load on your machine (e.g. Windows with Smart App Control on).
bash medusa-env/setup-backend.sh --prepare-only
npm run app:up                                 # installs, seeds and starts Medusa; http://localhost:9000
#   npm run app:logs / npm run app:down

# 2. Tests
npm install
npx playwright install chromium
npm run test:api

# 3. Optional: storefront for UI tests
bash medusa-env/setup-storefront.sh
(cd medusa-env/storefront && npm run dev)     # http://localhost:8000
npm run test:e2e

# 3b. OR run the storefront in Docker (with the backend from 1b running):
bash medusa-env/setup-storefront.sh --prepare-only
npm run storefront:up                          # builds and starts it; http://localhost:8000
npx playwright install chromium
npm run test:e2e
```

## CI
Add the repository secrets `STRIPE_SECRET_KEY` (sk_test_...), `STRIPE_PUBLISHABLE_KEY` (pk_test_...)
and `ANTHROPIC_API_KEY`.
The `tests.yml` workflow has two parallel jobs, each with its own Medusa backend:
`api-tests` runs the API suite, and `ui-tests` also builds the storefront and runs the UI suite
in Chromium. Each job uploads its HTML report, traces and app logs.
