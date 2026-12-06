/** Shared by server and browser code. */

export function formatMoney(cents: number, currency = "USD") {
  const amount = (cents / 100).toFixed(2);
  return currency === "USD" ? `US$${amount}` : `${currency} ${amount}`;
}

export function formatDate(value: string | number | Date) {
  return new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

/** Test-mode cards (the same numbers Stripe uses for testing). */
export const TEST_CARDS = {
  works: "4242 4242 4242 4242",
  declined: "4000 0000 0000 0002",
  failsLater: "4000 0000 0000 0341",
} as const;
