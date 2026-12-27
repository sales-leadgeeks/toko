import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { answerQuestion, createQuestion, listQuestions, voteQuestionHelpful } from './api';
import { getQuestionListKey, getQuestionListsKey } from './keys';
import type {
  AnswerCreateInput,
  Question,
  QuestionCreateInput,
  QuestionListParams,
  QuestionListResponse,
  QuestionVoteResult,
  VoteDirection,
} from './types';

import { useSingleFlight } from '@/hooks/use-single-flight';
import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { captureSentryException } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

type QuestionListSnapshot = [QueryKey, QuestionListResponse | undefined][];
type QuestionRef = Pick<Question, 'id' | 'productId'>;

function patchQuestion(
  queryClient: QueryClient,
  questionId: string,
  patch: (question: Question) => Question,
) {
  queryClient.setQueriesData<QuestionListResponse>(
    { queryKey: getQuestionListsKey() },
    (list) =>
      list && {
        ...list,
        data: list.data.map((question) =>
          question.id === questionId ? patch(question) : question,
        ),
      },
  );
}

function restoreLists(queryClient: QueryClient, snapshot: QuestionListSnapshot | undefined) {
  for (const [key, data] of snapshot ?? []) queryClient.setQueryData(key, data);
}

export function useQuestionListQuery(productId: string, params?: QuestionListParams) {
  return useQuery({
    queryKey: getQuestionListKey(productId, params),
    queryFn: () => listQuestions(productId, params),
    enabled: !!productId,
    placeholderData: (previous) => previous,
  });
}

export function useCreateQuestionMutation(productId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('product.qa.toast');

  const mutation = useMutation<Pick<Question, 'id' | 'status'>, Error, QuestionCreateInput>({
    mutationFn: (input) => createQuestion(productId, input),
    onSuccess: (_data, { question }) => {
      capturePosthogEvent('question_submit', { productId, questionLength: question.length });
      toast({
        id: `question-create-${productId}-success`,
        title: t('questionSent.title'),
        description: t('questionSent.description'),
        variant: 'success',
      });
      return queryClient.invalidateQueries({ queryKey: getQuestionListsKey(productId) });
    },
    onError: (error) => {
      captureSentryException(error, {
        tags: { feature: 'qa', action: 'create' },
        extra: { productId },
      });
      toast({
        id: `question-create-${productId}-error`,
        title: t('questionFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}

export function useAnswerQuestionMutation({ id, productId }: QuestionRef) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('product.qa.toast');

  const mutation = useMutation<Question, Error, AnswerCreateInput>({
    mutationFn: (input) => answerQuestion(productId, id, input),
    onSuccess: (answered) => {
      patchQuestion(queryClient, id, (question) => ({ ...answered, myVote: question.myVote }));
      toast({
        id: `answer-${id}-success`,
        title: t('answerSent.title'),
        description: t('answerSent.description'),
        variant: 'success',
      });
    },
    onError: (error) => {
      captureSentryException(error, {
        tags: { feature: 'qa', action: 'answer' },
        extra: { questionId: id },
      });
      toast({
        id: `answer-${id}-error`,
        title: t('answerFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}

/**
 * Toggles the signed-in user's helpful vote. The list does not say whether the
 * caller already voted (REQ-001), so the cached rows are patched from the vote
 * response instead of being refetched, which would forget the vote.
 */
export function useVoteQuestionHelpfulMutation({ id, productId }: QuestionRef) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('product.qa.toast');

  const mutation = useMutation<
    QuestionVoteResult,
    Error,
    VoteDirection,
    { previousLists: QuestionListSnapshot }
  >({
    mutationFn: (dir) => voteQuestionHelpful(productId, id, dir),
    onMutate: async (dir) => {
      await queryClient.cancelQueries({ queryKey: getQuestionListsKey() });
      const previousLists = queryClient.getQueriesData<QuestionListResponse>({
        queryKey: getQuestionListsKey(),
      });

      const myVote = dir === 'up' ? 'up' : null;
      patchQuestion(queryClient, id, (question) => {
        const delta = Number(myVote === 'up') - Number(question.myVote === 'up');
        return {
          ...question,
          helpfulCount: Math.max(0, question.helpfulCount + delta),
          myVote,
        };
      });

      return { previousLists };
    },
    onSuccess: (result) => {
      patchQuestion(queryClient, id, (question) => ({ ...question, ...result }));
    },
    onError: (error, _dir, context) => {
      restoreLists(queryClient, context?.previousLists);
      captureSentryException(error, {
        tags: { feature: 'qa', action: 'vote' },
        extra: { questionId: id },
      });
      toast({
        id: `vote-${id}-error`,
        title: t('voteFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}
