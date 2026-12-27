# Product Q&A: Frontend Contract

> **Canonical contract:** the [backend Q&A documentation](../../../toko-api/docs/contracts/qa.md). Where it and
> the handler (`internal/qa`) differ, this page describes the handler. Differences are tracked as
> REQ-001 and REQ-002 in [API_REQUESTS.md](../API_REQUESTS.md).

> **Last Updated:** 2026-12-27

The frontend uses Q&A through `src/entities/qa`. `{id}` is the product UUID or slug.

| Method | Path                                           | Auth | Frontend function                                  |
| ------ | ---------------------------------------------- | ---- | -------------------------------------------------- |
| GET    | `/products/{id}/questions?page=&limit=`        | No   | `listQuestions()`                                  |
| POST   | `/products/{id}/questions`                     | Yes  | `createQuestion()`                                 |
| POST   | `/products/{id}/questions/{questionId}/vote`   | Yes  | `voteQuestionHelpful()`                            |
| POST   | `/products/{id}/questions/{questionId}/answer` | Yes  | `answerQuestion()`, hidden in production (REQ-002) |

## List

Newest first. The handler answers a bare array of rows, or `null` when there are none. The client
also accepts the documented envelope `{ data, meta: { page, limit, total, total_pages } }`. Without a
total, the UI offers a next page while the current one is full.

```ts
{
  id: string;
  product_id: string;
  user_id: string;
  question: string;
  answer: string | null;
  answered_by: string | null; // user id
  answered_at: string | null;
  helpful_count: number;
  created_at: string;
  updated_at: string;
  tenant_id: string;
}
```

There is no author name and no vote of the caller. The UI shows "Pelanggan" or "Anda", and remembers a
vote only until the list is loaded again.

## Create

`{ "question": string }` (10 to 500 characters). Answers `201` with the row.

## Vote

The body is `{ "direction": "up" | "clear", "dir": "up" | "clear" }`: the handler reads `dir`, the spec
documents `direction`.

```json
{ "helpfulCount": 5, "myVote": { "hasVoted": true } }
```

Guests get a sign-in prompt instead of a request.

## Answer

`{ "answer": string }` (10 to 1000 characters). Answers the updated row. The UI appears for staff with
the `support:write` permission once the `questionAnswers` entry in
`src/shared/config/api-capabilities.ts` is turned on.
