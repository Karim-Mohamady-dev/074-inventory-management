export interface Product {
  id: string
  name: string
  sku: string
  category: string
  price: number
  stock: number
  minStock: number
  supplier: string
}

export interface Movement {
  id: string
  productId: string
  type: 'in' | 'out'
  qty: number
  date: string
  note: string
}

export const categories = ['Electronics', 'Home', 'Office', 'Kitchen', 'Accessories']

export const seedProducts: Product[] = [
  { id: 'p1', name: 'Wireless headphones', sku: 'ELC-101', category: 'Electronics', price: 49.99, stock: 34, minStock: 10, supplier: 'North Sound Co' },
  { id: 'p2', name: 'Mechanical keyboard', sku: 'ELC-102', category: 'Electronics', price: 89.5, stock: 8, minStock: 10, supplier: 'North Sound Co' },
  { id: 'p3', name: 'Desk lamp', sku: 'HOM-201', category: 'Home', price: 24.99, stock: 57, minStock: 15, supplier: 'Bright Home Ltd' },
  { id: 'p4', name: 'Notebook set of 3', sku: 'OFF-301', category: 'Office', price: 12.49, stock: 0, minStock: 20, supplier: 'Paper Trail' },
  { id: 'p5', name: 'Ceramic mug', sku: 'KIT-401', category: 'Kitchen', price: 9.99, stock: 120, minStock: 30, supplier: 'Bright Home Ltd' },
  { id: 'p6', name: 'USB-C cable 2m', sku: 'ACC-501', category: 'Accessories', price: 7.99, stock: 210, minStock: 50, supplier: 'Cable Works' },
  { id: 'p7', name: 'Ergonomic chair', sku: 'OFF-302', category: 'Office', price: 199.99, stock: 6, minStock: 5, supplier: 'Paper Trail' },
  { id: 'p8', name: 'Blender 1.5L', sku: 'KIT-402', category: 'Kitchen', price: 59.99, stock: 18, minStock: 8, supplier: 'Bright Home Ltd' },
]

export const seedMovements: Movement[] = [
  { id: 'm1', productId: 'p1', type: 'in', qty: 20, date: '2026-11-24', note: 'Delivery from North Sound Co' },
  { id: 'm2', productId: 'p5', type: 'out', qty: 12, date: '2026-11-24', note: 'Retail sale' },
  { id: 'm3', productId: 'p2', type: 'out', qty: 4, date: '2026-11-23', note: 'Online order' },
  { id: 'm4', productId: 'p6', type: 'in', qty: 100, date: '2026-11-22', note: 'Delivery from Cable Works' },
  { id: 'm5', productId: 'p4', type: 'out', qty: 25, date: '2026-11-21', note: 'Wholesale order' },
  { id: 'm6', productId: 'p3', type: 'in', qty: 30, date: '2026-11-20', note: 'Delivery from Bright Home Ltd' },
]

export function uid(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4)
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}
