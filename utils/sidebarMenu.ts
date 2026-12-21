// The left menu, as data: which pages exist, how they are grouped and who may open them. The sidebar draws it and the
// page header reads its breadcrumb from it, so the two cannot drift apart.

export interface SidebarSubItem {
  title: string
  path: string
  icon: string
  /** What the page is for, in a few plain words. Shown on the Home screen under the page's name. */
  hint?: string
  /** Other addresses that belong to this item, e.g. the edit page of a list. */
  match?: string[]
  enabled?: boolean
}

export interface SidebarItem {
  title: string
  path: string
  icon: string
  hint?: string
  enabled?: boolean
  submenu?: SidebarSubItem[]
  match?: string[]
}

export interface SidebarSection {
  title: string | null
  items: SidebarItem[]
}

/**
 * `can` answers whether the person signed in holds a permission. With `everything` nothing is left out: that is for
 * naming a page whoever is looking at it, where what a person may open plays no part.
 */
export function buildSidebarSections(can: (permission: string) => boolean, everything = false): SidebarSection[] {
  const sees = (...permissions: string[]) => permissions.some(can)
  const sections: SidebarSection[] = [
    {
      title: null,
      items: [
        { title: 'Home', path: '/dashboard', icon: 'dashboard' },
        { title: 'Guide', path: '/guide', icon: 'guide', hint: 'The everyday jobs in this admin, step by step.' },
      ],
    },
    {
      title: 'Insights',
      items: [
        {
          title: 'Menu Intelligence',
          path: '/insights/menu',
          icon: 'menuIntelligence',
          hint: 'Which dishes sell, which earn, and what to do about the rest.',
          enabled: can('read_finance_overview'),
        },
      ],
    },
    {
      title: 'Store',
      items: [
        {
          title: 'Menu & Products',
          path: '/product',
          icon: 'menu',
          enabled: sees('create_product', 'read_product', 'read_stock'),
          submenu: [
            {
              title: 'Products',
              path: '/product/products',
              icon: 'products',
              // The modifier pages live under /product/products too; they belong to Modifiers below.
              match: ['/product/products/product-edit'],
              hint: 'Hide, show or change what customers can order.',
              enabled: can('read_product'),
            },
            {
              title: 'Choices & Add-ons',
              path: '/product/modifiers',
              icon: 'modifiers',
              hint: 'Sizes, sides and extras a customer picks with an item.',
              match: ['/product/products/modifier-creation', '/product/products/modifier-details', '/product/products/modifier-edit'],
              enabled: can('read_product'),
            },
            { title: 'Categories', path: '/product/categories', icon: 'categories', hint: 'The groups on the menu, like Burgers or Coffee, and their order.', enabled: can('read_product') },
            { title: 'Sub-categories', path: '/product/sub-categories', icon: 'subCategories', hint: 'Smaller groups inside a category.', enabled: can('read_product') },
            { title: 'Stock', path: '/product/stock', icon: 'stock', hint: 'Count ingredients and what was thrown away.', enabled: can('read_stock') },
          ],
        },
        {
          title: 'Operations',
          path: '/operation',
          icon: 'operations',
          enabled: can('create_outlet'),
          submenu: [
            { title: 'Opening Hours', path: '/operation/schedule', icon: 'schedule', hint: 'When each outlet is open, day by day.', enabled: can('create_product') },
            { title: 'Delivery Slots', path: '/operation/slot', icon: 'slots', hint: 'The times customers can choose for an order.', enabled: can('create_product') },
            { title: 'Parties & Events', path: '/operation/events', icon: 'events', hint: 'Private events and party bookings.' },
          ],
        },
        { title: 'School Outlets', path: '/school-canteen', icon: 'school', hint: 'School canteens and their orders.' },
      ],
    },
    {
      title: 'Sales & Promotions',
      items: [
        {
          title: 'Sales',
          path: '/finance',
          icon: 'sales',
          enabled: sees('read_finance_overview', 'read_finance_full_report', 'read_finance_payout_report', 'read_finance_transaction'),
          submenu: [
            { title: 'Overview', path: '/finance/overview', icon: 'overview', hint: 'How much was sold, at a glance.', enabled: can('read_finance_overview') },
            { title: 'Full Report', path: '/finance/full-report', icon: 'fullReport', hint: 'Sales in detail, for any dates.', enabled: can('read_finance_full_report') },
            { title: 'Product Sales', path: '/finance/product-sales', icon: 'productSales', hint: 'What each product sold, and what promotions took off it.', enabled: can('read_finance_overview') },
            { title: 'Payout Report', path: '/finance/payout-report', icon: 'payoutReport', hint: 'Money paid out to the bank.', enabled: can('read_finance_payout_report') },
            { title: 'Transactions', path: '/finance/transaction', icon: 'transactions', hint: 'Every payment, one by one.', enabled: can('read_finance_transaction') },
          ],
        },
        {
          title: 'Promotions',
          path: '/promotions',
          icon: 'promotions',
          enabled: can('read_product'),
          submenu: [
            { title: 'Free Item Promo', path: '/product/free-item', icon: 'freeItem', hint: 'A free item customers can claim in the app.' },
            { title: 'Vouchers & Rewards', path: '/product/vouchers', icon: 'vouchers', hint: 'Discount vouchers and loyalty rewards.' },
          ],
        },
      ],
    },
    {
      title: 'Mobile App',
      items: [
        { title: 'Welcome Screens', path: '/communication/onboarding', icon: 'onboarding', hint: 'The first screens a new customer sees in the app.', enabled: can('manage_onboarding') },
        { title: 'Announcements', path: '/communication/announcement', icon: 'announcement', hint: 'News and banners shown in the app.', enabled: can('manage_announcement') },
        { title: 'Push Notifications', path: '/communication/push', icon: 'push', hint: 'Messages that pop up on customers\' phones and stay in their app inbox.', enabled: can('manage_announcement') },
        { title: 'Order Methods', path: '/communication/order-method', icon: 'orderMethod', hint: 'Dine-in, takeaway, drive-thru and delivery in the app, set for each outlet.', enabled: can('manage_order_method') },
        { title: 'Feedback', path: '/communication/feedback', icon: 'feedback', hint: 'What customers said about their orders.', enabled: can('manage_feedback') },
        {
          title: 'App Update',
          path: '/communication/app-update',
          icon: 'appUpdate',
          hint: 'Make customers update the app from the store, or let them carry on.',
          enabled: can('read_app_version'),
        },
      ],
    },
    {
      title: 'People',
      items: [
        {
          title: 'CRM',
          path: '/crm',
          icon: 'crm',
          enabled: can('read_customer'),
          submenu: [
            { title: 'Customers', path: '/crm/customers', icon: 'customers', hint: 'Everyone who signed up in the app, and whether their email is verified.' },
            { title: 'Customer Vouchers', path: '/crm/vouchers', icon: 'customerVouchers', hint: 'Every voucher a customer holds: unused, used or expired.' },
            { title: 'Customer Transactions', path: '/crm/transactions', icon: 'customerTransactions', hint: 'Every order the app\'s customers placed, paid or not, and who placed it.' },
          ],
        },
        {
          title: 'Staff',
          path: '/user',
          icon: 'staff',
          submenu: [
            { title: 'Users', path: '/user/user-administration', icon: 'users', hint: 'Who can sign in to this admin.', enabled: can('read_user') },
            { title: 'Roles & Access', path: '/user/access-control', icon: 'roles', hint: 'What each kind of staff may do.', enabled: can('create_role') },
          ],
        },
      ],
    },
    {
      title: 'Settings',
      items: [
        // Whoever may create a business gets the list of them; the others open their own.
        { title: 'Businesses', path: '/business', icon: 'business', hint: 'Every business and its outlets.', enabled: can('create_business') },
        {
          title: 'Business',
          path: '/business/business-details',
          icon: 'business',
          hint: 'Company name, address and outlets.',
          enabled: can('read_business') && !can('create_business'),
        },
        {
          title: 'Outlet',
          path: '/business/business-details/outlet-details',
          icon: 'outlet',
          hint: 'The details of your outlet.',
          enabled: can('read_outlet') && !can('create_outlet'),
        },
        {
          title: 'Logs',
          path: '/logs',
          icon: 'logs',
          enabled: can('activity_log'),
          submenu: [
            { title: 'POS Log', path: '/logs/pos', icon: 'pos', hint: 'Messages between Santé and the POS.' },
            { title: 'Payment Log', path: '/logs/payments', icon: 'payments', hint: 'Messages from the payment gateway.' },
            { title: 'App Log', path: '/logs/app', icon: 'app', hint: 'Problems reported by the mobile app.' },
            { title: 'Admin Activity', path: '/activity-logging', icon: 'activity', hint: 'Who changed what in this admin.' },
          ],
        },
      ],
    },
  ]

  if (everything) return sections

  // Only what this person may open, and no heading over an empty group.
  return sections
    .map((section) => ({
      ...section,
      items: section.items
        .filter((item) => item.enabled !== false)
        .map((item) => (item.submenu ? { ...item, submenu: item.submenu.filter((sub) => sub.enabled !== false) } : item))
        .filter((item) => !item.submenu || item.submenu.length > 0),
    }))
    .filter((section) => section.items.length > 0)
}

/** Addresses are compared whatever their capitals: /Product/products is /product/products. */
export const normalisePath = (path: string) => path.toLowerCase().replace(/\/+$/, '') || '/'

/** How much of an entry's own addresses a path matches: 0 when it is not one of its pages. */
function reach(entry: { path: string; match?: string[] }, path: string): number {
  let longest = 0
  for (const candidate of [entry.path, ...(entry.match ?? [])]) {
    if ((path === candidate || path.startsWith(candidate + '/')) && candidate.length > longest) longest = candidate.length
  }
  return longest
}

/**
 * The menu entry a page belongs to: the item, and its sub-item when it has one. Where two entries fit, the one that
 * matches more of the address wins, so /product/products/modifier-edit is Modifiers and not Products.
 */
export function sidebarEntryFor(rawPath: string, sections: SidebarSection[]): { item: SidebarItem; sub?: SidebarSubItem } | null {
  const path = normalisePath(rawPath)
  let best: { item: SidebarItem; sub?: SidebarSubItem } | null = null
  let bestReach = 0
  for (const section of sections) {
    for (const item of section.items) {
      if (item.submenu) {
        for (const sub of item.submenu) {
          const r = reach(sub, path)
          if (r > bestReach) [best, bestReach] = [{ item, sub }, r]
        }
      } else {
        const r = reach(item, path)
        if (r > bestReach) [best, bestReach] = [{ item }, r]
      }
    }
  }
  return best
}

/** The breadcrumb of a page, read from the menu: ["Menu & Products", "Products"]. */
export function sidebarTrail(path: string, sections: SidebarSection[]): string[] {
  const entry = sidebarEntryFor(path, sections)
  if (!entry) return []
  return entry.sub ? [entry.item.title, entry.sub.title] : [entry.item.title]
}
