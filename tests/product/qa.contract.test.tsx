import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { listQuestions, voteQuestionHelpful } from '@/entities/qa/api';
import { ProductQASection } from '@/entities/qa/ui/ProductQASection';
import { ReviewForm } from '@/entities/reviews/ui/ReviewForm';
import { ReviewItem } from '@/entities/reviews/ui/ReviewItem';
import { ReviewList } from '@/entities/reviews/ui/ReviewList';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const auth = vi.hoisted(() => ({
  user: null as null | { id: string; permissions: string[]; role: string },
}));

vi.mock('@/components/providers/AuthProvider', () => {
  const useAuth = () => ({
    user: auth.user,
    isAuthenticated: auth.user !== null,
    isLoading: false,
  });
  return { useAuth, useOptionalAuth: useAuth };
});

const capabilities = vi.hoisted(() => ({ enabled: false }));
vi.mock('@/shared/config/api-capabilities', () => ({
  hasApiCapability: () => capabilities.enabled,
}));

const PRODUCT_ID = '6d9f3c0e-0000-4000-8000-000000000001';
const QUESTION_ID = '6d9f3c0e-0000-4000-8000-000000000002';

/** A row exactly as `internal/qa` encodes it. */
const questionRow = {
  id: QUESTION_ID,
  product_id: PRODUCT_ID,
  user_id: '6d9f3c0e-0000-4000-8000-000000000003',
  question: 'Apakah produk ini bergaransi resmi?',
  answer: null,
  answered_by: null,
  answered_at: null,
  helpful_count: 4,
  created_at: '2026-12-27T15:24:17.791044Z',
  updated_at: '2026-12-27T15:24:17.791044Z',
  tenant_id: '6d9f3c0e-0000-4000-8000-000000000004',
};
const reviewRow = {
  id: '6d9f3c0e-0000-4000-8000-000000000005',
  product_id: PRODUCT_ID,
  user_id: 'reviewer',
  rating: 5,
  comment: 'Bagus sekali',
  created_at: '2026-12-27T15:24:17.806035Z',
  updated_at: '2026-12-27T15:24:17.806035Z',
  tenant_id: 'tenant',
};

const customer = { id: 'customer-1', permissions: [], role: 'customer' };
const support = { id: 'staff-1', permissions: ['support:write'], role: 'support' };

function renderUi(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>, {
    locale: 'id',
  });
}

function serveQuestions(body: unknown) {
  server.use(http.get(apiPath('/products/:id/questions'), () => HttpResponse.json(body as never)));
}

beforeEach(() => {
  auth.user = null;
  capabilities.enabled = false;
});

describe('Q&A wire shapes', () => {
  it('reads the bare array with its helpful count', async () => {
    serveQuestions([questionRow]);
    const { data, meta } = await listQuestions(PRODUCT_ID, { page: 1, pageSize: 10 });
    expect(data[0]).toMatchObject({ id: QUESTION_ID, helpfulCount: 4, status: 'pending' });
    expect(meta).toEqual({ page: 1, pageSize: 10 });
  });

  it('reads the documented envelope with its total', async () => {
    serveQuestions({
      data: [questionRow],
      meta: { page: 1, limit: 10, total: 21, total_pages: 3 },
    });
    const { meta } = await listQuestions(PRODUCT_ID);
    expect(meta).toEqual({ page: 1, pageSize: 10, total: 21, totalPages: 3 });
  });

  it('treats null as an empty list', async () => {
    serveQuestions(null);
    await expect(listQuestions(PRODUCT_ID)).resolves.toMatchObject({ data: [] });
  });

  it('votes on the product question path and maps hasVoted', async () => {
    const requests: unknown[] = [];
    server.use(
      http.post(
        apiPath(`/products/${PRODUCT_ID}/questions/${QUESTION_ID}/vote`),
        async ({ request }) => {
          requests.push(await request.json());
          return HttpResponse.json({ helpfulCount: 5, myVote: { hasVoted: true } });
        },
      ),
    );
    await expect(voteQuestionHelpful(PRODUCT_ID, QUESTION_ID, 'up')).resolves.toEqual({
      helpfulCount: 5,
      myVote: 'up',
    });
    expect(requests).toEqual([{ direction: 'up', dir: 'up' }]);
  });
});

describe('Q&A section', () => {
  it('invites the first question when the product has none', async () => {
    serveQuestions(null);
    renderUi(<ProductQASection productId={PRODUCT_ID} />);
    expect(await screen.findByTestId('qa-empty-state')).toBeInTheDocument();
  });

  it('never shows a user id as the author', async () => {
    serveQuestions([questionRow]);
    renderUi(<ProductQASection productId={PRODUCT_ID} />);
    const item = await screen.findByTestId('question-item');
    expect(within(item).getByText('Pelanggan')).toBeInTheDocument();
    expect(item).not.toHaveTextContent(questionRow.user_id);
  });

  it('asks a guest to sign in before voting', async () => {
    serveQuestions([questionRow]);
    renderUi(<ProductQASection productId={PRODUCT_ID} />);
    await userEvent.click(await screen.findByRole('button', { name: /Bermanfaat/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Masuk untuk memberi tanda bermanfaat' }),
    ).toBeInTheDocument();
  });

  it('keeps the vote of a signed-in customer after the response', async () => {
    auth.user = customer;
    serveQuestions([questionRow]);
    server.use(
      http.post(apiPath('/products/:id/questions/:questionId/vote'), async ({ request }) => {
        const { direction } = (await request.json()) as { direction: string };
        const hasVoted = direction === 'up';
        return HttpResponse.json({ helpfulCount: hasVoted ? 5 : 4, myVote: { hasVoted } });
      }),
    );
    renderUi(<ProductQASection productId={PRODUCT_ID} />);
    const button = await screen.findByRole('button', { name: /Bermanfaat/ });
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent('(5)');

    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveTextContent('(4)'));
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    ['staff while the API contract is unconfirmed', support, false, false],
    ['a customer', customer, true, false],
    ['staff with the permission', support, true, true],
  ])('shows "answer" to %s: %s', async (_who, user, enabled, visible) => {
    auth.user = user;
    capabilities.enabled = enabled;
    serveQuestions([questionRow]);
    renderUi(<ProductQASection productId={PRODUCT_ID} />);
    await screen.findByTestId('question-item');
    const button = screen.queryByRole('button', { name: 'Jawab pertanyaan ini' });
    expect(Boolean(button)).toBe(visible);
  });
});

describe('reviews', () => {
  it('pages by the review stats, because the list has no total', async () => {
    server.use(
      http.get(apiPath('/products/:id/reviews'), ({ request }) => {
        const page = new URL(request.url).searchParams.get('page');
        return HttpResponse.json([{ ...reviewRow, comment: `Halaman ${page} ulasan` }]);
      }),
      http.get(apiPath('/products/:id/reviews/stats'), () =>
        HttpResponse.json({
          total_reviews: 7,
          average_rating: 5,
          count_5_star: 7,
          count_4_star: 0,
          count_3_star: 0,
          count_2_star: 0,
          count_1_star: 0,
        }),
      ),
    );
    renderUi(<ReviewList productId={PRODUCT_ID} pageSize={5} />);
    expect(await screen.findByText('Halaman 1 ulasan')).toBeInTheDocument();
    const next = await screen.findByRole('button', { name: 'Halaman berikutnya' });
    await waitFor(() => expect(next).toBeEnabled());
    await userEvent.click(next);
    expect(await screen.findByText('Halaman 2 ulasan')).toBeInTheDocument();
    await waitFor(() => expect(next).toBeDisabled());
  });

  it('hides the helpful vote until the API has it', () => {
    const review = {
      id: 'r1',
      productId: PRODUCT_ID,
      rating: 5,
      body: 'Bagus',
      createdAt: reviewRow.created_at,
      helpfulCount: 0,
    } as const;
    const { unmount } = renderUi(<ReviewItem review={review} />);
    expect(screen.queryByRole('button', { name: /bermanfaat/i })).not.toBeInTheDocument();
    unmount();

    capabilities.enabled = true;
    renderUi(<ReviewItem review={review} />);
    expect(screen.getByRole('button', { name: /bermanfaat/i })).toBeInTheDocument();
  });

  it('offers the form once per customer and a sign-in link to guests', async () => {
    server.use(
      http.get(apiPath('/products/:id/reviews'), () =>
        HttpResponse.json([{ ...reviewRow, user_id: customer.id }]),
      ),
    );
    const { unmount } = renderUi(<ReviewForm productId={PRODUCT_ID} />);
    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/login/),
    );
    unmount();

    auth.user = customer;
    renderUi(<ReviewForm productId={PRODUCT_ID} />);
    expect(await screen.findByText(/Anda sudah mengulas produk ini/)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });
});
