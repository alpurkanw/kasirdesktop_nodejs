type PaymentMethod = 'CASH' | 'QRIS' | 'TRANSFER' | 'CC'
type DiscountType = 'none' | 'percent' | 'amount'
type AppTab = 'pos' | 'monitoring' | 'reports' | 'settings'
type UserRole = 'owner' | 'admin' | 'cashier'
type ProductCategory = 'all' | 'discount' | 'food' | 'drink'

type ProductCatalogItem = {
  id: string
  name: string
  price: number
  category: Exclude<ProductCategory, 'all' | 'discount'>
}

type CustomerOption = {
  id: string
  name: string
  phone?: string
}

type CartItem = {
  productId: string
  productName: string
  qty: number
  price: number
  itemDiscountType: DiscountType
  itemDiscountValue: number
}

type MonitoringTransaction = {
  id: string
  invoice_no: string
  tx_time: string
  grand_total: string
  payment_method?: string
  store_id?: string
}

type MonitoringDetail = {
  transaction: {
    id: string
    invoice_no: string
    tx_time: string
    subtotal?: string
    item_discount_total?: string
    checkout_discount_type?: string
    checkout_discount_value?: string
    checkout_discount_amount?: string
    tax_percent?: string
    tax_amount?: string
    grand_total: string
    payment_method: string
    cashier_user_id?: string
    store_id?: string
  }
  items: Array<{
    product_id: string
    product_name: string
    qty: string
    price: string
    item_discount_type: string
    item_discount_value: string
    item_discount_amount: string
    line_total: string
  }>
  discount_audits: Array<{
    discount_scope: string
    discount_type: string
    discount_value: string
    approved_by_user_id: string
    reason?: string
    created_at?: string
  }>
}

type TransactionPayload = {
  invoiceNo: string
  subtotal: number
  itemDiscountTotal: number
  checkoutDiscountType: DiscountType
  checkoutDiscountValue: number
  checkoutDiscountAmount: number
  taxPercent: number
  taxAmount: number
  grandTotal: number
  paymentMethod: PaymentMethod
  items: Array<{
    productId: string
    productName: string
    qty: number
    price: number
    itemDiscountType: DiscountType
    itemDiscountValue: number
    itemDiscountAmount: number
    lineTotal: number
  }>
}

const PRODUCTS: ProductCatalogItem[] = [
  { id: 'SKU-KOPI', name: 'Kopi Susu', price: 18000, category: 'drink' },
  { id: 'SKU-TEH', name: 'Teh Lemon', price: 12000, category: 'drink' },
  { id: 'SKU-NASI', name: 'Nasi Goreng', price: 28000, category: 'food' },
  { id: 'SKU-MIE', name: 'Mie Ayam', price: 22000, category: 'food' },
  { id: 'SKU-AIR', name: 'Air Mineral', price: 6000, category: 'drink' },
  { id: 'SKU-AYAM', name: 'Ayam Bakar', price: 32000, category: 'food' }
]

const CUSTOMERS: CustomerOption[] = [
  { id: 'CUST-001', name: 'Umum' },
  { id: 'CUST-002', name: 'Budi Santoso', phone: '0812-0000-1111' },
  { id: 'CUST-003', name: 'Siti Rahma', phone: '0812-0000-2222' },
  { id: 'CUST-004', name: 'Andi Pratama', phone: '0812-0000-3333' },
  { id: 'CUST-005', name: 'Toko Melati', phone: '0812-0000-4444' }
]

const state: {
  tab: AppTab
  cart: CartItem[]
  checkoutDiscountType: DiscountType
  checkoutDiscountValue: number
  taxPercent: number
  paymentMethod: PaymentMethod
  monitorRows: MonitoringTransaction[]
  monitorDetail: MonitoringDetail | null
  currentUser: { username: string; role: UserRole } | null
  appName: string
  selectedCustomer: CustomerOption
  menuOpen: boolean
  drawerDismissBound: boolean
  connectionTimer: number | null
  lastFailedPayload: TransactionPayload | null
  customerModalQuery: string
  activeProductCategory: ProductCategory
  orderType: 'dine-in' | 'take-away'
  serviceChargePercent: number
  takeAwayFeePercent: number
} = {
  tab: 'pos',
  cart: [],
  checkoutDiscountType: 'none',
  checkoutDiscountValue: 0,
  taxPercent: 11,
  paymentMethod: 'CASH',
  monitorRows: [],
  monitorDetail: null,
  currentUser: null,
  appName: 'Kasir Multi-Toko',
  selectedCustomer: CUSTOMERS[0],
  menuOpen: false,
  drawerDismissBound: false,
  connectionTimer: null,
  lastFailedPayload: null,
  customerModalQuery: '',
  activeProductCategory: 'all',
  orderType: 'dine-in',
  serviceChargePercent: 15,
  takeAwayFeePercent: 5
}

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null
}

function getInputValue(id: string): string {
  const node = byId<HTMLInputElement>(id)
  return node?.value?.trim() || ''
}

function setInputValue(id: string, value: string): void {
  const node = byId<HTMLInputElement>(id)
  if (node) node.value = value
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(value)
}

function formatRupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)}`
}

function statusMessage(message: string, isError = false): void {
  const node = byId<HTMLParagraphElement>('statusMessage')
  if (!node) return
  node.textContent = message
  node.classList.toggle('is-error', isError)
}

function loginStatus(message: string, isError = false): void {
  const node = byId<HTMLParagraphElement>('loginStatus')
  if (!node) return
  node.textContent = message
  node.classList.toggle('is-error', isError)
}

function applyDrawerState(): void {
  const layout = byId<HTMLDivElement>('mainLayout')
  if (!layout) return
  layout.classList.toggle('menu-open', state.menuOpen)
}

function bindDrawerDismissBehavior(): void {
  if (state.drawerDismissBound) return
  state.drawerDismissBound = true

  document.addEventListener('click', (event) => {
    if (!state.menuOpen) return
    const target = event.target as HTMLElement | null
    if (!target) return

    const insideDrawer = Boolean(target.closest('.sidebar-drawer'))
    const onToggleButton = Boolean(target.closest('#menuToggleBtn'))
    if (!insideDrawer && !onToggleButton) {
      state.menuOpen = false
      applyDrawerState()
    }
  })
}

function updateTopBrandName(): void {
  const titleNode = byId<HTMLElement>('topBrandName')
  if (titleNode) {
    titleNode.textContent = state.appName
  }
}

function updateReceiptCustomerLabel(): void {
  const node = byId<HTMLElement>('selectedCustomerName')
  if (!node) return
  node.textContent = state.selectedCustomer?.name || 'Umum'
}

function openModal(modalId: string): void {
  const modal = byId<HTMLElement>(modalId)
  if (!modal) return
  modal.classList.add('is-open')
}

function closeModal(modalId: string): void {
  const modal = byId<HTMLElement>(modalId)
  if (!modal) return
  modal.classList.remove('is-open')
}

function renderCustomerOptions(): void {
  const list = byId<HTMLDivElement>('customerResults')
  if (!list) return

  const query = state.customerModalQuery.toLowerCase()
  const filtered = CUSTOMERS.filter((customer) => {
    if (!query) return true
    return customer.name.toLowerCase().includes(query) || (customer.phone || '').includes(query)
  })

  list.innerHTML = filtered.length
    ? filtered
        .map(
          (customer) => `
            <button type="button" class="customer-row btn btn-light" data-customer-id="${customer.id}">
              <span>
                <strong>${customer.name}</strong>
                <small>${customer.phone || 'Tanpa nomor'}</small>
              </span>
              <span class="customer-pill">Pilih</span>
            </button>`
        )
        .join('')
    : '<p class="customer-empty mb-0">Customer tidak ditemukan.</p>'

  document.querySelectorAll<HTMLButtonElement>('button[data-customer-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.customerId || ''
      const customer = CUSTOMERS.find((item) => item.id === id)
      if (!customer) return

      state.selectedCustomer = customer
      updateReceiptCustomerLabel()
      closeModal('customerModal')
    })
  })
}

function syncPaymentFieldsFromState(): void {
  const paymentMethod = byId<HTMLSelectElement>('paymentMethod')
  if (paymentMethod) paymentMethod.value = state.paymentMethod

  const checkoutDiscountType = byId<HTMLSelectElement>('checkoutDiscountType')
  if (checkoutDiscountType) checkoutDiscountType.value = state.checkoutDiscountType

  setInputValue('checkoutDiscountValue', String(state.checkoutDiscountValue))
}

function renderSelectedCustomerHeader(): void {
  const header = byId<HTMLDivElement>('selectedCustomerHeader')
  if (!header) return
  header.innerHTML = `Customer: <strong id="selectedCustomerName">${state.selectedCustomer?.name || 'Umum'}</strong>`
  updateReceiptCustomerLabel()
}

function renderBackendStatusBadge(isOnline: boolean, detail?: string): void {
  const badge = byId<HTMLSpanElement>('backendStatusBadge')
  if (!badge) return

  badge.textContent = isOnline ? 'Online' : 'Offline'
  badge.classList.toggle('text-bg-success', isOnline)
  badge.classList.toggle('text-bg-danger', !isOnline)
  badge.title = detail || (isOnline ? 'Backend online' : 'Backend offline')
}

async function checkBackendConnection(): Promise<void> {
  const result = await window.api.pingBackend()
  renderBackendStatusBadge(result.ok, result.message)
}

function updateRetryButtonState(): void {
  const retryBtn = byId<HTMLButtonElement>('retryLastBtn')
  if (!retryBtn) return
  retryBtn.disabled = !state.lastFailedPayload
}

function productArtwork(product: ProductCatalogItem): string {
  const svgById: Record<string, string> = {
    'SKU-KOPI': `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="20" fill="#e8fbfd"/>
        <circle cx="60" cy="64" r="28" fill="#ffffff"/>
        <ellipse cx="60" cy="66" rx="18" ry="14" fill="#b67a4b"/>
        <rect x="78" y="52" width="12" height="26" rx="6" fill="#ffffff" stroke="#0dcaf0" stroke-width="4"/>
        <path d="M42 45c4-12 32-12 36 0" stroke="#0dcaf0" stroke-width="6" stroke-linecap="round" fill="none"/>
      </svg>`,
    'SKU-TEH': `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="20" fill="#effcf4"/>
        <path d="M34 56c0-12 12-20 26-20s26 8 26 20c0 16-11 26-26 26S34 72 34 56Z" fill="#ffffff"/>
        <path d="M42 56c0-7 8-12 18-12s18 5 18 12-8 12-18 12-18-5-18-12Z" fill="#86d672"/>
        <path d="M84 55h9c5 0 8 4 8 9s-3 9-8 9h-8" fill="none" stroke="#0dcaf0" stroke-width="4" stroke-linecap="round"/>
        <path d="M48 40c8-10 16-10 24 0" stroke="#0dcaf0" stroke-width="5" stroke-linecap="round" fill="none"/>
      </svg>`,
    'SKU-NASI': `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="20" fill="#fff6e8"/>
        <circle cx="60" cy="63" r="27" fill="#ffffff"/>
        <path d="M38 63c0-12 10-22 22-22s22 10 22 22" fill="#f0d7a8"/>
        <circle cx="50" cy="62" r="4" fill="#e15d44"/>
        <circle cx="60" cy="58" r="4" fill="#6dbb61"/>
        <circle cx="70" cy="64" r="4" fill="#e15d44"/>
      </svg>`,
    'SKU-MIE': `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="20" fill="#fff7ef"/>
        <path d="M34 58c6-10 18-16 26-16s20 6 26 16c-6 14-16 22-26 22S40 72 34 58Z" fill="#ffffff"/>
        <path d="M42 56c10 8 26 8 36 0" stroke="#d59a4a" stroke-width="5" stroke-linecap="round" fill="none"/>
        <path d="M44 64c8 6 24 6 32 0" stroke="#d59a4a" stroke-width="5" stroke-linecap="round" fill="none"/>
        <circle cx="49" cy="50" r="4" fill="#8acb66"/>
        <circle cx="61" cy="46" r="4" fill="#e15d44"/>
        <circle cx="73" cy="50" r="4" fill="#8acb66"/>
      </svg>`,
    'SKU-AIR': `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="20" fill="#edf8ff"/>
        <rect x="45" y="30" width="30" height="58" rx="12" fill="#ffffff" stroke="#0dcaf0" stroke-width="4"/>
        <rect x="50" y="42" width="20" height="36" rx="9" fill="#a7e5ff"/>
        <rect x="49" y="22" width="22" height="10" rx="5" fill="#0dcaf0"/>
      </svg>`,
    'SKU-AYAM': `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="20" fill="#fff1ec"/>
        <path d="M37 70c8-18 38-18 46 0-4 12-14 18-23 18s-19-6-23-18Z" fill="#c96d34"/>
        <path d="M72 44c8 4 12 10 13 18-8 0-15-3-20-9" stroke="#0dcaf0" stroke-width="5" stroke-linecap="round" fill="none"/>
        <circle cx="84" cy="38" r="4" fill="#e15d44"/>
        <circle cx="90" cy="46" r="4" fill="#8acb66"/>
      </svg>`
  }

  const svg =
    svgById[product.id] ||
    `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <rect width="120" height="120" rx="20" fill="#eafcff"/>
      <circle cx="60" cy="60" r="28" fill="#ffffff"/>
      <circle cx="60" cy="60" r="16" fill="#0dcaf0" opacity="0.26"/>
    </svg>`

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

function renderLoginLayout(): void {
  const app = byId<HTMLDivElement>('app')
  if (!app) return

  app.innerHTML = `
    <div class="login-shell d-flex align-items-center justify-content-center">
      <section class="login-card card shadow-sm border-0">
        <div class="card-body p-4">
          <div class="login-logo-wrap">
            <div class="login-logo">K</div>
            <div>
              <p class="login-logo-label mb-0">Kasir</p>
              <p class="login-logo-sub mb-0">Desktop POS</p>
            </div>
          </div>
          <h1 class="h4 mb-2">Login Kasir Desktop</h1>
          <p class="text-secondary mb-3">Masuk dulu sebelum mengakses menu utama.</p>
          <div class="mb-3">
            <label class="form-label">Username</label>
            <input id="loginUsername" class="form-control" type="text" placeholder="owner" />
          </div>
          <div class="mb-3">
            <label class="form-label">Password</label>
            <input id="loginPassword" class="form-control" type="password" placeholder="Minimal 6 karakter" />
          </div>
          <button id="loginBtn" class="btn btn-info text-white w-100" type="button">Masuk</button>
          <p id="loginStatus" class="login-status small text-secondary mt-3 mb-0">Default owner: owner / owner123</p>
        </div>
      </section>
    </div>
  `

  const usernameInput = byId<HTMLInputElement>('loginUsername')
  const passwordInput = byId<HTMLInputElement>('loginPassword')
  const loginButton = byId<HTMLButtonElement>('loginBtn')

  usernameInput?.focus()
  usernameInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      passwordInput?.focus()
    }
  })

  passwordInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      loginButton?.click()
    }
  })

  loginButton?.addEventListener('click', async () => {
    const username = getInputValue('loginUsername')
    const password = getInputValue('loginPassword')

    const result = await window.api.login({ username, password })
    if (!result.ok || !result.user) {
      loginStatus(result.message, true)
      return
    }

    state.currentUser = result.user
    initAppLayout()
    await afterLoginLoaded()
  })
}

function lineDiscountAmount(item: CartItem): number {
  const gross = item.price * item.qty
  if (item.itemDiscountType === 'percent') {
    return Math.min((gross * item.itemDiscountValue) / 100, gross)
  }
  if (item.itemDiscountType === 'amount') {
    return Math.min(item.itemDiscountValue, gross)
  }
  return 0
}

function cartSubtotal(): number {
  return state.cart.reduce((sum, item) => sum + item.price * item.qty, 0)
}

function cartItemDiscountTotal(): number {
  return state.cart.reduce((sum, item) => sum + lineDiscountAmount(item), 0)
}

function checkoutDiscountAmount(taxableBase: number): number {
  if (state.checkoutDiscountType === 'percent') {
    return Math.min((taxableBase * state.checkoutDiscountValue) / 100, taxableBase)
  }
  if (state.checkoutDiscountType === 'amount') {
    return Math.min(state.checkoutDiscountValue, taxableBase)
  }
  return 0
}

function renderReceiptItems(): void {
  const list = byId<HTMLDivElement>('cartRows')
  if (!list) return

  if (!state.cart.length) {
    list.innerHTML = '<p class="receipt-empty">Belum ada item.</p>'
    return
  }

  list.innerHTML = state.cart
    .map((item, idx) => {
      const gross = item.qty * item.price
      const discount = lineDiscountAmount(item)
      const net = gross - discount

      return `
        <div class="receipt-row">
          <div class="receipt-row-left">
            <span class="receipt-item-name">${item.productName}</span>
            <button type="button" class="receipt-remove" data-remove-index="${idx}" aria-label="Hapus item">x</button>
            <span class="receipt-item-qty">${item.qty}</span>
          </div>
          <span class="receipt-item-total">${formatRupiah(net)}</span>
        </div>`
    })
    .join('')

  document.querySelectorAll<HTMLButtonElement>('button[data-remove-index]').forEach((button) => {
    button.addEventListener('click', () => {
      const idx = Number(button.dataset.removeIndex || '-1')
      if (idx >= 0) {
        state.cart.splice(idx, 1)
        renderPosSummary()
      }
    })
  })
}

function renderPosSummary(): void {
  renderReceiptItems()

  const subtotal = cartSubtotal()
  const itemDiscount = cartItemDiscountTotal()
  const taxableBase = Math.max(0, subtotal - itemDiscount)
  const checkoutDisc = checkoutDiscountAmount(taxableBase)
  const subTotalAfterDiscount = Math.max(0, taxableBase - checkoutDisc)
  const serviceCharge = (subTotalAfterDiscount * state.serviceChargePercent) / 100
  const takeAwayFee = (subTotalAfterDiscount * state.takeAwayFeePercent) / 100
  const grandTotal = subTotalAfterDiscount + serviceCharge + takeAwayFee

  const discountDisplay = itemDiscount + checkoutDisc

  const subtotalNode = byId<HTMLElement>('summarySubTotal')
  const discountNode = byId<HTMLElement>('summaryDiscount')
  const serviceNode = byId<HTMLElement>('summaryServiceCharge')
  const takeAwayNode = byId<HTMLElement>('summaryTakeAway')
  const grandTotalNode = byId<HTMLElement>('chargeBillLabel')

  if (subtotalNode) subtotalNode.textContent = formatRupiah(subTotalAfterDiscount)
  if (discountNode) discountNode.textContent = `(${formatRupiah(discountDisplay)})`
  if (serviceNode) serviceNode.textContent = formatRupiah(serviceCharge)
  if (takeAwayNode) takeAwayNode.textContent = formatRupiah(takeAwayFee)
  if (grandTotalNode) grandTotalNode.textContent = `Charge ${formatRupiah(grandTotal)}`
}

function generateInvoiceNo(): string {
  const now = new Date()
  const stamp = now
    .toISOString()
    .replace(/[-:.TZ]/g, '')
    .slice(0, 14)
  return `INV-${stamp}`
}

async function submitOnlinePayload(payload: TransactionPayload, isRetry = false): Promise<void> {
  const result = await window.api.submitTransactionOnline(payload)
  statusMessage(result.message, !result.ok)

  if (result.ok) {
    state.lastFailedPayload = null
    updateRetryButtonState()
    if (!isRetry) {
      state.cart = []
      setInputValue('invoiceNo', generateInvoiceNo())
      renderPosSummary()
    }
    await checkBackendConnection()
    await loadMonitoring()
    return
  }

  state.lastFailedPayload = payload
  updateRetryButtonState()
  await checkBackendConnection()
}

async function checkoutOnline(): Promise<void> {
  if (!state.cart.length) {
    statusMessage('Keranjang kosong, tambahkan produk dulu.', true)
    return
  }

  const invoiceNo = getInputValue('invoiceNo') || generateInvoiceNo()
  const subtotal = cartSubtotal()
  const itemDiscountTotal = cartItemDiscountTotal()
  const taxableBase = Math.max(0, subtotal - itemDiscountTotal)
  const checkoutDiscount = checkoutDiscountAmount(taxableBase)
  const subTotalAfterDiscount = Math.max(0, taxableBase - checkoutDiscount)
  const serviceCharge = (subTotalAfterDiscount * state.serviceChargePercent) / 100
  const takeAwayFee = (subTotalAfterDiscount * state.takeAwayFeePercent) / 100
  const taxAmount = 0
  const grandTotal = subTotalAfterDiscount + serviceCharge + takeAwayFee

  const payload: TransactionPayload = {
    invoiceNo,
    subtotal,
    itemDiscountTotal,
    checkoutDiscountType: state.checkoutDiscountType,
    checkoutDiscountValue: state.checkoutDiscountValue,
    checkoutDiscountAmount: checkoutDiscount,
    taxPercent: 0,
    taxAmount,
    grandTotal,
    paymentMethod: state.paymentMethod,
    items: state.cart.map((item) => {
      const gross = item.qty * item.price
      const discount = lineDiscountAmount(item)
      return {
        productId: item.productId,
        productName: item.productName,
        qty: item.qty,
        price: item.price,
        itemDiscountType: item.itemDiscountType,
        itemDiscountValue: item.itemDiscountValue,
        itemDiscountAmount: discount,
        lineTotal: gross - discount
      }
    })
  }

  await submitOnlinePayload(payload)
}

function renderMonitoringRows(): void {
  const body = byId<HTMLTableSectionElement>('monitorRows')
  if (!body) return

  if (!state.monitorRows.length) {
    body.innerHTML = '<tr><td colspan="5">Belum ada data transaksi.</td></tr>'
    return
  }

  body.innerHTML = state.monitorRows
    .map((row) => {
      return `<tr>
        <td>${row.invoice_no}</td>
        <td>${row.tx_time}</td>
        <td>${row.payment_method || '-'}</td>
        <td>${formatCurrency(Number(row.grand_total || 0))}</td>
        <td><button class="btn btn-sm btn-outline-primary" data-monitor-id="${row.id}">Detail</button></td>
      </tr>`
    })
    .join('')

  document.querySelectorAll<HTMLButtonElement>('button[data-monitor-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.monitorId || ''
      const detail = await window.api.getTransactionDetail({ transactionId: id })
      if (!detail.ok || !detail.data) {
        statusMessage(detail.message || 'Gagal memuat detail transaksi.', true)
        return
      }
      state.monitorDetail = detail.data as MonitoringDetail
      renderMonitoringDetail()
    })
  })
}

function renderMonitoringDetail(): void {
  const node = byId<HTMLDivElement>('monitorDetail')
  if (!node) return

  if (!state.monitorDetail) {
    node.innerHTML = '<p class="monitor-empty">Klik Detail untuk melihat transaksi.</p>'
    return
  }

  const detail = state.monitorDetail
  const tx = detail.transaction

  const itemRows = detail.items.length
    ? detail.items
        .map((item) => {
          return `<tr>
            <td>${item.product_name}</td>
            <td>${item.qty}</td>
            <td>${formatCurrency(Number(item.price || 0))}</td>
            <td>${item.item_discount_type} ${item.item_discount_value}</td>
            <td>${formatCurrency(Number(item.line_total || 0))}</td>
          </tr>`
        })
        .join('')
    : '<tr><td colspan="5">Tidak ada item.</td></tr>'

  const auditRows = detail.discount_audits.length
    ? detail.discount_audits
        .map((audit) => {
          return `<tr>
            <td>${audit.discount_scope}</td>
            <td>${audit.discount_type}</td>
            <td>${audit.discount_value}</td>
            <td>${audit.approved_by_user_id}</td>
            <td>${audit.reason || '-'}</td>
          </tr>`
        })
        .join('')
    : '<tr><td colspan="5">Tidak ada audit diskon.</td></tr>'

  node.innerHTML = `
    <div class="monitor-detail-grid">
      <div class="monitor-detail-card"><span>Invoice</span><strong>${tx.invoice_no}</strong></div>
      <div class="monitor-detail-card"><span>Waktu</span><strong>${tx.tx_time}</strong></div>
      <div class="monitor-detail-card"><span>Pembayaran</span><strong>${tx.payment_method}</strong></div>
      <div class="monitor-detail-card"><span>Grand Total</span><strong>${formatCurrency(Number(tx.grand_total || 0))}</strong></div>
    </div>

    <div class="monitor-detail-meta">
      <p>Subtotal: ${formatCurrency(Number(tx.subtotal || 0))}</p>
      <p>Diskon Item: ${formatCurrency(Number(tx.item_discount_total || 0))}</p>
      <p>Diskon Checkout: ${tx.checkout_discount_type || 'none'} (${tx.checkout_discount_value || '0'})</p>
      <p>Pajak: ${tx.tax_percent || '0'}% (${formatCurrency(Number(tx.tax_amount || 0))})</p>
      <p>Kasir: ${tx.cashier_user_id || '-'}</p>
      <p>Store: ${tx.store_id || '-'}</p>
    </div>

    <h3 class="monitor-subtitle">Item Transaksi</h3>
    <div class="monitor-table-wrap">
      <table class="monitor-table">
        <thead>
          <tr><th>Produk</th><th>Qty</th><th>Harga</th><th>Diskon</th><th>Total</th></tr>
        </thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>

    <h3 class="monitor-subtitle">Audit Diskon</h3>
    <div class="monitor-table-wrap">
      <table class="monitor-table">
        <thead>
          <tr><th>Scope</th><th>Tipe</th><th>Nilai</th><th>Approved By</th><th>Alasan</th></tr>
        </thead>
        <tbody>${auditRows}</tbody>
      </table>
    </div>
  `
}

async function loadMonitoring(): Promise<void> {
  const tenantId = getInputValue('tenantId')
  const storeId = getInputValue('storeId')
  const startDate = getInputValue('monitorStart')
  const endDate = getInputValue('monitorEnd')

  const response = await window.api.listTransactions({
    tenantId,
    storeId,
    startDate,
    endDate,
    page: 1,
    limit: 20
  })

  if (!response.ok || !response.data) {
    statusMessage(response.message || 'Gagal memuat monitoring transaksi.', true)
    state.monitorRows = []
    renderMonitoringRows()
    return
  }

  state.monitorRows = response.data as MonitoringTransaction[]
  const summary = byId<HTMLParagraphElement>('monitorSummary')
  if (summary && response.pagination) {
    summary.textContent = `Menampilkan ${state.monitorRows.length} dari total ${response.pagination.total} transaksi.`
  }

  renderMonitoringRows()
}

function setActiveTab(tab: AppTab): void {
  state.tab = tab
  document.querySelectorAll<HTMLElement>('[data-tab-view]').forEach((view) => {
    const isActive = view.dataset.tabView === tab
    view.classList.toggle('hidden', !isActive)
  })

  document.querySelectorAll<HTMLButtonElement>('[data-tab-button]').forEach((btn) => {
    const active = btn.dataset.tabButton === tab
    btn.classList.toggle('active', active)
  })

  state.menuOpen = false
  applyDrawerState()
}

function renderUserRows(
  users: Array<{ username: string; role: UserRole; createdAt: string }>
): void {
  const body = byId<HTMLTableSectionElement>('userRows')
  if (!body) return

  if (!users.length) {
    body.innerHTML = '<tr><td colspan="3">Belum ada user karyawan.</td></tr>'
    return
  }

  body.innerHTML = users
    .map(
      (user) =>
        `<tr><td>${user.username}</td><td>${user.role}</td><td>${new Date(user.createdAt).toLocaleString('id-ID')}</td></tr>`
    )
    .join('')
}

async function loadUsersForOwner(): Promise<void> {
  if (!state.currentUser || state.currentUser.role !== 'owner') return
  const result = await window.api.listUsers({ actorUsername: state.currentUser.username })
  if (!result.ok || !result.data) {
    statusMessage(result.message || 'Gagal memuat daftar user.', true)
    return
  }
  renderUserRows(result.data)
}

function initAppLayout(): void {
  const app = byId<HTMLDivElement>('app')
  if (!app || !state.currentUser) return

  const version = window.electron.process.versions
  const ownerSection =
    state.currentUser.role === 'owner'
      ? `
      <article class="panel card border-0 shadow-sm mt-3">
        <div class="card-body">
        <h2>Manajemen Karyawan (Owner)</h2>
        <div class="sync-form">
          <label>Username Baru <input id="newUserUsername" class="form-control" type="text" /></label>
          <label>Password Baru <input id="newUserPassword" class="form-control" type="password" /></label>
          <label>Role
            <select id="newUserRole" class="form-select">
              <option value="cashier">cashier</option>
              <option value="admin">admin</option>
              <option value="owner">owner</option>
            </select>
          </label>
        </div>
        <div class="sync-actions">
          <button id="createUserBtn" class="btn btn-info text-white">Tambah Karyawan</button>
          <button id="refreshUsersBtn" class="btn btn-outline-info">Refresh Daftar User</button>
        </div>
        <div class="monitor-table-wrap">
          <table class="monitor-table table table-sm table-hover mb-0">
            <thead><tr><th>Username</th><th>Role</th><th>Dibuat</th></tr></thead>
            <tbody id="userRows"><tr><td colspan="3">Belum ada user karyawan.</td></tr></tbody>
          </table>
        </div>
        </div>
      </article>
      `
      : ''

  app.innerHTML = `
    <div id="mainLayout" class="layout">
      <aside class="sidebar-drawer">
        <div class="drawer-header">
          <h2>Menu</h2>
          <p>${state.currentUser.username} (${state.currentUser.role})</p>
        </div>
        <button data-tab-button="monitoring" class="btn btn-outline-info">Dashboard</button>
        <button data-tab-button="pos" class="btn btn-info text-white active">Penjualan</button>
        <button data-tab-button="reports" class="btn btn-outline-info">Laporan</button>
        <button data-tab-button="settings" class="btn btn-outline-info">Setting</button>
        <button id="logoutBtn" class="btn btn-danger">Logout</button>
        <p class="version">Electron ${version.electron}</p>
      </aside>

      <main class="content">
        <header class="topbar">
          <div class="topbar-left">
            <button id="menuToggleBtn" class="menu-toggle btn btn-sm btn-light" aria-label="Toggle menu">☰</button>
          </div>
          <h1 id="topBrandName" class="topbar-title">${state.appName}</h1>
          <div class="topbar-right">
            <span class="outbox">Koneksi: <span id="backendStatusBadge" class="badge text-bg-secondary">Cek...</span></span>
          </div>
        </header>

        <header class="subbar">
          <p id="statusMessage">Aplikasi kasir siap digunakan.</p>
        </header>

        <section data-tab-view="pos" class="view p-3 pos-view">
          <div class="pos-shell">
            <article class="panel card border-0 shadow-sm pos-left pos-catalog">
              <div class="card-body">
              <div class="product-categories" id="productCategoryTabs"></div>
              <div class="products" id="productButtons"></div>
              </div>
            </article>

            <article class="panel card border-0 shadow-sm pos-right receipt-panel">
              <div class="card-body receipt-body">
              <div class="receipt-top-tools">
                <button id="openPaymentModalBtn" type="button" class="btn billing-list-btn" aria-label="Buka menu billing">
                  <span class="billing-icon">☰</span>
                  <small>Billing List</small>
                </button>
                <button id="openCustomerModalBtn" type="button" class="btn receipt-customer-btn">+ Add Customer</button>
              </div>

              <div class="receipt-order-type-wrap">
                <select id="orderTypeSelect" class="form-select receipt-order-type">
                  <option value="dine-in">Dine In</option>
                  <option value="take-away">Take Away</option>
                </select>
              </div>

              <div id="selectedCustomerHeader" class="receipt-customer hidden">Customer: <strong id="selectedCustomerName">${state.selectedCustomer.name}</strong></div>

              <div id="cartRows" class="receipt-list"></div>

              <div class="receipt-summary">
                <div class="receipt-summary-row">
                  <span>Discounts</span>
                  <strong id="summaryDiscount">(Rp 0)</strong>
                </div>
                <div class="receipt-summary-row">
                  <span>Sub-Total</span>
                  <strong id="summarySubTotal">Rp 0</strong>
                </div>
                <div class="receipt-summary-row muted">
                  <span>Service Charge (15%)</span>
                  <strong id="summaryServiceCharge">Rp 0</strong>
                </div>
                <div class="receipt-summary-row muted">
                  <span>Take Away Fee (5%)</span>
                  <strong id="summaryTakeAway">Rp 0</strong>
                </div>
              </div>

              <div class="receipt-actions">
                <button id="clearSaleBtn" class="btn btn-light receipt-clear-btn">Clear sale</button>
                <button id="saveBillBtn" class="btn btn-light">Save Bill</button>
                <button id="printBillBtn" class="btn btn-light">Print Bill</button>
                <button id="splitBillBtn" class="btn btn-light split-bill-btn">Split Bill</button>
                <button id="chargeBillBtn" class="btn btn-primary charge-bill-btn">Charge Rp 0</button>
              </div>
              </div>
            </article>
          </div>
        </section>

        <section data-tab-view="monitoring" class="view hidden p-3">
          <article class="panel card border-0 shadow-sm">
            <div class="card-body">
            <h2>Monitoring Owner/Admin</h2>
            <div class="monitor-form">
              <label>Tanggal Mulai <input id="monitorStart" class="form-control" type="date" /></label>
              <label>Tanggal Akhir <input id="monitorEnd" class="form-control" type="date" /></label>
              <button id="loadMonitoring" class="btn btn-info text-white">Muat Monitoring</button>
            </div>
            <p id="monitorSummary" class="monitor-summary">Belum memuat data transaksi.</p>
            <div class="monitor-table-wrap">
              <table class="monitor-table table table-sm table-hover mb-0">
                <thead>
                  <tr><th>Invoice</th><th>Waktu</th><th>Metode</th><th>Grand Total</th><th>Aksi</th></tr>
                </thead>
                <tbody id="monitorRows"><tr><td colspan="5">Belum ada data transaksi.</td></tr></tbody>
              </table>
            </div>
            <div id="monitorDetail" class="monitor-detail"><p class="monitor-empty">Klik Detail untuk melihat transaksi.</p></div>
            </div>
          </article>
        </section>

        <section data-tab-view="reports" class="view hidden p-3">
          <article class="panel card border-0 shadow-sm">
            <div class="card-body">
            <h2>Export Laporan Excel</h2>
            <div class="report-form">
              <label>Tanggal Mulai <input id="reportStart" class="form-control" type="date" /></label>
              <label>Tanggal Akhir <input id="reportEnd" class="form-control" type="date" /></label>
              <button id="exportExcel" class="btn btn-success">Export Excel</button>
            </div>
            </div>
          </article>
        </section>

        <section data-tab-view="settings" class="view hidden p-3">
          <article class="panel card border-0 shadow-sm">
            <div class="card-body">
            <h2>Identitas Kasir</h2>
            <div class="sync-form">
              <label>Nama Kasir (judul navbar)
                <input id="appNameInput" class="form-control" type="text" ${state.currentUser.role === 'owner' ? '' : 'disabled'} />
              </label>
            </div>
            <div class="sync-actions">
              <button id="saveAppNameBtn" class="btn btn-info text-white" ${state.currentUser.role === 'owner' ? '' : 'disabled'}>Simpan Nama Kasir</button>
            </div>
            </div>
          </article>

          <article class="panel card border-0 shadow-sm mt-3">
            <div class="card-body">
            <h2>Pengaturan Sinkronisasi</h2>
            <div class="sync-form">
              <label>Tenant ID <input id="tenantId" class="form-control" type="text" /></label>
              <label>Store ID <input id="storeId" class="form-control" type="text" /></label>
              <label>Sync URL <input id="syncUrl" class="form-control" type="text" /></label>
            </div>
            <div class="sync-actions">
              <button id="saveSyncSettings" class="btn btn-info text-white">Simpan Pengaturan Online</button>
            </div>
            </div>
          </article>

          <article class="panel card border-0 shadow-sm mt-3">
            <div class="card-body">
            <h2>Ganti Password</h2>
            <div class="sync-form">
              <label>Password Lama <input id="currentPassword" class="form-control" type="password" /></label>
              <label>Password Baru <input id="newPassword" class="form-control" type="password" /></label>
            </div>
            <div class="sync-actions">
              <button id="changePasswordBtn" class="btn btn-info text-white">Update Password</button>
            </div>
            </div>
          </article>

          ${ownerSection}
        </section>

        <div id="customerModal" class="modal-overlay" aria-hidden="true">
          <div class="modal-card card shadow border-0">
            <div class="card-body">
              <div class="modal-head">
                <h3>Pilih Customer</h3>
                <button type="button" class="btn-close" data-close-modal="customerModal" aria-label="Tutup"></button>
              </div>
              <input id="customerSearchInput" class="form-control mb-3" type="text" placeholder="Cari nama customer atau nomor" />
              <div id="customerResults" class="customer-results"></div>
            </div>
          </div>
        </div>

        <div id="paymentModal" class="modal-overlay" aria-hidden="true">
          <div class="modal-card card shadow border-0">
            <div class="card-body">
              <div class="modal-head">
                <h3>Metode Bayar dan Diskon</h3>
                <button type="button" class="btn-close" data-close-modal="paymentModal" aria-label="Tutup"></button>
              </div>
              <div class="inline-fields">
                <label>Metode Bayar
                  <select id="paymentMethod" class="form-select">
                    <option value="CASH">CASH</option>
                    <option value="QRIS">QRIS</option>
                    <option value="TRANSFER">TRANSFER</option>
                    <option value="CC">CC</option>
                  </select>
                </label>
                <label>Tipe Diskon Checkout
                  <select id="checkoutDiscountType" class="form-select">
                    <option value="none">none</option>
                    <option value="percent">percent</option>
                    <option value="amount">amount</option>
                  </select>
                </label>
                <label>Nilai Diskon <input id="checkoutDiscountValue" class="form-control" type="number" min="0" value="0" /></label>
              </div>
              <div class="modal-actions mt-3">
                <button type="button" id="savePaymentModalBtn" class="btn btn-info text-white">Simpan</button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  `

  bindTabs()
  bindDrawerDismissBehavior()
  renderProductButtons()
  renderProductCategoryTabs()
  renderSelectedCustomerHeader()
  renderCustomerOptions()
  syncPaymentFieldsFromState()
  bindActions()
  setDefaultDates()
  renderPosSummary()
  renderMonitoringDetail()
  setActiveTab('pos')
  applyDrawerState()
  updateTopBrandName()
}

function bindTabs(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-tab-button]').forEach((button) => {
    button.addEventListener('click', () => {
      const tab = (button.dataset.tabButton || 'pos') as AppTab
      setActiveTab(tab)
    })
  })
}

function renderProductButtons(): void {
  const wrap = byId<HTMLDivElement>('productButtons')
  if (!wrap) return

  const filteredProducts = PRODUCTS.filter((item) => {
    if (state.activeProductCategory === 'all') return true
    if (state.activeProductCategory === 'discount') return item.price >= 20000
    return item.category === state.activeProductCategory
  })

  wrap.innerHTML = filteredProducts
    .map(
      (item) =>
        `<button type="button" class="product-btn btn btn-light" data-product-id="${item.id}">
        <span class="product-card-image">
          <img src="${productArtwork(item)}" alt="${item.name}" />
        </span>
        <span class="product-card-name">${item.name}</span>
        <span class="product-card-price">${formatRupiah(item.price)}</span>
      </button>`
    )
    .join('')

  document.querySelectorAll<HTMLButtonElement>('button[data-product-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.productId || ''
      const product = PRODUCTS.find((p) => p.id === id)
      if (!product) return

      const found = state.cart.find((item) => item.productId === product.id)
      if (found) {
        found.qty += 1
      } else {
        state.cart.push({
          productId: product.id,
          productName: product.name,
          qty: 1,
          price: product.price,
          itemDiscountType: 'none',
          itemDiscountValue: 0
        })
      }
      renderPosSummary()
    })
  })
}

function renderProductCategoryTabs(): void {
  const wrap = byId<HTMLDivElement>('productCategoryTabs')
  if (!wrap) return

  const categories: Array<{ key: ProductCategory; short: string; label: string }> = [
    { key: 'all', short: 'Al', label: 'All Items' },
    { key: 'discount', short: 'Rp', label: 'All Discounts' },
    { key: 'food', short: 'Fo', label: 'Food' },
    { key: 'drink', short: 'Dr', label: 'Drink' }
  ]

  wrap.innerHTML = categories
    .map((category) => {
      const activeClass = category.key === state.activeProductCategory ? 'active' : ''
      return `
        <button type="button" class="category-btn ${activeClass}" data-product-category="${category.key}">
          <span class="category-short">${category.short}</span>
          <span class="category-label">${category.label}</span>
        </button>`
    })
    .join('')

  document
    .querySelectorAll<HTMLButtonElement>('button[data-product-category]')
    .forEach((button) => {
      button.addEventListener('click', () => {
        state.activeProductCategory = (button.dataset.productCategory || 'all') as ProductCategory
        renderProductCategoryTabs()
        renderProductButtons()
      })
    })
}

async function loadSyncSettings(): Promise<void> {
  const settings = await window.api.getSyncSettings()
  setInputValue('tenantId', settings.tenantId)
  setInputValue('storeId', settings.storeId)
  setInputValue('syncUrl', settings.syncUrl)
}

async function loadAppProfile(): Promise<void> {
  const profile = await window.api.getAppProfile()
  state.appName = profile.appName || 'Kasir Multi-Toko'
  setInputValue('appNameInput', state.appName)
  updateTopBrandName()
}

function bindActions(): void {
  byId<HTMLButtonElement>('menuToggleBtn')?.addEventListener('click', () => {
    state.menuOpen = !state.menuOpen
    applyDrawerState()
  })

  byId<HTMLButtonElement>('openCustomerModalBtn')?.addEventListener('click', () => {
    state.customerModalQuery = ''
    const searchInput = byId<HTMLInputElement>('customerSearchInput')
    if (searchInput) searchInput.value = ''
    renderCustomerOptions()
    openModal('customerModal')
    searchInput?.focus()
  })

  byId<HTMLButtonElement>('openPaymentModalBtn')?.addEventListener('click', () => {
    syncPaymentFieldsFromState()
    openModal('paymentModal')
  })

  byId<HTMLSelectElement>('orderTypeSelect')?.addEventListener('change', () => {
    const value = byId<HTMLSelectElement>('orderTypeSelect')?.value || 'dine-in'
    state.orderType = value === 'take-away' ? 'take-away' : 'dine-in'
    renderPosSummary()
  })

  byId<HTMLElement>('customerModal')?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    if (target?.id === 'customerModal') {
      closeModal('customerModal')
    }
  })

  byId<HTMLElement>('paymentModal')?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    if (target?.id === 'paymentModal') {
      closeModal('paymentModal')
    }
  })

  document.querySelectorAll<HTMLButtonElement>('[data-close-modal]').forEach((button) => {
    button.addEventListener('click', () => {
      const modalId = button.dataset.closeModal || ''
      closeModal(modalId)
    })
  })

  byId<HTMLInputElement>('customerSearchInput')?.addEventListener('input', () => {
    state.customerModalQuery = getInputValue('customerSearchInput')
    renderCustomerOptions()
  })

  byId<HTMLButtonElement>('savePaymentModalBtn')?.addEventListener('click', () => {
    const paymentMethod = byId<HTMLSelectElement>('paymentMethod')?.value || 'CASH'
    const discountType = byId<HTMLSelectElement>('checkoutDiscountType')?.value || 'none'

    state.paymentMethod = paymentMethod as PaymentMethod
    state.checkoutDiscountType = discountType as DiscountType
    state.checkoutDiscountValue = Number(getInputValue('checkoutDiscountValue')) || 0

    renderPosSummary()
    closeModal('paymentModal')
  })

  byId<HTMLInputElement>('checkoutDiscountValue')?.addEventListener('input', () => {
    state.checkoutDiscountValue = Number(getInputValue('checkoutDiscountValue')) || 0
  })

  byId<HTMLSelectElement>('checkoutDiscountType')?.addEventListener('change', () => {
    state.checkoutDiscountType = (byId<HTMLSelectElement>('checkoutDiscountType')?.value ||
      'none') as DiscountType
  })

  byId<HTMLSelectElement>('paymentMethod')?.addEventListener('change', () => {
    state.paymentMethod = (byId<HTMLSelectElement>('paymentMethod')?.value ||
      'CASH') as PaymentMethod
  })

  byId<HTMLButtonElement>('logoutBtn')?.addEventListener('click', () => {
    if (state.connectionTimer) {
      window.clearInterval(state.connectionTimer)
      state.connectionTimer = null
    }
    state.currentUser = null
    state.cart = []
    state.monitorDetail = null
    state.lastFailedPayload = null
    state.selectedCustomer = CUSTOMERS[0]
    state.customerModalQuery = ''
    state.menuOpen = false
    state.activeProductCategory = 'all'
    renderLoginLayout()
  })

  byId<HTMLSelectElement>('checkoutDiscountType')?.addEventListener('change', () => {
    renderPosSummary()
  })

  byId<HTMLButtonElement>('chargeBillBtn')?.addEventListener('click', async () => {
    await checkoutOnline()
  })

  byId<HTMLButtonElement>('clearSaleBtn')?.addEventListener('click', () => {
    state.cart = []
    renderPosSummary()
    statusMessage('Nota dibersihkan.')
  })

  byId<HTMLButtonElement>('saveBillBtn')?.addEventListener('click', () => {
    statusMessage('Nota disimpan ke sesi kasir.')
  })

  byId<HTMLButtonElement>('printBillBtn')?.addEventListener('click', () => {
    window.print()
    statusMessage('Proses cetak nota dibuka.')
  })

  byId<HTMLButtonElement>('splitBillBtn')?.addEventListener('click', () => {
    statusMessage('Mode split bill segera hadir.', true)
  })

  byId<HTMLButtonElement>('saveSyncSettings')?.addEventListener('click', async () => {
    const result = await window.api.saveSyncSettings({
      tenantId: getInputValue('tenantId'),
      storeId: getInputValue('storeId'),
      syncUrl: getInputValue('syncUrl')
    })
    statusMessage(result.message, !result.ok)
  })

  byId<HTMLButtonElement>('loadMonitoring')?.addEventListener('click', async () => {
    await loadMonitoring()
  })

  byId<HTMLButtonElement>('exportExcel')?.addEventListener('click', async () => {
    const result = await window.api.openReportExcelExport({
      tenantId: getInputValue('tenantId'),
      storeId: getInputValue('storeId'),
      startDate: getInputValue('reportStart'),
      endDate: getInputValue('reportEnd')
    })
    statusMessage(result.message, !result.ok)
  })

  byId<HTMLButtonElement>('changePasswordBtn')?.addEventListener('click', async () => {
    if (!state.currentUser) return
    const result = await window.api.changePassword({
      username: state.currentUser.username,
      currentPassword: getInputValue('currentPassword'),
      newPassword: getInputValue('newPassword')
    })
    statusMessage(result.message, !result.ok)
    if (result.ok) {
      setInputValue('currentPassword', '')
      setInputValue('newPassword', '')
    }
  })

  byId<HTMLButtonElement>('saveAppNameBtn')?.addEventListener('click', async () => {
    if (!state.currentUser) return
    if (state.currentUser.role !== 'owner') {
      statusMessage('Hanya owner yang bisa mengubah nama kasir.', true)
      return
    }

    const appName = getInputValue('appNameInput')
    const result = await window.api.updateAppProfile({
      actorUsername: state.currentUser.username,
      appName
    })

    statusMessage(result.message, !result.ok)
    if (result.ok) {
      state.appName = appName
      updateTopBrandName()
    }
  })

  byId<HTMLButtonElement>('createUserBtn')?.addEventListener('click', async () => {
    if (!state.currentUser) return

    const result = await window.api.createUser({
      actorUsername: state.currentUser.username,
      username: getInputValue('newUserUsername'),
      password: getInputValue('newUserPassword'),
      role: (getInputValue('newUserRole') as UserRole) || 'cashier'
    })

    statusMessage(result.message, !result.ok)
    if (result.ok) {
      setInputValue('newUserUsername', '')
      setInputValue('newUserPassword', '')
      await loadUsersForOwner()
    }
  })

  byId<HTMLButtonElement>('refreshUsersBtn')?.addEventListener('click', async () => {
    await loadUsersForOwner()
  })
}

function setDefaultDates(): void {
  const today = new Date().toISOString().slice(0, 10)
  setInputValue('invoiceNo', generateInvoiceNo())
  setInputValue('monitorStart', today)
  setInputValue('monitorEnd', today)
  setInputValue('reportStart', today)
  setInputValue('reportEnd', today)
}

async function afterLoginLoaded(): Promise<void> {
  await loadAppProfile()
  await loadSyncSettings()
  await checkBackendConnection()
  if (state.connectionTimer) {
    window.clearInterval(state.connectionTimer)
  }
  state.connectionTimer = window.setInterval(() => {
    void checkBackendConnection()
  }, 15000)
  await loadMonitoring()
  await loadUsersForOwner()
  updateRetryButtonState()
}

function init(): void {
  window.addEventListener('DOMContentLoaded', () => {
    renderLoginLayout()
  })
}

init()
