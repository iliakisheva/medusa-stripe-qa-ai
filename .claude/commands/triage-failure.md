---
description: Classify failed tests and draft bug reports
argument-hint: [optional test ID or path to results.json]
---

Run the **failure-triager** subagent on `test-results/results.json` $ARGUMENTS.

If no results file exists, run `npm run test:api` first, then triage.

Show me the summary table and draft bug reports. Save each PRODUCT BUG report to
`docs/bugs/<test-id>-<short-name>.md` only after I confirm it.
