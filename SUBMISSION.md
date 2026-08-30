# Submission

## Assumptions

- The AI extraction endpoint is deterministic and uses the provided fixture data; no external AI API is required.
- New leads always start with the `NEW` status, controlled by the backend.
- An empty material value is stored as `null`.
- Multiple leads may be created from the same source message.
- Re-running extraction only fills empty form fields and does not overwrite values already entered or corrected by the user.

## AI usage

I used ChatGPT (OpenAI) to assist with implementation planning, code review, validation edge cases, and test-case suggestions.

I reviewed and tested the generated suggestions before including them in the solution.

## Verification

I carefully verified the AI-assisted backend validation and lead status transition logic.

I added automated API tests covering:
- valid lead creation with backend-owned `NEW` status
- invalid product, quantity, budget, and source message
- attempts to set status during lead creation
- multiple leads for the same message
- `NEW -> CONTACTED` transition
- repeated and invalid status updates

The test suite passes with 18 tests.

I also manually verified the complete flow:
message selection -> AI extraction -> manual correction -> save lead -> pipeline -> mark as contacted.

I verified that repeated extraction does not overwrite manually edited values and that failure/empty extraction states still allow manual lead creation.
