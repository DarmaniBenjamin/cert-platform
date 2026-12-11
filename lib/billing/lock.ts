import { formatMoney } from "@/lib/billing/money";

/** Why something is locked, as plain data a page can hand to the browser. */
export type LockState = {
  reason: "guest" | "start" | "trial" | "lapsed";
  trialDays: number;
  price: string;
  /** A free course: a guest only needs an account, no plan. */
  freeCourse?: boolean;
  /** Where a guest returns after creating an account or logging in (a path on this site). */
  next?: string;
};

/** /register or /login, bringing the visitor back to `next` afterwards. */
const authHref = (page: "/register" | "/login", next?: string) => (next ? `${page}?next=${encodeURIComponent(next)}` : page);

export function lockText({ reason, trialDays, price, freeCourse, next }: LockState) {
  const trial = trialDays > 0 ? `${trialDays}-day free trial` : "";
  if (reason === "guest" && freeCourse) {
    return {
      title: "Create a free account to start",
      text: "This course is completely free. Create an account and every lesson, lab and quiz opens. No card needed.",
      href: authHref("/register", next),
      cta: "Create free account",
      second: { href: authHref("/login", next), label: "I have an account" },
    };
  }
  switch (reason) {
    case "guest":
      return {
        title: "Create an account to start learning",
        text: trial ? `Sign up and start your ${trial}. After that it's ${price} a month, cancel any time.` : `Sign up and subscribe for ${price} a month, cancel any time.`,
        href: authHref("/register", next),
        cta: "Create account",
        second: { href: authHref("/login", next), label: "I have an account" },
      };
    case "start":
      return {
        title: trial ? "Start your free trial" : "Subscribe to open this",
        text: trial
          ? `Your ${trial} opens the free modules and labs. After the trial it's ${price} a month for everything. Cancel any time before then and you pay nothing.`
          : `${price} a month for every course, lab and exam. Cancel any time.`,
        href: "/dashboard/billing",
        cta: trial ? "Start free trial" : "Subscribe",
        second: null,
      };
    case "trial":
      return {
        title: "Part of the full course",
        text: `Your free trial includes the free modules and labs. Full access starts automatically when the trial ends, or you can start it now for ${price} a month.`,
        href: "/dashboard/billing",
        cta: "Get full access now",
        second: null,
      };
    default:
      return {
        title: "Your plan isn't active",
        text: `Restart your plan (${price} a month) to open every course, lab and exam again.`,
        href: "/dashboard/billing",
        cta: "Open billing",
        second: null,
      };
  }
}

export function lockStateFor(level: "full" | "trial" | "none", signedIn: boolean, hasSubscription: boolean, trialDays: number, priceCents: number): LockState {
  const price = formatMoney(priceCents);
  const reason = !signedIn ? "guest" : level === "trial" ? "trial" : hasSubscription ? "lapsed" : "start";
  // Anyone who already had a plan doesn't get a second trial.
  return { reason, trialDays: hasSubscription ? 0 : trialDays, price };
}
