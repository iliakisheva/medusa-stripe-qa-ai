# Project: Card payments with Stripe for the Medusa online store

## Background
A small online clothing store runs on **Medusa**, an open-source commerce platform, with a
Next.js storefront. Until now it only accepted manual payment. The business is adding
**card payments through Stripe** so shoppers can pay at checkout, and so the store operator
can capture payments and issue refunds from the Medusa admin.

Payments are the riskiest part of a shop: a mistake means a customer charged without an order,
an order without money, or a refund that never reaches the customer. The store needs evidence
that the Stripe integration is correct before it goes live, and an automated safety net that
keeps it correct when Medusa or the storefront is upgraded.

## My role
QA engineer, responsible for test strategy, test design, automation, CI and defect triage.
The application is third-party open source: I test it and do not change it.
AI (Claude Code) is used as a pair: it drafts plans, tests and reviews; I approve every change.

## Epic
**EPIC-1: Shoppers can pay by card, and the store operator can capture and refund, safely.**

| Story | Summary | Persona |
|-------|---------|---------|
| [US-1](user-stories.md#us-1-correct-amount-to-pay) | Correct amount to pay | Shopper |
| [US-2](user-stories.md#us-2-pay-by-card-and-get-an-order) | Pay by card and get an order | Shopper |
| [US-3](user-stories.md#us-3-no-order-without-a-valid-payment) | No order without a valid payment | Store operator |
| [US-4](user-stories.md#us-4-no-duplicate-orders) | No duplicate orders | Shopper |
| [US-5](user-stories.md#us-5-capture-and-refund) | Capture and refund reach Stripe | Store operator |

## Goals and success criteria
- Every acceptance criterion of EPIC-1 is covered by at least one automated test.
- All P1 tests pass on every push, in CI, against a freshly installed store.
- Every failure is classified (product bug, test bug, environment, flaky) and either fixed or
  reported with the [bug report template](bug-report-template.md).
- Test mode only: Stripe test keys and test cards, no real money or customer data.

## Deliverables
| Deliverable | Where |
|-------------|-------|
| User stories with acceptance criteria | [user-stories.md](user-stories.md) |
| Test plan: scope, risks, approach, environment, tools | [test-plan.md](test-plan.md) |
| Test cases with steps and expected results | [test-cases.md](test-cases.md) |
| Automated tests: 15 API + 2 UI (Playwright, TypeScript) | `tests/api`, `tests/e2e` |
| One-command local environment (Docker) | `medusa-env/`, README |
| CI pipeline with AI failure triage | `.github/workflows/tests.yml` |
| AI-assisted workflow: plan → write → review → triage | [ai-workflow.md](ai-workflow.md), `.claude/` |

## Status (2026-12-31)
| Item | Status |
|------|--------|
| Test plan, user stories, test cases | ✅ Done |
| API tests (15) | ✅ Pass locally and in CI |
| UI tests (2) | ✅ Pass locally and in CI |
| CI pipeline (GitHub Actions) | ✅ `api-tests` and `ui-tests` green on every push |
| Local environment in Docker | ✅ Done (works with Windows Smart App Control on) |

### Findings so far
| # | Finding | Type | Outcome |
|---|---------|------|---------|
| 1 | CART-001 compared `subtotal` with the items only; in Medusa v2 `subtotal` includes shipping | Test bug | Fixed: test now checks each part of the total exactly |
| 2 | UI tests: wrong locator for the payment option, Stripe ZIP field not filled, wrong test ID for the decline message | Test bugs | Fixed in the checkout page object |
| 3 | Decline message arrives after 5 s when tests run in parallel against Stripe | Test timing | Both "Place order" outcomes share one 30 s limit |
| 4 | Medusa enables SSL for any database host other than `localhost` and hides the error behind a timeout | Environment | `sslmode=disable` for the Docker setup |
| 5 | Windows Smart App Control blocks unsigned native Node modules (SWC) used by Medusa and Next.js | Environment | App runs in Docker locally |
| 6 | The Next.js starter storefront is deprecated upstream (successor: dtc-starter) | Risk | Noted; migration is a future task |

| 7 | CI secret for the storefront held the wrong value twice (command text, then the secret key); Stripe.js refused it | Environment / process | Secret set from `.env` with a prefix check (`pk_test_`); no key was exposed |

No product bugs found so far: the app behaved correctly in every case investigated.

## Next steps
1. Plan the backlog in [test-plan.md](test-plan.md): Stripe webhooks, cart changed after payment
   started, double capture, 3D Secure challenge in the UI.
