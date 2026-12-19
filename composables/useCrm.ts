import type { CustomerDetail, CustomerOrderPage, CustomerPage, CustomerQuery, CustomerSummary, MarkPaidResult, PaymentCheck, PaymentStory, TransactionPage, TransactionQuery, WalletPage, WalletQuery } from '@/types/crm'

/**
 * The calls of the CRM screens. They only read, but for asking FPX about a payment, which is kept, and marking a payment
 * paid. Errors are thrown: the screen shows them with a "Try again".
 */
export const useCrm = () => {
  const baseURL = useRuntimeConfig().public.apiUrl
  const { token } = useAuth()

  const get = <T>(path: string, query?: Record<string, number>) =>
    $fetch<T>(path, { baseURL, query, headers: { Authorization: `${token.value}` } })
  const post = <T>(path: string, body: object) =>
    $fetch<T>(path, { baseURL, method: 'POST', body, headers: { Authorization: `${token.value}` } })

  const listCustomers = (query: CustomerQuery) => post<CustomerPage>('/api/admin/crm/customers/list', query)
  const getCustomerSummary = () => get<CustomerSummary>('/api/admin/crm/customers/summary')
  const getCustomer = (id: string) => get<CustomerDetail>(`/api/admin/crm/customer/${encodeURIComponent(id)}`)
  const listCustomerOrders = (id: string, page: number, pageSize: number) =>
    get<CustomerOrderPage>(`/api/admin/crm/customer/${encodeURIComponent(id)}/orders`, { page, page_size: pageSize })
  const listWallet = (query: WalletQuery) => post<WalletPage>('/api/admin/crm/vouchers/list', query)
  const listTransactions = (query: TransactionQuery) => post<TransactionPage>('/api/admin/crm/transactions/list', query)
  const order = (id: string) => `/api/admin/payments/orders/${encodeURIComponent(id)}`
  const getPayment = (id: string) => get<PaymentStory>(order(id))
  const checkPayment = (id: string) => post<PaymentCheck>(`${order(id)}/check`, {})
  const markPaid = (id: string) => post<MarkPaidResult>(`${order(id)}/mark-paid`, {})

  return { listCustomers, getCustomerSummary, getCustomer, listCustomerOrders, listWallet, listTransactions, getPayment, checkPayment, markPaid }
}
