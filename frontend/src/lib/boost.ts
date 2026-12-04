// «Буст» (KAN-46): how its end date is shown.

/**
 * When the Boost ends, in Ukrainian:
 * - "long": «11 грудня о 18:00» — on the Boost page;
 * - "short": «11.12» — in the profile menu badge.
 */
export function formatBoostUntil(iso: string, style: "long" | "short" = "long") {
  const date = new Date(iso);
  if (style === "short") return date.toLocaleDateString("uk-UA", { day: "2-digit", month: "2-digit" });
  const day = date.toLocaleDateString("uk-UA", { day: "numeric", month: "long" });
  const time = date.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
  return `${day} о ${time}`;
}
