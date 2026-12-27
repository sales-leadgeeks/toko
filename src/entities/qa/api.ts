import { z, type ZodType } from 'zod';

import {
  mapApiQuestionListResponse,
  mapApiQuestionToQuestion,
  mapApiQuestionVote,
} from './mappers';
import {
  questionCreateInputSchema,
  answerCreateInputSchema,
  voteDirectionSchema,
  type ApiQuestion,
  type ApiQuestionListResponse,
  type ApiQuestionVote,
  type AnswerCreateInput,
  type Question,
  type QuestionCreateInput,
  type QuestionListParams,
  type QuestionListResponse,
  type QuestionVoteResult,
  type VoteDirection,
} from './types';

import { apiClient } from '@/lib/api/apiClient';
import { apiArraySchema } from '@/lib/api/schemas';

const DEFAULT_PAGE_SIZE = 10;

const productIdSchema = z.string().min(1, 'productId is required');
const questionIdSchema = z.string().min(1, 'questionId is required');

const apiQuestionSchema: ZodType<ApiQuestion> = z.object({
  id: z.string(),
  product_id: z.string(),
  user_id: z.string(),
  question: z.string(),
  answer: z.string().nullish(),
  answered_at: z.string().nullish(),
  helpful_count: z.number().int().nonnegative(),
  created_at: z.string(),
  author_name: z.string().nullish(),
  answered_by_name: z.string().nullish(),
  my_vote: z.literal('up').nullish(),
});

// The handler answers a bare array while openapi.yaml documents the envelope
// (REQ-001), so both are accepted.
const apiQuestionListSchema = z.union([
  apiArraySchema(apiQuestionSchema),
  z.object({
    data: apiArraySchema(apiQuestionSchema),
    meta: z.object({
      page: z.number().int().positive(),
      limit: z.number().int().positive(),
      total: z.number().int().nonnegative(),
      total_pages: z.number().int().nonnegative(),
    }),
  }),
]);

const apiQuestionVoteSchema: ZodType<ApiQuestionVote> = z.object({
  helpfulCount: z.number().int().nonnegative(),
  myVote: z.union([z.object({ hasVoted: z.boolean() }), z.literal('up')]).nullish(),
});

const questionsPath = (productId: string) =>
  `/products/${encodeURIComponent(productIdSchema.parse(productId))}/questions`;

const questionPath = (productId: string, questionId: string) =>
  `${questionsPath(productId)}/${encodeURIComponent(questionIdSchema.parse(questionId))}`;

export async function listQuestions(
  productId: string,
  params: QuestionListParams = {},
): Promise<QuestionListResponse> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const query = new URLSearchParams({ page: String(page), limit: String(pageSize) });

  const response = await apiClient(`${questionsPath(productId)}?${query.toString()}`, {
    schema: apiQuestionListSchema,
  });

  return mapApiQuestionListResponse(response, { page, pageSize });
}

export async function createQuestion(
  productId: string,
  payload: QuestionCreateInput,
): Promise<Pick<Question, 'id' | 'status'>> {
  const { question } = questionCreateInputSchema.parse(payload);

  const response = await apiClient(questionsPath(productId), {
    method: 'POST',
    body: JSON.stringify({ question }),
    schema: apiQuestionSchema,
    requiresAuth: true,
  });

  return { id: response.id, status: 'pending' };
}

export async function answerQuestion(
  productId: string,
  questionId: string,
  payload: AnswerCreateInput,
): Promise<Question> {
  const { answer } = answerCreateInputSchema.parse(payload);

  const response = await apiClient(`${questionPath(productId, questionId)}/answer`, {
    method: 'POST',
    body: JSON.stringify({ answer }),
    schema: apiQuestionSchema,
    requiresAuth: true,
  });

  return mapApiQuestionToQuestion(response);
}

export async function voteQuestionHelpful(
  productId: string,
  questionId: string,
  dir: VoteDirection,
): Promise<QuestionVoteResult> {
  const direction = voteDirectionSchema.parse(dir);

  const response = await apiClient(`${questionPath(productId, questionId)}/vote`, {
    method: 'POST',
    // The handler reads `dir`, openapi.yaml documents `direction` (REQ-001).
    body: JSON.stringify({ direction, dir: direction }),
    schema: apiQuestionVoteSchema,
    requiresAuth: true,
  });

  return mapApiQuestionVote(response);
}
