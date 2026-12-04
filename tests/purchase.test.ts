import { describe, expect, it } from "vitest";
import { addPending, confirmSession, grantChips } from "../src/lib/purchase";
import { initialSave } from "../src/lib/storage";
import { PACKS } from "../src/lib/stripe/packs";
import { isTestKey } from "../src/lib/stripe/server";
import { isTestSessionId, judgeSession } from "../src/lib/stripe/verify";

const paid = {
  livemode: false,
  mode: "payment" as const,
  payment_status: "paid" as const,
  metadata: { packId: "chips_5500", chips: "5500" },
  amount_total: 500,
  currency: "jpy",
};

describe("商品とセッション検証", () => {
  it("3商品の枚数と金額", () => {
    expect(PACKS.map((p) => [p.chips, p.amount])).toEqual([[1000, 100], [5500, 500], [12000, 1000]]);
  });
  it("支払い済みなら枚数を返す", () => {
    expect(judgeSession(paid)).toEqual({ status: "paid", chips: 5500 });
  });
  it("未払いは返さない", () => {
    expect(judgeSession({ ...paid, payment_status: "unpaid" })).toEqual({ status: "unpaid" });
    expect(judgeSession({ ...paid, payment_status: "no_payment_required" })).toEqual({ status: "unpaid" });
  });
  it.each([
    ["本番モード", { livemode: true }],
    ["別の mode", { mode: "subscription" as const }],
    ["金額の不一致", { amount_total: 100 }],
    ["通貨の不一致", { currency: "usd" }],
    ["枚数の不一致", { metadata: { packId: "chips_5500", chips: "12000" } }],
    ["未知の商品", { metadata: { packId: "x", chips: "5500" } }],
    ["metadata なし", { metadata: null }],
  ])("%s は無効", (_, change) => {
    expect(judgeSession({ ...paid, ...change })).toEqual({ status: "invalid" });
  });
  it("テストのキーと ID だけを受け付ける", () => {
    expect(isTestKey("sk_test_abc")).toBe(true);
    for (const key of [undefined, "", "sk_live_abc", "rk_test_abc", "pk_test_abc"]) expect(isTestKey(key)).toBe(false);
    expect(isTestSessionId("cs_test_a1B2")).toBe(true);
    for (const id of [null, "cs_live_abc", "cs_test_", "cs_test_../x"]) expect(isTestSessionId(id)).toBe(false);
  });
});

describe("付与", () => {
  it("同じ session_id は1回だけ加算し、pending から外す", () => {
    const once = grantChips(addPending(initialSave(), "cs_test_a"), "cs_test_a", 1000)!;
    expect(once.balance).toBe(2000);
    expect(once.pendingSessionIds).toEqual([]);
    expect(once.grantedSessionIds).toEqual(["cs_test_a"]);
    expect(grantChips(once, "cs_test_a", 1000)).toBeNull();
    expect(addPending(once, "cs_test_a")).toBe(once);
  });
  it("API の応答を分類する", async () => {
    const reply = (status: number, body: unknown) => async () => Response.json(body, { status });
    const run = (f: () => Promise<Response>) => confirmSession("cs_test_a", f);
    expect(await run(reply(200, { paid: true, chips: 1000 }))).toEqual({ kind: "paid", chips: 1000 });
    expect(await run(reply(200, { paid: false }))).toEqual({ kind: "rejected" });
    expect(await run(reply(400, { error: "invalid_session" }))).toEqual({ kind: "rejected" });
    expect(await run(reply(500, { error: "stripe_error" }))).toEqual({ kind: "retry" });
    expect(await run(async () => { throw new Error("offline"); })).toEqual({ kind: "retry" });
  });
});
