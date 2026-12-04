export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  priceKes: number;
  category: string;
  inStock: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
