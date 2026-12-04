import type Stripe from "stripe";
import { findPack } from "./packs";

export const isTestSessionId = (id: unknown): id is string =>
  typeof id === "string" && /^cs_test_[A-Za-z0-9]{1,200}$/.test(id);

type SessionFields = Pick<
  Stripe.Checkout.Session,
  "livemode" | "mode" | "payment_status" | "metadata" | "amount_total" | "currency"
>;

export type Verdict = { status: "paid"; chips: number } | { status: "unpaid" } | { status: "invalid" };

/** このアプリが作ったテストモードの支払いで、支払い済みのときだけ枚数を返す */
export function judgeSession(session: SessionFields): Verdict {
  const pack = findPack(session.metadata?.packId);
  const ours =
    session.livemode === false &&
    session.mode === "payment" &&
    pack !== undefined &&
    session.metadata?.chips === String(pack.chips) &&
    session.amount_total === pack.amount &&
    session.currency === "jpy";
  if (!ours) return { status: "invalid" };
  return session.payment_status === "paid" ? { status: "paid", chips: pack.chips } : { status: "unpaid" };
}
