import type { CommandCenter, CommandCenterQuery, MenuIntelligence, MenuQuery, ProductSales, ProductSalesQuery } from '@/types/insights'

/** The insights pages' calls. They only read. Errors are thrown: the page shows them with a "Try again". */
export const useInsights = () => {
  const baseURL = useRuntimeConfig().public.apiUrl
  const { token } = useAuth()

  const getCommandCenter = (query: CommandCenterQuery) =>
    $fetch<CommandCenter>('/api/admin/insights/command-center', {
      baseURL,
      method: 'POST',
      body: query,
      headers: { Authorization: `${token.value}` },
    })

  const getMenuIntelligence = (query: MenuQuery) =>
    $fetch<MenuIntelligence>('/api/admin/insights/menu', {
      baseURL,
      method: 'POST',
      body: query,
      headers: { Authorization: `${token.value}` },
    })

  const getProductSales = (query: ProductSalesQuery) =>
    $fetch<ProductSales>('/api/admin/insights/product-sales', {
      baseURL,
      method: 'POST',
      body: query,
      headers: { Authorization: `${token.value}` },
    })

  return { getCommandCenter, getMenuIntelligence, getProductSales }
}
