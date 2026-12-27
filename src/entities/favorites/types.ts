// Raw API type (snake_case from backend)
export interface ApiFavoriteItem {
  product_id: string;
  product_name: string;
  product_slug: string;
  price: number;
  image_url?: string | null;
  created_at: string;
}

/** What is needed to list a product before (or without) asking the API. */
export interface FavoriteProduct {
  productId: string;
  productName: string;
  productSlug: string;
  price: number;
  imageUrl?: string;
}

// Entity type (camelCase for frontend)
export interface FavoriteItem extends FavoriteProduct {
  createdAt: string;
}

export interface FavoritesResponse {
  items: FavoriteItem[];
}

export interface ToggleFavoriteResponse {
  favorited: boolean;
}
