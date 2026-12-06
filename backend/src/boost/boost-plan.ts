/** Plans that can be bought; the MVP has only one. */
export const BOOST_PLANS = { week: { days: 7 } } as const;
export type BoostPlan = keyof typeof BOOST_PLANS;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * New end of the Boost after buying a plan: an active Boost is extended from its current end,
 * an expired or missing one starts from now.
 */
export function extendUntil(currentUntil: Date | null, plan: BoostPlan, now = new Date()): Date {
  const from = currentUntil && currentUntil > now ? currentUntil : now;
  return new Date(from.getTime() + BOOST_PLANS[plan].days * DAY_MS);
}

/** `BOOST_PRICE_UAH` from the config: a positive whole number of hryvnias, otherwise not set yet (null). */
export function parsePrice(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const price = Number(raw.trim());
  return price > 0 ? price : null;
}
