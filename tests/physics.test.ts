import { describe, expect, it } from "vitest";
import { FPS, loadRapier, simulate, type Rng } from "../src/lib/roulette/physics";
import { pocketAt } from "../src/lib/roulette/wheelAngle";

/** テスト用の再現できる乱数 */
const seeded = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("物理シミュレーション", () => {
  it("落ち着いたポケットが当選番号になり、段階が順番に並ぶ", async () => {
    const R = await loadRapier();
    const recs = [1, 2, 3, 4, 5, 6].map((seed) => simulate(R, { rng: seeded(seed) })).filter((r) => r !== null);
    expect(recs.length).toBeGreaterThanOrEqual(4);
    for (const rec of recs) {
      expect(rec.number).toBeGreaterThanOrEqual(0);
      expect(rec.number).toBeLessThanOrEqual(36);
      // 最後のフレームのボールは、その番号のポケットの上にある
      const n = rec.frames.length / 4 - 1;
      const [rot, x, y, z] = [...rec.frames.slice(n * 4, n * 4 + 4)];
      expect(pocketAt((-rot * 180) / Math.PI, (Math.atan2(x, -z) * 180) / Math.PI)).toBe(rec.number);
      expect(y).toBeLessThan(13); // 仕切りの上に乗っていない
      expect(rec.seconds).toBeCloseTo(n / FPS, 5);
      const p = rec.phases;
      expect(p.slow).toBeLessThanOrEqual(p.drop);
      expect(p.drop).toBeLessThanOrEqual(p.bounce);
      expect(p.bounce).toBeLessThanOrEqual(p.landed);
      expect(p.landed).toBeLessThanOrEqual(rec.seconds);
    }
  });

  it("同じ乱数なら同じ結果になる", async () => {
    const R = await loadRapier();
    const a = simulate(R, { rng: seeded(7) });
    const b = simulate(R, { rng: seeded(7) });
    expect(a?.number).toBe(b?.number);
    expect(a?.frames.length).toBe(b?.frames.length);
  });

  it("外周を保ったまま 8 秒以上走り、そのあと内側へ落ちる", async () => {
    const R = await loadRapier();
    const rec = [11, 12, 13, 14].map((s) => simulate(R, { rng: seeded(s) })).find((r) => r !== null)!;
    const radius = (sec: number) => {
      const i = Math.floor(sec * FPS) * 4;
      return Math.hypot(rec.frames[i + 1], rec.frames[i + 3]);
    };
    expect(radius(3)).toBeGreaterThan(180);
    expect(radius(rec.seconds)).toBeLessThan(177);
    expect(rec.phases.drop).toBeGreaterThan(8);
  });
});
