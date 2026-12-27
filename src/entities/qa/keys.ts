/** Prefix of every question list, for all products or for one. */
export function getQuestionListsKey(productId?: string) {
  return productId ? (['questions', 'list', productId] as const) : (['questions', 'list'] as const);
}

export function getQuestionListKey(
  productId: string,
  params?: { page?: number; pageSize?: number },
) {
  return [...getQuestionListsKey(productId), params ?? {}] as const;
}
