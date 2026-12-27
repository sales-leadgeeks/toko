export const ordersKeys = {
  list: (page: number, limit: number) => ['orders', 'list', page, limit] as const,
  history: (limit: number) => ['orders', 'history', limit] as const,
  shipment: (orderId: string) => ['orders', 'shipment', orderId] as const,
};
