import { ElectronAPI } from '@electron-toolkit/preload'

type SyncResponse = {
  ok: boolean
  message: string
  pending: number
  processed?: number
}

type SyncSettings = {
  tenantId: string
  storeId: string
  syncUrl: string
  autoSyncIntervalMs: number
}

type BasicActionResponse = {
  ok: boolean
  message: string
}

type AppProfile = {
  appName: string
}

type AuthLoginResponse = {
  ok: boolean
  message: string
  user?: {
    username: string
    role: 'owner' | 'admin' | 'cashier'
  }
}

type AuthListUsersResponse = {
  ok: boolean
  message?: string
  data?: Array<{
    username: string
    role: 'owner' | 'admin' | 'cashier'
    createdAt: string
  }>
}

type MonitoringListResponse = {
  ok: boolean
  message?: string
  pagination?: {
    page: number
    limit: number
    total: number
  }
  data?: Array<{
    id: string
    invoice_no: string
    tx_time: string
    grand_total: string
    payment_method: string
    store_id: string
  }>
}

type MonitoringDetailResponse = {
  ok: boolean
  message?: string
  data?: {
    transaction: {
      id: string
      invoice_no: string
      tx_time: string
      grand_total: string
      payment_method: string
    }
    items: Array<Record<string, unknown>>
    discount_audits: Array<Record<string, unknown>>
  }
}

type TransactionPayload = {
  invoiceNo: string
  subtotal: number
  itemDiscountTotal: number
  checkoutDiscountType: 'none' | 'percent' | 'amount'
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
    itemDiscountType: 'none' | 'percent' | 'amount'
    itemDiscountValue: number
    itemDiscountAmount: number
    lineTotal: number
  }>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      submitTransactionOnline: (payload: TransactionPayload) => Promise<SyncResponse>
      pingBackend: () => Promise<{ ok: boolean; message: string }>
      getSyncSettings: () => Promise<SyncSettings>
      saveSyncSettings: (payload: Partial<SyncSettings>) => Promise<BasicActionResponse>
      getAppProfile: () => Promise<AppProfile>
      updateAppProfile: (payload: {
        actorUsername: string
        appName: string
      }) => Promise<BasicActionResponse>
      openReportExcelExport: (payload: {
        tenantId: string
        storeId?: string
        startDate: string
        endDate: string
      }) => Promise<BasicActionResponse>
      listTransactions: (payload: {
        tenantId: string
        storeId?: string
        startDate?: string
        endDate?: string
        page?: number
        limit?: number
      }) => Promise<MonitoringListResponse>
      getTransactionDetail: (payload: {
        transactionId: string
      }) => Promise<MonitoringDetailResponse>
      login: (payload: { username: string; password: string }) => Promise<AuthLoginResponse>
      changePassword: (payload: {
        username: string
        currentPassword: string
        newPassword: string
      }) => Promise<BasicActionResponse>
      createUser: (payload: {
        actorUsername: string
        username: string
        password: string
        role: 'owner' | 'admin' | 'cashier'
      }) => Promise<BasicActionResponse>
      listUsers: (payload: { actorUsername: string }) => Promise<AuthListUsersResponse>
    }
  }
}
