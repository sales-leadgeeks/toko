/** What to call an order on screen: its number, or a short piece of the id for old orders. */
export function orderReference(order: { id: string; orderNumber?: string | null }): string {
  return order.orderNumber || order.id.slice(0, 8).toUpperCase();
}
