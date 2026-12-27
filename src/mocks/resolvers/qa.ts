import { stableUuid } from '../factories/product';

import { requireMockUser } from './auth';
import { sessionValue } from './session';
import type { MockRequest, MockResult } from './types';

import type { ApiQuestion } from '@/entities/qa/types';

const SEED: { question: string; answer?: string }[] = [
  {
    question: 'Apakah produk ini bergaransi resmi?',
    answer: 'Ya, garansi resmi berlaku satu tahun sejak tanggal pembelian.',
  },
  {
    question: 'Berapa lama pengiriman ke Surabaya?',
    answer: 'Biasanya dua sampai tiga hari kerja dengan layanan reguler.',
  },
  {
    question: 'Apakah bisa ditukar kalau ukurannya tidak pas?',
    answer: 'Bisa, selama barang belum dipakai dan labelnya masih lengkap.',
  },
  { question: 'Apakah tersedia warna lain selain yang di foto?' },
  { question: 'Apakah kemasannya cocok untuk dijadikan hadiah?' },
];

const DAY_MS = 86_400_000;

type MockQuestion = ApiQuestion & {
  answered_by: string | null;
  updated_at: string;
  tenant_id: string;
};

function seedQuestions(productId: string): MockQuestion[] {
  return SEED.map(({ question, answer }, index) => {
    const at = new Date(Date.now() - (index + 1) * DAY_MS).toISOString();
    return {
      id: stableUuid(`question-${productId}-${index}`),
      product_id: productId,
      user_id: stableUuid(`asker-${index}`),
      question,
      answer: answer ?? null,
      answered_by: answer ? stableUuid('store-staff') : null,
      answered_at: answer ? at : null,
      helpful_count: answer ? 3 - index : 0,
      created_at: at,
      updated_at: at,
      tenant_id: 'tenant-mock',
    };
  });
}

/**
 * `products/:id/questions[/:questionId/(answer|vote)]`, mirroring toko-api
 * internal/qa: rows are raw columns in a bare array and the vote endpoint reads
 * `dir`, both unlike openapi.yaml (REQ-001).
 */
export function resolveQa(req: MockRequest): MockResult | undefined {
  const match = /^products\/([^/]+)\/questions(?:\/([^/]+)\/(answer|vote))?$/.exec(req.path);
  if (!match) return undefined;
  const [, productId, questionId, action] = match;
  const byProduct = sessionValue('qa', req.sessionId, () => new Map<string, MockQuestion[]>());
  const questions = byProduct.get(productId) ?? seedQuestions(productId);
  byProduct.set(productId, questions);

  if (!action && req.method === 'GET') {
    const page = Math.max(1, Number(req.searchParams.get('page')) || 1);
    const limit = Math.max(1, Number(req.searchParams.get('limit')) || 10);
    return questions.slice((page - 1) * limit, page * limit);
  }
  if (req.method !== 'POST') return undefined;

  const user = requireMockUser(req);
  if ('error' in user) return user;
  const now = new Date().toISOString();

  if (!action) {
    const created: MockQuestion = {
      id: stableUuid(`question-${productId}-new-${questions.length}`),
      product_id: productId,
      user_id: user.id,
      question: String(req.body?.question ?? ''),
      answer: null,
      answered_by: null,
      answered_at: null,
      helpful_count: 0,
      created_at: now,
      updated_at: now,
      tenant_id: 'tenant-mock',
    };
    questions.unshift(created);
    return { status: 201, ...created };
  }

  const question = questions.find(({ id }) => id === questionId);
  if (!question) {
    return { status: 404, error: { code: 'NOT_FOUND', message: 'question not found' } };
  }

  if (action === 'answer') {
    Object.assign(question, {
      answer: String(req.body?.answer ?? ''),
      answered_by: user.id,
      answered_at: now,
      updated_at: now,
    });
    return { ...question };
  }

  const votes = sessionValue('question-votes', req.sessionId, () => new Set<string>());
  const had = votes.has(question.id);
  if (req.body?.dir === 'clear') votes.delete(question.id);
  else votes.add(question.id);
  const hasVoted = votes.has(question.id);
  question.helpful_count += Number(hasVoted) - Number(had);
  return { helpfulCount: question.helpful_count, myVote: { hasVoted } };
}
