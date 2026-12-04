import { describe, expect, it } from "vitest";
import { BETS, getBet, isBetId, PAYOUT } from "../src/lib/roulette/bets";
import { colorOf, RED_NUMBERS, WHEEL_ORDER } from "../src/lib/roulette/constants";
import { chipPoint } from "../src/lib/roulette/layout";
import { isWinner, returnFor, totalReturn } from "../src/lib/roulette/payout";
import { drawNumber, REJECT_FROM } from "../src/lib/roulette/random";
import { canRebet, clearBets, EMPTY_TABLE, placeChip, rebet, undo } from "../src/lib/roulette/table";
import { planSpin, pocketAt } from "../src/lib/roulette/wheelAngle";

const numbers = Array.from({ length: 37 }, (_, i) => i);

describe("ホイールと色", () => {
  it("指定の並び順で37個、重複なし", () => {
    expect(WHEEL_ORDER.join(",")).toBe(
      "0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26",
    );
    expect(new Set(WHEEL_ORDER).size).toBe(37);
  });
  it("赤18・黒18・緑1", () => {
    const count = (c: string) => numbers.filter((n) => colorOf(n) === c).length;
    expect([count("red"), count("black"), count("green")]).toEqual([18, 18, 1]);
    expect([...RED_NUMBERS].join(",")).toBe("1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36");
  });
});

describe("賭けの定義", () => {
  it("種類ごとの数と合計157", () => {
    const count: Record<string, number> = {};
    for (const b of BETS) count[b.type] = (count[b.type] ?? 0) + 1;
    expect(count).toEqual({
      straight: 37, split: 60, street: 14, corner: 23, sixline: 11,
      dozen: 3, column: 3, color: 2, parity: 2, range: 2,
    });
    expect(BETS).toHaveLength(157);
    expect(new Set(BETS.map((b) => b.id)).size).toBe(157);
  });
  it("返却倍率 × 対象数が常に36", () => {
    for (const b of BETS) expect((PAYOUT[b.type] + 1) * new Set(b.numbers).size, b.id).toBe(36);
  });
  it("配当倍率", () => {
    expect(PAYOUT).toEqual({
      straight: 35, split: 17, street: 11, corner: 8, sixline: 5,
      dozen: 2, column: 2, color: 1, parity: 1, range: 1,
    });
  });
  it("隣り合わない組はスプリットにない。0を含む賭け", () => {
    expect(isBetId("split:3-4")).toBe(false);
    const zero = BETS.filter((b) => b.numbers.includes(0)).map((b) => b.id);
    expect(zero).toEqual([
      "straight:0", "split:0-1", "split:0-2", "split:0-3",
      "street:0-1-2", "street:0-2-3", "corner:0-1-2-3",
    ]);
  });
  it("カラム", () => {
    expect(getBet("column:1").numbers.slice(0, 3)).toEqual([1, 4, 7]);
    expect(getBet("column:3").numbers.slice(0, 3)).toEqual([3, 6, 9]);
  });
  it("全ての賭けがテーブル上の別々の位置を持つ", () => {
    const points = BETS.map((b) => JSON.stringify(chipPoint(b)));
    expect(new Set(points).size).toBe(157);
  });
});

describe("当たり判定と払い戻し", () => {
  it("全157通り × 0〜36 で、対象数字のときだけ当たる", () => {
    for (const b of BETS) {
      for (const n of numbers) {
        expect(isWinner(b.id, n)).toBe(b.numbers.includes(n));
        expect(returnFor(b.id, 10, n)).toBe(b.numbers.includes(n) ? 10 * (PAYOUT[b.type] + 1) : 0);
      }
    }
  });
  it("設計書の例", () => {
    expect(returnFor("straight:17", 10, 17)).toBe(360);
    expect(returnFor("split:17-20", 10, 20)).toBe(180);
    expect(returnFor("corner:0-1-2-3", 10, 0)).toBe(90);
    expect(returnFor("dozen:1", 10, 12)).toBe(30);
    expect(returnFor("color:red", 10, 32)).toBe(20);
    expect(returnFor("parity:even", 10, 0)).toBe(0);
  });
  it("0はアウトサイドがすべて負け", () => {
    const outside = BETS.filter((b) => ["dozen", "column", "color", "parity", "range"].includes(b.type));
    expect(outside).toHaveLength(12);
    for (const b of outside) expect(returnFor(b.id, 5, 0)).toBe(0);
  });
  it("複数の賭けを合算する", () => {
    expect(totalReturn({ "straight:1": 5, "color:red": 10, "color:black": 10 }, 1)).toBe(180 + 20);
  });
});

describe("抽選", () => {
  it("棄却範囲の値は引き直す", () => {
    const values = [REJECT_FROM, 2 ** 32 - 1, 40];
    expect(drawNumber(() => values.shift()!)).toBe(3);
    expect(values).toHaveLength(0);
  });
  it("境界の手前は採用する", () => {
    expect(drawNumber(() => REJECT_FROM - 1)).toBe(36);
  });
  it("結果は0〜36", () => {
    for (let i = 0; i < 1000; i++) expect(numbers).toContain(drawNumber());
  });
});

describe("ベット操作", () => {
  const one = placeChip(EMPTY_TABLE, "color:red", 5, 100)!;
  const two = placeChip(one, "color:red", 25, 100)!;
  it("重ね置き", () => expect(two.bets).toEqual({ "color:red": 30 }));
  it("取り消し", () => {
    expect(undo(two).bets).toEqual(one.bets);
    expect(undo(undo(two)).bets).toEqual({});
    expect(undo(EMPTY_TABLE)).toBe(EMPTY_TABLE);
  });
  it("全部クリアは取り消せる", () => {
    expect(clearBets(two).bets).toEqual({});
    expect(undo(clearBets(two)).bets).toEqual(two.bets);
  });
  it("所持チップを超えられない（ちょうどは可）", () => {
    expect(placeChip(two, "color:black", 100, 100)).toBeNull();
    expect(placeChip(two, "color:black", 70, 100)).not.toBeNull();
  });
  it("リベットは置き換え。残高不足なら何もしない", () => {
    const last = { "straight:7": 50 };
    expect(rebet(two, last, 100).bets).toEqual(last);
    expect(rebet(two, last, 49)).toBe(two);
    expect(canRebet({}, 100)).toBe(false);
  });
});

describe("停止角度", () => {
  it("全番号で、止まったポケットが当選番号と一致する", () => {
    for (const n of numbers) {
      for (const [rotor, ball, offset] of [[0, 0, 0], [1234.5, -987.6, 0.73], [50000, -80000, 0.999]]) {
        const plan = planSpin(n, rotor, ball, offset);
        expect(pocketAt(plan.rotorEnd, plan.ballEnd)).toBe(n);
        expect(plan.rotorEnd).toBeGreaterThan(rotor);
        expect(plan.ballEnd).toBeLessThan(ball);
      }
    }
  });
});
