import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  submitTransactionOnline: (payload: {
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
  }) => electronAPI.ipcRenderer.invoke('transaction:submit-online', payload),
  pingBackend: () => electronAPI.ipcRenderer.invoke('backend:ping'),
  getSyncSettings: () => electronAPI.ipcRenderer.invoke('sync:get-settings'),
  saveSyncSettings: (payload: {
    tenantId?: string
    storeId?: string
    syncUrl?: string
    autoSyncIntervalMs?: number
  }) => electronAPI.ipcRenderer.invoke('sync:save-settings', payload),
  getAppProfile: () => electronAPI.ipcRenderer.invoke('app:get-profile'),
  updateAppProfile: (payload: { actorUsername: string; appName: string }) =>
    electronAPI.ipcRenderer.invoke('app:update-profile', payload),
  openReportExcelExport: (payload: {
    tenantId: string
    storeId?: string
    startDate: string
    endDate: string
  }) => electronAPI.ipcRenderer.invoke('report:open-excel-export', payload),
  listTransactions: (payload: {
    tenantId: string
    storeId?: string
    startDate?: string
    endDate?: string
    page?: number
    limit?: number
  }) => electronAPI.ipcRenderer.invoke('monitoring:list-transactions', payload),
  getTransactionDetail: (payload: { transactionId: string }) =>
    electronAPI.ipcRenderer.invoke('monitoring:get-transaction-detail', payload),
  login: (payload: { username: string; password: string }) =>
    electronAPI.ipcRenderer.invoke('auth:login', payload),
  changePassword: (payload: { username: string; currentPassword: string; newPassword: string }) =>
    electronAPI.ipcRenderer.invoke('auth:change-password', payload),
  createUser: (payload: {
    actorUsername: string
    username: string
    password: string
    role: 'owner' | 'admin' | 'cashier'
  }) => electronAPI.ipcRenderer.invoke('auth:create-user', payload),
  listUsers: (payload: { actorUsername: string }) =>
    electronAPI.ipcRenderer.invoke('auth:list-users', payload)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
