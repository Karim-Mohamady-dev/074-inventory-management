import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowsDownUp,
  Bell,
  ChartBar,
  DownloadSimple,
  MagnifyingGlass,
  Package,
  PencilSimple,
  Plus,
  SquaresFour,
  Trash,
  Translate,
  Warehouse,
} from '@phosphor-icons/react'
import { Badge, EmptyState, Field, Modal, StatCard } from './components/ui.tsx'
import { formatDate, formatMoney, formatNumber, t, type Lang } from './lib/i18n.ts'
import {
  categories,
  seedMovements,
  seedProducts,
  todayISO,
  uid,
  type Movement,
  type Product,
} from './lib/data.ts'

type View = 'dashboard' | 'products' | 'movements' | 'alerts' | 'reports'

function useStoredState<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage unavailable */
    }
  }, [key, value])
  return [value, setValue]
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

interface ProductForm {
  name: string
  sku: string
  category: string
  price: string
  stock: string
  minStock: string
  supplier: string
}

const emptyForm: ProductForm = {
  name: '',
  sku: '',
  category: categories[0],
  price: '',
  stock: '',
  minStock: '',
  supplier: '',
}

export default function App() {
  const [lang, setLang] = useStoredState<Lang>('074-inventory-lang', 'en')
  const [products, setProducts] = useStoredState<Product[]>('074-inventory-products', seedProducts)
  const [movements, setMovements] = useStoredState<Movement[]>('074-inventory-movements', seedMovements)
  const [view, setView] = useState<View>('dashboard')
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [moveFilter, setMoveFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [form, setForm] = useState<ProductForm>(emptyForm)
  const [errors, setErrors] = useState<Partial<Record<keyof ProductForm, string>>>({})
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null)
  const [adjustType, setAdjustType] = useState<'in' | 'out'>('in')
  const [adjustQty, setAdjustQty] = useState('')
  const [adjustNote, setAdjustNote] = useState('')
  const [adjustError, setAdjustError] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), 350)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  const tr = (key: string) => t(lang, key)
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const lowStock = useMemo(() => products.filter((p) => p.stock <= p.minStock), [products])
  const stockValue = products.reduce((s, p) => s + p.price * p.stock, 0)
  const units = products.reduce((s, p) => s + p.stock, 0)
  const outCount = products.filter((p) => p.stock === 0).length

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase()
    const matchQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.supplier.toLowerCase().includes(q)
    const matchCat = catFilter === 'all' || p.category === catFilter
    const matchStock =
      stockFilter === 'all' ||
      (stockFilter === 'low' && p.stock <= p.minStock && p.stock > 0) ||
      (stockFilter === 'out' && p.stock === 0) ||
      (stockFilter === 'in' && p.stock > p.minStock)
    return matchQ && matchCat && matchStock
  })

  const filteredMovements = movements.filter((m) => moveFilter === 'all' || m.type === moveFilter)

  const categoryTotals = categories
    .map((c) => {
      const items = products.filter((p) => p.category === c)
      return {
        category: c,
        count: items.length,
        units: items.reduce((s, p) => s + p.stock, 0),
        value: items.reduce((s, p) => s + p.price * p.stock, 0),
      }
    })
    .filter((c) => c.count > 0)
  const maxCatValue = Math.max(1, ...categoryTotals.map((c) => c.value))

  function openNew() {
    setEditing(null)
    setForm(emptyForm)
    setErrors({})
    setFormOpen(true)
  }

  function openEdit(p: Product) {
    setEditing(p)
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category,
      price: String(p.price),
      stock: String(p.stock),
      minStock: String(p.minStock),
      supplier: p.supplier,
    })
    setErrors({})
    setFormOpen(true)
  }

  function saveProduct() {
    const next: Partial<Record<keyof ProductForm, string>> = {}
    if (!form.name.trim()) next.name = tr('common.required')
    if (!form.sku.trim()) next.sku = tr('common.required')
    else if (products.some((p) => p.sku.toLowerCase() === form.sku.trim().toLowerCase() && p.id !== editing?.id))
      next.sku = tr('products.skuTaken')
    const price = Number(form.price)
    if (form.price.trim() === '' || Number.isNaN(price)) next.price = tr('common.mustBeNumber')
    else if (price <= 0) next.price = tr('common.mustBePositive')
    const stock = Number(form.stock)
    if (form.stock.trim() === '' || Number.isNaN(stock)) next.stock = tr('common.mustBeNumber')
    else if (stock < 0) next.stock = tr('common.mustBeZeroOrMore')
    const min = Number(form.minStock)
    if (form.minStock.trim() === '' || Number.isNaN(min)) next.minStock = tr('common.mustBeNumber')
    else if (min < 0) next.minStock = tr('common.mustBeZeroOrMore')
    setErrors(next)
    if (Object.keys(next).length > 0) return
    const product: Product = {
      id: editing?.id ?? uid(),
      name: form.name.trim(),
      sku: form.sku.trim().toUpperCase(),
      category: form.category,
      price,
      stock: Math.floor(stock),
      minStock: Math.floor(min),
      supplier: form.supplier.trim(),
    }
    setProducts((prev) => (editing ? prev.map((p) => (p.id === editing.id ? product : p)) : [product, ...prev]))
    setFormOpen(false)
    setToast(tr('common.saved'))
  }

  function saveAdjustment() {
    if (!adjustProduct) return
    const qty = Number(adjustQty)
    if (adjustQty.trim() === '' || Number.isNaN(qty) || qty <= 0) {
      setAdjustError(tr('common.mustBePositive'))
      return
    }
    if (adjustType === 'out' && qty > adjustProduct.stock) {
      setAdjustError(tr('adjust.notEnough'))
      return
    }
    const movement: Movement = {
      id: uid(),
      productId: adjustProduct.id,
      type: adjustType,
      qty: Math.floor(qty),
      date: todayISO(),
      note: adjustNote.trim(),
    }
    setMovements((prev) => [movement, ...prev])
    setProducts((prev) =>
      prev.map((p) =>
        p.id === adjustProduct.id
          ? { ...p, stock: adjustType === 'in' ? p.stock + Math.floor(qty) : p.stock - Math.floor(qty) }
          : p,
      ),
    )
    setAdjustProduct(null)
    setAdjustQty('')
    setAdjustNote('')
    setAdjustError('')
    setToast(tr('common.saved'))
  }

  function confirmDelete() {
    if (!deleteId) return
    setProducts((prev) => prev.filter((p) => p.id !== deleteId))
    setMovements((prev) => prev.filter((m) => m.productId !== deleteId))
    setDeleteId(null)
    setToast(tr('common.deleted'))
  }

  const navItems: { id: View; icon: ReactNode }[] = [
    { id: 'dashboard', icon: <SquaresFour size={20} /> },
    { id: 'products', icon: <Package size={20} /> },
    { id: 'movements', icon: <ArrowsDownUp size={20} /> },
    { id: 'alerts', icon: <Bell size={20} /> },
    { id: 'reports', icon: <ChartBar size={20} /> },
  ]

  const stockBadge = (p: Product) =>
    p.stock === 0 ? (
      <Badge tone="red">{tr('products.out')}</Badge>
    ) : p.stock <= p.minStock ? (
      <Badge tone="amber">{tr('products.low')}</Badge>
    ) : (
      <Badge tone="green">{tr('products.inStock')}</Badge>
    )

  return (
    <div className="min-h-screen flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:start-2 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:rounded-lg">
        {tr('common.search')}
      </a>
      <aside className="hidden md:flex flex-col w-64 shrink-0 bg-[#181818] text-white p-4 sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-2 py-4">
          <span className="accent-bg rounded-xl p-2 inline-flex"><Warehouse size={22} /></span>
          <div>
            <p className="text-lg font-semibold">{tr('app.name')}</p>
            <p className="text-xs font-normal text-neutral-400">{tr('app.tagline')}</p>
          </div>
        </div>
        <nav className="flex flex-col gap-2 mt-4" aria-label="Main">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${view === item.id ? 'nav-item-active' : ''}`}
              onClick={() => setView(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
            >
              {item.icon}
              {tr(`nav.${item.id}`)}
              {item.id === 'alerts' && lowStock.length > 0 ? (
                <span className="ms-auto bg-red-500 text-white text-xs font-semibold rounded-full px-2 py-0.5">{lowStock.length}</span>
              ) : null}
            </button>
          ))}
        </nav>
        <p className="mt-auto text-xs font-normal text-neutral-400 px-2">{tr('app.demo')}</p>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#F5F5F5]/90 backdrop-blur border-b border-neutral-200 px-4 py-4">
          <div className="flex items-center gap-4 max-w-7xl mx-auto">
            <span className="md:hidden accent-bg text-white rounded-xl p-2 inline-flex"><Warehouse size={20} /></span>
            <h1 className="text-2xl font-semibold hidden sm:block">{tr(`nav.${view}`)}</h1>
            <div className="flex-1" />
            <div className="relative hidden sm:block w-64">
              <MagnifyingGlass size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-neutral-400" />
              <input
                className="input !ps-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('app.searchPlaceholder')}
                aria-label={tr('common.search')}
              />
            </div>
            <button type="button" className="btn-ghost" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label={tr('app.language')}>
              <Translate size={18} />
              {lang === 'en' ? 'العربية' : 'English'}
            </button>
          </div>
          <nav className="md:hidden flex gap-2 overflow-x-auto mt-4 pb-1" aria-label="Main">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${view === item.id ? 'accent-bg text-white' : 'bg-white border border-neutral-200'}`}
                onClick={() => setView(item.id)}
              >
                {tr(`nav.${item.id}`)}
              </button>
            ))}
          </nav>
        </header>

        <main id="main" className="flex-1 px-4 py-8">
          <div className="max-w-7xl mx-auto">
            {!loaded ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="card p-4 h-24 animate-pulse bg-neutral-100" />
                ))}
              </div>
            ) : view === 'dashboard' ? (
              <div className="flex flex-col gap-4">
                <p className="text-base font-normal text-neutral-500">{tr('dashboard.subtitle')}</p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard label={tr('dashboard.totalProducts')} value={formatNumber(lang, products.length)} icon={<Package size={20} />} />
                  <StatCard label={tr('dashboard.stockValue')} value={formatMoney(lang, stockValue)} icon={<ChartBar size={20} />} />
                  <StatCard label={tr('dashboard.unitsInStock')} value={formatNumber(lang, units)} icon={<Warehouse size={20} />} />
                  <StatCard label={tr('dashboard.lowStock')} value={formatNumber(lang, lowStock.length)} sub={`${formatNumber(lang, outCount)} ${tr('dashboard.outOfStock')}`} icon={<Bell size={20} />} />
                </div>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4" aria-label={tr('dashboard.stockByCategory')}>
                    <h2 className="text-xl font-semibold mb-4">{tr('dashboard.stockByCategory')}</h2>
                    {categoryTotals.length === 0 ? (
                      <EmptyState title={tr('products.emptyTitle')} body={tr('products.emptyBody')} actionLabel={tr('products.addProduct')} onAction={openNew} />
                    ) : (
                      <ul className="flex flex-col gap-4">
                        {categoryTotals.map((c) => (
                          <li key={c.category}>
                            <div className="flex justify-between text-sm font-medium mb-2">
                              <span>{c.category}</span>
                              <span>{formatMoney(lang, c.value)}</span>
                            </div>
                            <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                              <div className="h-full accent-bg rounded-full" style={{ width: `${Math.round((c.value / maxCatValue) * 100)}%` }} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section className="card p-4" aria-label={tr('dashboard.recentMovements')}>
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-xl font-semibold">{tr('dashboard.recentMovements')}</h2>
                      <button type="button" className="btn-ghost" onClick={() => setView('movements')}>{tr('dashboard.viewAll')}</button>
                    </div>
                    {movements.length === 0 ? (
                      <EmptyState title={tr('dashboard.noMovements')} body={tr('dashboard.noMovementsBody')} />
                    ) : (
                      <ul className="flex flex-col divide-y divide-neutral-100">
                        {movements.slice(0, 5).map((m) => (
                          <li key={m.id} className="flex items-center gap-4 py-3">
                            <Badge tone={m.type === 'in' ? 'green' : 'amber'}>{tr(`movements.${m.type}`)}</Badge>
                            <span className="text-sm font-medium flex-1">{productById.get(m.productId)?.name ?? m.productId}</span>
                            <span className="text-sm font-semibold">{m.type === 'in' ? '+' : '-'}{formatNumber(lang, m.qty)}</span>
                            <span className="text-xs font-normal text-neutral-500">{formatDate(lang, m.date)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
                <section className="card p-4" aria-label={tr('dashboard.lowStockList')}>
                  <h2 className="text-xl font-semibold mb-4">{tr('dashboard.lowStockList')}</h2>
                  {lowStock.length === 0 ? (
                    <EmptyState title={tr('dashboard.noLowStock')} body={tr('dashboard.noLowStockBody')} />
                  ) : (
                    <ul className="flex flex-col divide-y divide-neutral-100">
                      {lowStock.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-center gap-4 py-3">
                          <span className="text-sm font-medium flex-1 min-w-32">{p.name}</span>
                          {stockBadge(p)}
                          <span className="text-sm font-normal text-neutral-500">{tr('alerts.current')}: {formatNumber(lang, p.stock)} · {tr('alerts.minimum')}: {formatNumber(lang, p.minStock)}</span>
                          <button type="button" className="btn-ghost" onClick={() => { setAdjustProduct(p); setAdjustType('in'); setAdjustQty(''); setAdjustNote(''); setAdjustError('') }}>{tr('alerts.restock')}</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            ) : view === 'products' ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-base font-normal text-neutral-500 flex-1">{tr('products.subtitle')}</p>
                  <button type="button" className="btn-accent" onClick={openNew}><Plus size={18} />{tr('products.addProduct')}</button>
                </div>
                <div className="flex flex-wrap gap-4">
                  <select className="input !w-auto" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label={tr('products.filterCategory')}>
                    <option value="all">{tr('common.all')}</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select className="input !w-auto" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} aria-label={tr('products.filterStock')}>
                    <option value="all">{tr('common.all')}</option>
                    <option value="in">{tr('products.inStock')}</option>
                    <option value="low">{tr('products.low')}</option>
                    <option value="out">{tr('products.out')}</option>
                  </select>
                  {(search || catFilter !== 'all' || stockFilter !== 'all') && (
                    <button type="button" className="btn-ghost" onClick={() => { setSearch(''); setCatFilter('all'); setStockFilter('all') }}>{tr('common.clearFilters')}</button>
                  )}
                </div>
                {filteredProducts.length === 0 ? (
                  <EmptyState title={search || catFilter !== 'all' || stockFilter !== 'all' ? tr('common.noResults') : tr('products.emptyTitle')} body={search || catFilter !== 'all' || stockFilter !== 'all' ? tr('common.noResultsBody') : tr('products.emptyBody')} actionLabel={tr('products.addProduct')} onAction={openNew} />
                ) : (
                  <div className="card overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead>
                        <tr className="text-start text-neutral-500 border-b border-neutral-100">
                          <th className="text-start font-medium p-4">{tr('products.name')}</th>
                          <th className="text-start font-medium p-4">{tr('products.sku')}</th>
                          <th className="text-start font-medium p-4">{tr('products.category')}</th>
                          <th className="text-start font-medium p-4">{tr('products.price')}</th>
                          <th className="text-start font-medium p-4">{tr('products.stock')}</th>
                          <th className="text-start font-medium p-4">{tr('products.status')}</th>
                          <th className="text-start font-medium p-4">{tr('common.actions')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredProducts.map((p) => (
                          <tr key={p.id} className="border-b border-neutral-100 last:border-0">
                            <td className="p-4 font-medium">{p.name}</td>
                            <td className="p-4 text-neutral-500">{p.sku}</td>
                            <td className="p-4">{p.category}</td>
                            <td className="p-4">{formatMoney(lang, p.price)}</td>
                            <td className="p-4 font-semibold">{formatNumber(lang, p.stock)}</td>
                            <td className="p-4">{stockBadge(p)}</td>
                            <td className="p-4">
                              <div className="flex gap-2">
                                <button type="button" className="btn-ghost !p-2" onClick={() => { setAdjustProduct(p); setAdjustType('in'); setAdjustQty(''); setAdjustNote(''); setAdjustError('') }} aria-label={tr('products.adjustStock')}><ArrowsDownUp size={16} /></button>
                                <button type="button" className="btn-ghost !p-2" onClick={() => openEdit(p)} aria-label={tr('common.edit')}><PencilSimple size={16} /></button>
                                <button type="button" className="btn-ghost !p-2" onClick={() => setDeleteId(p.id)} aria-label={tr('common.delete')}><Trash size={16} /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : view === 'movements' ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-base font-normal text-neutral-500 flex-1">{tr('movements.subtitle')}</p>
                  <button type="button" className="btn-ghost" onClick={() => downloadCsv('stock-movements.csv', [[tr('movements.product'), tr('movements.type'), tr('movements.quantity'), tr('movements.date'), tr('movements.note')], ...filteredMovements.map((m) => [productById.get(m.productId)?.name ?? m.productId, tr(`movements.${m.type}`), String(m.qty), m.date, m.note])])}>
                    <DownloadSimple size={18} />{tr('common.exportCsv')}
                  </button>
                  <select className="input !w-auto" value={moveFilter} onChange={(e) => setMoveFilter(e.target.value)} aria-label={tr('movements.filterType')}>
                    <option value="all">{tr('common.all')}</option>
                    <option value="in">{tr('movements.in')}</option>
                    <option value="out">{tr('movements.out')}</option>
                  </select>
                </div>
                {filteredMovements.length === 0 ? (
                  <EmptyState title={tr('movements.emptyTitle')} body={tr('movements.emptyBody')} />
                ) : (
                  <div className="card overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead>
                        <tr className="text-start text-neutral-500 border-b border-neutral-100">
                          <th className="text-start font-medium p-4">{tr('movements.product')}</th>
                          <th className="text-start font-medium p-4">{tr('movements.type')}</th>
                          <th className="text-start font-medium p-4">{tr('movements.quantity')}</th>
                          <th className="text-start font-medium p-4">{tr('movements.date')}</th>
                          <th className="text-start font-medium p-4">{tr('movements.note')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredMovements.map((m) => (
                          <tr key={m.id} className="border-b border-neutral-100 last:border-0">
                            <td className="p-4 font-medium">{productById.get(m.productId)?.name ?? m.productId}</td>
                            <td className="p-4"><Badge tone={m.type === 'in' ? 'green' : 'amber'}>{tr(`movements.${m.type}`)}</Badge></td>
                            <td className="p-4 font-semibold">{m.type === 'in' ? '+' : '-'}{formatNumber(lang, m.qty)}</td>
                            <td className="p-4">{formatDate(lang, m.date)}</td>
                            <td className="p-4 text-neutral-500">{m.note || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : view === 'alerts' ? (
              <div className="flex flex-col gap-4">
                <p className="text-base font-normal text-neutral-500">{tr('alerts.subtitle')}</p>
                {lowStock.length === 0 ? (
                  <EmptyState title={tr('alerts.emptyTitle')} body={tr('alerts.emptyBody')} />
                ) : (
                  <div className="grid md:grid-cols-2 gap-4">
                    {lowStock.map((p) => (
                      <div key={p.id} className="card p-4 flex flex-wrap items-center gap-4">
                        <span className="bg-red-100 text-red-800 rounded-lg p-2 inline-flex"><Bell size={20} /></span>
                        <div className="flex-1 min-w-32">
                          <p className="text-base font-semibold">{p.name}</p>
                          <p className="text-sm font-normal text-neutral-500">{tr('alerts.current')}: {formatNumber(lang, p.stock)} · {tr('alerts.minimum')}: {formatNumber(lang, p.minStock)}</p>
                        </div>
                        {stockBadge(p)}
                        <button type="button" className="btn-accent" onClick={() => { setAdjustProduct(p); setAdjustType('in'); setAdjustQty(''); setAdjustNote(''); setAdjustError('') }}>{tr('alerts.restock')}</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-base font-normal text-neutral-500 flex-1">{tr('reports.subtitle')}</p>
                  <button type="button" className="btn-ghost" onClick={() => downloadCsv('inventory-report.csv', [[tr('products.category'), tr('reports.items'), tr('reports.units'), tr('reports.totalValue')], ...categoryTotals.map((c) => [c.category, String(c.count), String(c.units), c.value.toFixed(2)])])}>
                    <DownloadSimple size={18} />{tr('common.exportCsv')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <StatCard label={tr('reports.totalValue')} value={formatMoney(lang, stockValue)} icon={<ChartBar size={20} />} />
                  <StatCard label={tr('reports.units')} value={formatNumber(lang, units)} icon={<Package size={20} />} />
                </div>
                <div className="card overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="text-start text-neutral-500 border-b border-neutral-100">
                        <th className="text-start font-medium p-4">{tr('products.category')}</th>
                        <th className="text-start font-medium p-4">{tr('reports.items')}</th>
                        <th className="text-start font-medium p-4">{tr('reports.units')}</th>
                        <th className="text-start font-medium p-4">{tr('reports.totalValue')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryTotals.map((c) => (
                        <tr key={c.category} className="border-b border-neutral-100 last:border-0">
                          <td className="p-4 font-medium">{c.category}</td>
                          <td className="p-4">{formatNumber(lang, c.count)}</td>
                          <td className="p-4">{formatNumber(lang, c.units)}</td>
                          <td className="p-4 font-semibold">{formatMoney(lang, c.value)}</td>
                        </tr>
                      ))}
                      <tr className="font-semibold">
                        <td className="p-4">{tr('reports.grandTotal')}</td>
                        <td className="p-4">{formatNumber(lang, products.length)}</td>
                        <td className="p-4">{formatNumber(lang, units)}</td>
                        <td className="p-4">{formatMoney(lang, stockValue)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </main>
        <footer className="px-4 py-4 text-center text-xs font-normal text-neutral-500">
          {tr('app.name')} · {tr('app.demo')}
        </footer>
      </div>

      {formOpen && (
        <Modal title={editing ? tr('products.editProduct') : tr('products.addProduct')} onClose={() => setFormOpen(false)}>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); saveProduct() }}>
            <Field label={tr('products.name')} error={errors.name}>
              <input className={`input ${errors.name ? 'input-error' : ''}`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={tr('products.sku')} error={errors.sku}>
                <input className={`input ${errors.sku ? 'input-error' : ''}`} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
              </Field>
              <Field label={tr('products.category')}>
                <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Field label={tr('products.price')} error={errors.price}>
                <input className={`input ${errors.price ? 'input-error' : ''}`} type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </Field>
              <Field label={tr('products.stock')} error={errors.stock}>
                <input className={`input ${errors.stock ? 'input-error' : ''}`} type="number" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              </Field>
              <Field label={tr('products.minStock')} error={errors.minStock}>
                <input className={`input ${errors.minStock ? 'input-error' : ''}`} type="number" min="0" step="1" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} />
              </Field>
            </div>
            <Field label={tr('products.supplier')}>
              <input className="input" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
            </Field>
            <div className="flex gap-4 justify-end">
              <button type="button" className="btn-ghost" onClick={() => setFormOpen(false)}>{tr('common.cancel')}</button>
              <button type="submit" className="btn-accent">{tr('common.save')}</button>
            </div>
          </form>
        </Modal>
      )}

      {adjustProduct && (
        <Modal title={tr('adjust.title')} onClose={() => setAdjustProduct(null)}>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); saveAdjustment() }}>
            <p className="text-base font-medium">{adjustProduct.name} · {tr('products.stock')}: {formatNumber(lang, adjustProduct.stock)}</p>
            <Field label={tr('adjust.type')}>
              <select className="input" value={adjustType} onChange={(e) => setAdjustType(e.target.value as 'in' | 'out')}>
                <option value="in">{tr('adjust.in')}</option>
                <option value="out">{tr('adjust.out')}</option>
              </select>
            </Field>
            <Field label={tr('adjust.quantity')} error={adjustError}>
              <input className={`input ${adjustError ? 'input-error' : ''}`} type="number" min="1" step="1" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
            </Field>
            <Field label={tr('adjust.note')}>
              <input className="input" value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder={tr('adjust.notePlaceholder')} />
            </Field>
            <div className="flex gap-4 justify-end">
              <button type="button" className="btn-ghost" onClick={() => setAdjustProduct(null)}>{tr('common.cancel')}</button>
              <button type="submit" className="btn-accent">{tr('common.save')}</button>
            </div>
          </form>
        </Modal>
      )}

      {deleteId && (
        <Modal title={tr('common.confirmDelete')} onClose={() => setDeleteId(null)}>
          <p className="text-sm font-normal text-neutral-500 mb-4">{tr('common.confirmDeleteBody')}</p>
          <div className="flex gap-4 justify-end">
            <button type="button" className="btn-ghost" onClick={() => setDeleteId(null)}>{tr('common.cancel')}</button>
            <button type="button" className="btn-danger" onClick={confirmDelete}>{tr('common.yesDelete')}</button>
          </div>
        </Modal>
      )}

      {toast && (
        <div className="fixed bottom-4 start-1/2 -translate-x-1/2 z-50 bg-[#181818] text-white text-sm font-medium px-4 py-2 rounded-full" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
