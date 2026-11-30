/** Formats an amount in minor units (cents) as currency, e.g. 349 → "$3.49". */
export function formatMoney(cents: number | null | undefined, currency = "USD"): string {
  if (cents == null) return "—";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

export function toCents(amount: number | null | undefined): number | null {
  return amount == null || Number.isNaN(amount) ? null : Math.round(amount * 100);
}

/** "3.49" / "3,49" / "" → 349 / 349 / null, for form inputs. */
export function parseMoneyInput(value: string): number | null {
  const cleaned = value.replace(/[^\d.,-]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** Purchase dates are calendar days, stored at noon UTC so they never shift a day in any time zone. */
export function dayToDate(day: string): Date {
  return new Date(`${day}T12:00:00.000Z`);
}

export function dateToDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatDay(date: Date, style: "short" | "long" = "short"): string {
  return date.toLocaleDateString(undefined, {
    timeZone: "UTC",
    year: "numeric",
    month: style === "short" ? "short" : "long",
    day: "numeric",
  });
}
