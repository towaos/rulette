import { describe, expect, it } from "vitest";
import { initialSave, parseSave, settleSpin } from "../src/lib/storage";

describe("保存データ", () => {
  it("保存がなければ1,000", () => expect(parseSave(null).balance).toBe(1000));
  it("残高0では再配布しない", () => {
    expect(parseSave(JSON.stringify({ ...initialSave(), balance: 0 })).balance).toBe(0);
  });
  it("壊れたデータは初期化", () => {
    for (const raw of [
      "{", "null", "[]",
      JSON.stringify({ ...initialSave(), balance: -1 }),
      JSON.stringify({ ...initialSave(), history: [37] }),
      JSON.stringify({ ...initialSave(), lastBets: { "split:3-4": 1 } }),
    ]) {
      expect(parseSave(raw), raw).toEqual(initialSave());
    }
  });
  it("スピンで残高・履歴・前回の賭けを更新", () => {
    const next = settleSpin(initialSave(), { "color:red": 100 }, 1)!;
    expect(next.balance).toBe(1100);
    expect(next.history).toEqual([1]);
    expect(next.lastBets).toEqual({ "color:red": 100 });
    expect(settleSpin(initialSave(), { "color:red": 100 }, 0)!.balance).toBe(900);
  });
  it("賭けなし・残高不足は確定しない", () => {
    expect(settleSpin(initialSave(), {}, 1)).toBeNull();
    expect(settleSpin(initialSave(), { "color:red": 1001 }, 1)).toBeNull();
  });
  it("履歴は新しい順に20件まで", () => {
    let save = initialSave();
    for (let i = 1; i <= 25; i++) save = settleSpin(save, { "straight:0": 1 }, i)!;
    expect(save.history).toHaveLength(20);
    expect(save.history[0]).toBe(25);
    expect(save.history[19]).toBe(6);
  });
});
