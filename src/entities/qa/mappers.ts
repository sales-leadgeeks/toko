import type {
  ApiQuestion,
  ApiQuestionListResponse,
  ApiQuestionVote,
  Question,
  QuestionListResponse,
  QuestionVoteResult,
} from './types';

export function mapApiQuestionToQuestion(apiQuestion: ApiQuestion): Question {
  return {
    id: apiQuestion.id,
    productId: apiQuestion.product_id,
    authorId: apiQuestion.user_id,
    authorName: apiQuestion.author_name ?? undefined,
    question: apiQuestion.question,
    answer: apiQuestion.answer ?? undefined,
    answeredByName: apiQuestion.answered_by_name ?? undefined,
    answeredAt: apiQuestion.answered_at ?? undefined,
    createdAt: apiQuestion.created_at,
    status: apiQuestion.answer ? 'answered' : 'pending',
    helpfulCount: apiQuestion.helpful_count,
    myVote: apiQuestion.my_vote ?? null,
  };
}

/** A bare array carries no total, so the caller pages by whether the page is full. */
export function mapApiQuestionListResponse(
  response: ApiQuestionListResponse,
  request: { page: number; pageSize: number },
): QuestionListResponse {
  if (Array.isArray(response)) {
    return { data: response.map(mapApiQuestionToQuestion), meta: request };
  }
  const { page, limit, total, total_pages: totalPages } = response.meta;
  return {
    data: response.data.map(mapApiQuestionToQuestion),
    meta: { page, pageSize: limit, total, totalPages },
  };
}

export function mapApiQuestionVote({ helpfulCount, myVote }: ApiQuestionVote): QuestionVoteResult {
  const voted = typeof myVote === 'object' ? Boolean(myVote?.hasVoted) : myVote === 'up';
  return { helpfulCount, myVote: voted ? 'up' : null };
}
