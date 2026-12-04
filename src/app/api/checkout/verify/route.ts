import Stripe from "stripe";
import { getStripe } from "@/lib/stripe/server";
import { isTestSessionId, judgeSession } from "@/lib/stripe/verify";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!isTestSessionId(sessionId)) return fail("invalid_session", 400);

  const stripe = getStripe();
  if (!stripe) return fail("not_configured", 500);

  try {
    const verdict = judgeSession(await stripe.checkout.sessions.retrieve(sessionId));
    if (verdict.status === "invalid") return fail("invalid_session", 400);
    if (verdict.status === "unpaid") return Response.json({ paid: false });
    return Response.json({ paid: true, sessionId, chips: verdict.chips });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === "resource_missing") {
      return fail("invalid_session", 400);
    }
    console.error("checkout session retrieve failed:", error instanceof Error ? error.message : error);
    return fail("stripe_error", 500);
  }
}
