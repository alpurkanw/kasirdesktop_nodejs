import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

type SyncEvent = {
  event_id: string
  aggregate_type: string
  aggregate_id: string
  event_type: string
  event_time: string
  payload: Record<string, unknown>
}

type SyncResult = {
  ok: boolean
  message: string
  pending: number
  processed?: number
}

type CheckoutDiscountType = 'none' | 'percent' | 'amount'

type TransactionInput = {
  invoiceNo: string
  subtotal: number
  itemDiscountTotal: number
  checkoutDiscountType: CheckoutDiscountType
  checkoutDiscountValue: number
  checkoutDiscountAmount: number
  taxPercent: number
  taxAmount: number
  grandTotal: number
  paymentMethod: 'CASH' | 'QRIS' | 'TRANSFER' | 'CC'
  items: Array<{
    productId: string
    productName: string
    qty: number
    price: number
    itemDiscountType: CheckoutDiscountType
    itemDiscountValue: number
    itemDiscountAmount: number
    lineTotal: number
  }>
}

type SyncSettings = {
  tenantId: string
  storeId: string
  syncUrl: string
  autoSyncIntervalMs: number
}

type AppProfile = {
  appName: string
}

type ReportExportPayload = {
  tenantId: string
  storeId?: string
  startDate: string
  endDate: string
}

type MonitoringListPayload = {
  tenantId: string
  storeId?: string
  startDate?: string
  endDate?: string
  page?: number
  limit?: number
}

type MonitoringDetailPayload = {
  transactionId: string
}

type UserRole = 'owner' | 'admin' | 'cashier'

type AuthUser = {
  username: string
  passwordHash: string
  role: UserRole
  createdAt: string
}

const DEFAULT_SYNC_URL = 'http://127.0.0.1:8080/api/sync/push'
const DEFAULT_REPORT_URL = 'http://127.0.0.1:8080/api/reports/transactions.xlsx'
const DEFAULT_AUTO_SYNC_INTERVAL_MS = 30000

function usersFilePath(): string {
  return join(app.getPath('userData'), 'auth-users.json')
}

function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex')
}

function settingsFilePath(): string {
  return join(app.getPath('userData'), 'sync-settings.json')
}

function appProfileFilePath(): string {
  return join(app.getPath('userData'), 'app-profile.json')
}

async function readAppProfile(): Promise<AppProfile> {
  const filePath = appProfileFilePath()
  await mkdir(dirname(filePath), { recursive: true })

  const defaults: AppProfile = {
    appName: 'Kasir Multi-Toko'
  }

  try {
    const raw = await readFile(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<AppProfile>
    return {
      appName: (parsed.appName || defaults.appName).trim() || defaults.appName
    }
  } catch {
    return defaults
  }
}

async function writeAppProfile(profile: AppProfile): Promise<void> {
  const filePath = appProfileFilePath()
  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, JSON.stringify(profile, null, 2), 'utf-8')
}

async function readSettings(): Promise<SyncSettings> {
  const filePath = settingsFilePath()
  await mkdir(dirname(filePath), { recursive: true })

  const defaults: SyncSettings = {
    tenantId: 'tenant-demo',
    storeId: 'store-demo',
    syncUrl: DEFAULT_SYNC_URL,
    autoSyncIntervalMs: DEFAULT_AUTO_SYNC_INTERVAL_MS
  }

  try {
    const raw = await readFile(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<SyncSettings>

    return {
      tenantId: parsed.tenantId || defaults.tenantId,
      storeId: parsed.storeId || defaults.storeId,
      syncUrl: parsed.syncUrl || defaults.syncUrl,
      autoSyncIntervalMs:
        typeof parsed.autoSyncIntervalMs === 'number' && parsed.autoSyncIntervalMs >= 10000
          ? parsed.autoSyncIntervalMs
          : defaults.autoSyncIntervalMs
    }
  } catch {
    return defaults
  }
}

async function writeSettings(settings: SyncSettings): Promise<void> {
  const filePath = settingsFilePath()
  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, JSON.stringify(settings, null, 2), 'utf-8')
}

async function readUsers(): Promise<AuthUser[]> {
  const filePath = usersFilePath()
  await mkdir(dirname(filePath), { recursive: true })

  try {
    const raw = await readFile(filePath, 'utf-8')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as AuthUser[]
    }
  } catch {
    // ignore and use seed user
  }

  const seeded: AuthUser[] = [
    {
      username: 'owner',
      passwordHash: hashPassword('owner123'),
      role: 'owner',
      createdAt: new Date().toISOString()
    }
  ]

  await writeFile(filePath, JSON.stringify(seeded, null, 2), 'utf-8')
  return seeded
}

async function writeUsers(users: AuthUser[]): Promise<void> {
  const filePath = usersFilePath()
  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, JSON.stringify(users, null, 2), 'utf-8')
}

function buildTransactionEvent(input: TransactionInput): SyncEvent {
  const now = new Date()
  const stamp = now
    .toISOString()
    .replace(/[-:.TZ]/g, '')
    .slice(0, 14)

  return {
    event_id: `evt-${stamp}-${Math.random().toString(36).slice(2, 7)}`,
    aggregate_type: 'transaction',
    aggregate_id: `trx-${stamp}`,
    event_type: 'transaction.created',
    event_time: now.toISOString().slice(0, 19).replace('T', ' '),
    payload: {
      invoice_no: input.invoiceNo,
      subtotal: input.subtotal,
      item_discount_total: input.itemDiscountTotal,
      checkout_discount_type: input.checkoutDiscountType,
      checkout_discount_value: input.checkoutDiscountValue,
      checkout_discount_amount: input.checkoutDiscountAmount,
      tax_percent: input.taxPercent,
      tax_amount: input.taxAmount,
      grand_total: input.grandTotal,
      payment_method: input.paymentMethod,
      items: input.items
    }
  }
}

async function submitTransactionOnline(input: TransactionInput): Promise<SyncResult> {
  if (!input.invoiceNo || input.subtotal <= 0 || input.grandTotal <= 0) {
    return {
      ok: false,
      message: 'Invoice, subtotal, dan grand total harus valid.',
      pending: 0
    }
  }

  const settings = await readSettings()
  const syncUrl = process.env['SYNC_API_URL'] || settings.syncUrl || DEFAULT_SYNC_URL
  const payload = {
    tenant_id: settings.tenantId,
    store_id: settings.storeId,
    events: [buildTransactionEvent(input)]
  }

  try {
    const response = await fetch(syncUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

    if (!response.ok) {
      return {
        ok: false,
        message: `Transaksi gagal dikirim (HTTP ${response.status}).`,
        pending: 0
      }
    }

    const data = (await response.json()) as { ok?: boolean; processed?: number; message?: string }
    if (!data.ok) {
      return {
        ok: false,
        message: data.message || 'Backend menolak transaksi.',
        pending: 0
      }
    }

    return {
      ok: true,
      message: 'Transaksi berhasil terkirim ke backend (mode online).',
      processed: data.processed ?? 1,
      pending: 0
    }
  } catch {
    return {
      ok: false,
      message: 'Backend tidak terjangkau. Mode full online membutuhkan koneksi aktif.',
      pending: 0
    }
  }
}

function buildReportExportUrl(payload: ReportExportPayload): string {
  const baseUrl = DEFAULT_REPORT_URL
  const query = new URLSearchParams({
    tenant_id: payload.tenantId,
    start_date: payload.startDate,
    end_date: payload.endDate
  })

  if (payload.storeId) {
    query.set('store_id', payload.storeId)
  }

  return `${baseUrl}?${query.toString()}`
}

function resolveApiBaseUrl(syncUrl: string): string {
  try {
    const parsed = new URL(syncUrl)
    return `${parsed.protocol}//${parsed.host}`
  } catch {
    return 'http://127.0.0.1:8080'
  }
}

async function fetchTransactions(payload: MonitoringListPayload): Promise<{
  ok: boolean
  message?: string
  pagination?: { page: number; limit: number; total: number }
  data?: unknown[]
}> {
  if (!payload.tenantId) {
    return { ok: false, message: 'tenant_id wajib diisi' }
  }

  const settings = await readSettings()
  const baseUrl = resolveApiBaseUrl(settings.syncUrl)
  const query = new URLSearchParams({
    tenant_id: payload.tenantId,
    page: `${payload.page && payload.page > 0 ? payload.page : 1}`,
    limit: `${payload.limit && payload.limit > 0 ? payload.limit : 20}`
  })

  if (payload.storeId) query.set('store_id', payload.storeId)
  if (payload.startDate) query.set('start_date', payload.startDate)
  if (payload.endDate) query.set('end_date', payload.endDate)

  const response = await fetch(`${baseUrl}/api/transactions?${query.toString()}`)
  if (!response.ok) {
    return { ok: false, message: `HTTP ${response.status}` }
  }

  return (await response.json()) as {
    ok: boolean
    message?: string
    pagination?: { page: number; limit: number; total: number }
    data?: unknown[]
  }
}

async function fetchTransactionDetail(payload: MonitoringDetailPayload): Promise<{
  ok: boolean
  message?: string
  data?: unknown
}> {
  if (!payload.transactionId) {
    return { ok: false, message: 'transactionId wajib diisi' }
  }

  const settings = await readSettings()
  const baseUrl = resolveApiBaseUrl(settings.syncUrl)
  const response = await fetch(
    `${baseUrl}/api/transactions/${encodeURIComponent(payload.transactionId)}`
  )

  if (!response.ok) {
    return { ok: false, message: `HTTP ${response.status}` }
  }

  return (await response.json()) as {
    ok: boolean
    message?: string
    data?: unknown
  }
}

async function pingBackend(): Promise<{ ok: boolean; message: string }> {
  const settings = await readSettings()
  const baseUrl = resolveApiBaseUrl(settings.syncUrl)

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    const response = await fetch(`${baseUrl}/health`, {
      signal: controller.signal
    })
    clearTimeout(timer)

    if (!response.ok) {
      return { ok: false, message: `HTTP ${response.status}` }
    }

    return { ok: true, message: 'Backend online' }
  } catch {
    return { ok: false, message: 'Backend offline' }
  }
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    fullscreen: true,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))
  ipcMain.handle('transaction:submit-online', async (_, payload: TransactionInput) => {
    return await submitTransactionOnline(payload)
  })
  ipcMain.handle('backend:ping', async () => {
    return await pingBackend()
  })
  ipcMain.handle('sync:get-settings', async () => {
    return await readSettings()
  })
  ipcMain.handle('sync:save-settings', async (_, payload: Partial<SyncSettings>) => {
    const current = await readSettings()
    const next: SyncSettings = {
      tenantId: payload.tenantId || current.tenantId,
      storeId: payload.storeId || current.storeId,
      syncUrl: payload.syncUrl || current.syncUrl,
      autoSyncIntervalMs:
        typeof payload.autoSyncIntervalMs === 'number' && payload.autoSyncIntervalMs >= 10000
          ? payload.autoSyncIntervalMs
          : current.autoSyncIntervalMs
    }

    await writeSettings(next)
    return { ok: true, message: 'Pengaturan koneksi online berhasil disimpan.' }
  })
  ipcMain.handle('app:get-profile', async () => {
    return await readAppProfile()
  })
  ipcMain.handle(
    'app:update-profile',
    async (_, payload: { actorUsername: string; appName: string }) => {
      const actorUsername = (payload.actorUsername || '').trim().toLowerCase()
      const appName = (payload.appName || '').trim()

      if (!actorUsername) {
        return { ok: false, message: 'User owner wajib diisi.' }
      }

      if (!appName || appName.length < 3) {
        return { ok: false, message: 'Nama kasir minimal 3 karakter.' }
      }

      const users = await readUsers()
      const actor = users.find((item) => item.username.toLowerCase() === actorUsername)
      if (!actor || actor.role !== 'owner') {
        return { ok: false, message: 'Hanya owner yang boleh mengubah nama kasir.' }
      }

      await writeAppProfile({ appName: appName.slice(0, 60) })
      return { ok: true, message: 'Nama kasir berhasil diperbarui.' }
    }
  )
  ipcMain.handle('report:open-excel-export', async (_, payload: ReportExportPayload) => {
    if (!payload.tenantId || !payload.startDate || !payload.endDate) {
      return { ok: false, message: 'tenant, tanggal mulai, dan tanggal akhir wajib diisi.' }
    }

    const url = buildReportExportUrl(payload)
    await shell.openExternal(url)
    return { ok: true, message: 'Membuka URL export laporan Excel di browser.' }
  })
  ipcMain.handle('monitoring:list-transactions', async (_, payload: MonitoringListPayload) => {
    return await fetchTransactions(payload)
  })
  ipcMain.handle(
    'monitoring:get-transaction-detail',
    async (_, payload: MonitoringDetailPayload) => {
      return await fetchTransactionDetail(payload)
    }
  )
  ipcMain.handle('auth:login', async (_, payload: { username: string; password: string }) => {
    const username = (payload.username || '').trim().toLowerCase()
    const password = payload.password || ''

    if (!username || !password) {
      return { ok: false, message: 'Username dan password wajib diisi.' }
    }

    const users = await readUsers()
    const user = users.find((item) => item.username.toLowerCase() === username)
    if (!user || user.passwordHash !== hashPassword(password)) {
      return { ok: false, message: 'Username atau password salah.' }
    }

    return {
      ok: true,
      message: 'Login berhasil.',
      user: {
        username: user.username,
        role: user.role
      }
    }
  })
  ipcMain.handle(
    'auth:change-password',
    async (_, payload: { username: string; currentPassword: string; newPassword: string }) => {
      const username = (payload.username || '').trim().toLowerCase()
      const currentPassword = payload.currentPassword || ''
      const newPassword = payload.newPassword || ''

      if (!username || !currentPassword || !newPassword) {
        return { ok: false, message: 'Field ganti password harus lengkap.' }
      }

      if (newPassword.length < 6) {
        return { ok: false, message: 'Password baru minimal 6 karakter.' }
      }

      const users = await readUsers()
      const idx = users.findIndex((item) => item.username.toLowerCase() === username)
      if (idx < 0) {
        return { ok: false, message: 'User tidak ditemukan.' }
      }

      if (users[idx].passwordHash !== hashPassword(currentPassword)) {
        return { ok: false, message: 'Password lama salah.' }
      }

      users[idx].passwordHash = hashPassword(newPassword)
      await writeUsers(users)
      return { ok: true, message: 'Password berhasil diperbarui.' }
    }
  )
  ipcMain.handle(
    'auth:create-user',
    async (
      _,
      payload: { actorUsername: string; username: string; password: string; role: UserRole }
    ) => {
      const actorUsername = (payload.actorUsername || '').trim().toLowerCase()
      const username = (payload.username || '').trim().toLowerCase()
      const password = payload.password || ''
      const role = payload.role

      if (!actorUsername || !username || !password || !role) {
        return { ok: false, message: 'Data user belum lengkap.' }
      }

      if (!['owner', 'admin', 'cashier'].includes(role)) {
        return { ok: false, message: 'Role tidak valid.' }
      }

      if (password.length < 6) {
        return { ok: false, message: 'Password user minimal 6 karakter.' }
      }

      const users = await readUsers()
      const actor = users.find((item) => item.username.toLowerCase() === actorUsername)
      if (!actor || actor.role !== 'owner') {
        return { ok: false, message: 'Hanya owner yang boleh menambah user.' }
      }

      const exists = users.some((item) => item.username.toLowerCase() === username)
      if (exists) {
        return { ok: false, message: 'Username sudah dipakai.' }
      }

      users.push({
        username,
        passwordHash: hashPassword(password),
        role,
        createdAt: new Date().toISOString()
      })

      await writeUsers(users)
      return { ok: true, message: 'User karyawan berhasil ditambahkan.' }
    }
  )
  ipcMain.handle('auth:list-users', async (_, payload: { actorUsername: string }) => {
    const actorUsername = (payload.actorUsername || '').trim().toLowerCase()
    const users = await readUsers()
    const actor = users.find((item) => item.username.toLowerCase() === actorUsername)

    if (!actor || actor.role !== 'owner') {
      return { ok: false, message: 'Akses ditolak.' }
    }

    return {
      ok: true,
      data: users.map((item) => ({
        username: item.username,
        role: item.role,
        createdAt: item.createdAt
      }))
    }
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
