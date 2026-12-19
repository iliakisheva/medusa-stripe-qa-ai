---
description: Full AI workflow for a feature - plan, approve, write, review
argument-hint: <feature or test IDs, e.g. "REF-004 REF-005" or "3DS payments">
---

Run the test automation workflow for: $ARGUMENTS

1. **Plan.** If $ARGUMENTS are not existing test IDs in `docs/test-plan.md`, run the
   **test-planner** subagent first, show me the table, and STOP until I approve which IDs to keep.
2. **Write.** Run the **test-writer** subagent with the approved IDs.
3. **Review.** Run the **test-reviewer** subagent on the resulting diff.
4. If the reviewer says REQUEST CHANGES, send the BLOCKER/MAJOR findings back to the
   **test-writer** once, then review again. Do not loop more than twice; escalate to me instead.
5. Finish with: IDs implemented, files changed, typecheck/lint result, test run result
   (or "not run: backend not available"), open assumptions for me to verify.

Never commit. I review and commit myself.
