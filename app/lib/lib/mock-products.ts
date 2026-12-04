import { Product } from './types';

export const PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'Solar Desk Lamp',
    slug: 'solar-desk-lamp',
    description: 'USB & solar rechargeable warm LED study lamp.',
    priceKes: 1850,
    category: 'Electronics',
    inStock: true,
  },
  {
    id: 'prod-2',
    name: 'Woven Market Tote',
    slug: 'woven-market-tote',
    description: 'Handcrafted heavy-duty everyday carry bag.',
    priceKes: 1200,
    category: 'Lifestyle',
    inStock: true,
  },
  {
    id: 'prod-3',
    name: 'AA/AAA Fast Charger',
    slug: 'aa-aaa-fast-charger',
    description: '4-bay smart battery charger with overcharge protection.',
    priceKes: 1450,
    category: 'Electronics',
    inStock: true,
  },
  {
    id: 'prod-4',
    name: 'Ceramic Pour-Over Set',
    slug: 'ceramic-pour-over-set',
    description: 'Glazed coffee dripper and server for home brewing.',
    priceKes: 2400,
    category: 'Home',
    inStock: false,
  },
];
