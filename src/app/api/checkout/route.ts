import { findPack, packName } from "@/lib/stripe/packs";
import { getStripe } from "@/lib/stripe/server";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  // 戻り先は呼び出し元の画面。別サイトからの呼び出しは受け付けない
  const header = request.headers.get("origin");
  if (header && URL.parse(header)?.host !== request.headers.get("host")) return fail("forbidden", 403);
  const origin = header ?? new URL(request.url).origin;

  const body = await request.json().catch(() => null);
  const pack = findPack(body?.packId);
  if (!pack) return fail("invalid_pack", 400);

  const stripe = getStripe();
  if (!stripe) return fail("not_configured", 500);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      allowed_payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: { currency: "jpy", unit_amount: pack.amount, product_data: { name: packName(pack) } },
        },
      ],
      metadata: { packId: pack.id, chips: String(pack.chips) },
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancel`,
    });
    return Response.json({ url: session.url });
  } catch (error) {
    console.error("checkout session create failed:", error instanceof Error ? error.message : error);
    return fail("stripe_error", 500);
  }
}
