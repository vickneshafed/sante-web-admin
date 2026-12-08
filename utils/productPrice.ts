type PricedGroup = { modifier_options?: { price_adjustment?: number; is_active?: boolean }[] }

// The app leaves out an item that has no price of its own and no choice that carries one: a set, such as gelato, whose
// choices the POS has not sent yet. Nothing shows or sells at RM 0.00. The admin says so where it would say "Shown".
export const hasNoPrice = (price: unknown, groups: PricedGroup[] = []) =>
  !(Number(price) > 0) &&
  !groups.some((group) => (group.modifier_options ?? []).some((option) => option.is_active !== false && Number(option.price_adjustment) > 0))
