---
paths:
  - "src/**/*.ts"
---

# Rules for framework code (clients, flows, pages, fixtures)

- Clients wrap one API each. Happy-path methods assert `res.ok()` with the URL, status and body in
  the message. Negative paths get a `raw*` method returning the `APIResponse`.
- Add only the response fields a test actually uses to `src/clients/types.ts`.
- Page Objects: locators prefer `getByTestId` > `getByRole` > text. No CSS chains or XPath
  unless there is no other option (Stripe iframes are the known exception).
- Page Objects expose actions and `expect*` methods; they never return raw locators to specs.
- No `any`. No `console.log` left in committed code.
- Anything Medusa-version-specific (provider IDs, field names) gets a comment with where it comes from.
