/** サーバー専用。API Route 以外から import しない */
import Stripe from "stripe";

/** テストキー以外（未設定・本番キー）は Stripe を呼ばない */
export const isTestKey = (key: string | undefined): key is string => !!key?.startsWith("sk_test_");

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return isTestKey(key) ? new Stripe(key) : null;
}
