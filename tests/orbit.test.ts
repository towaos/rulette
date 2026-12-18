import { describe, expect, it } from "vitest";
import { orbitAt, POCKET_R, TRACK_R } from "../src/lib/roulette/orbit";
import { planSpin, pocketAt } from "../src/lib/roulette/wheelAngle";

describe("軌道アニメーション", () => {
  it.each([0, 1, 17, 26, 36])("%i番: 終了時にそのポケットへ収まる", (n) => {
    for (const [rotor, ball, off] of [[0, 0, 0.3], [123.4, -987, 0.9], [-50, 400, 0]]) {
      const plan = { ...planSpin(n, rotor, ball, off), rotorStart: rotor, ballStart: ball, result: n };
      const end = orbitAt(1, plan);
      expect(pocketAt(end.rotor, end.ball)).toBe(n);
      expect(end.radius).toBeCloseTo(POCKET_R);
    }
  });

  it("途中の時刻でも連続している（終盤に跳ばない）", () => {
    const plan = { ...planSpin(7, 0, 0, 0.5), rotorStart: 0, ballStart: 0, result: 7 };
    let prev = orbitAt(0.95, plan);
    for (let t = 0.951; t <= 1; t += 0.001) {
      const cur = orbitAt(t, plan);
      expect(Math.abs(cur.ball - prev.ball)).toBeLessThan(3);
      prev = cur;
    }
  });

  describe("25秒のタイムライン", () => {
    const plan = { ...planSpin(5, 0, 0, 0.4), rotorStart: 0, ballStart: 0, result: 5 };
    const sec = (s: number) => orbitAt(s / 25, plan);
    /** ボールの角速度（度/秒）の絶対値 */
    const speed = (s: number) => Math.abs(sec(s + 0.05).ball - sec(s - 0.05).ball) / 0.1;

    it("最初の周回は 1 周/秒を超えない（速すぎない）", () => {
      for (let s = 1; s < 5; s += 0.5) expect(speed(s)).toBeLessThan(360);
    });
    it("5〜15秒で徐々に減速し、外周を保つ", () => {
      expect(speed(5)).toBeGreaterThan(speed(10));
      expect(speed(10)).toBeGreaterThan(speed(14.9));
      expect(sec(14.9).radius).toBeCloseTo(TRACK_R, 0);
    });
    it("15〜21秒で内側へ落ち、21秒にはポケットの半径に達する", () => {
      expect(sec(17).radius).toBeLessThan(TRACK_R);
      expect(sec(21).radius).toBeCloseTo(POCKET_R, 0);
    });
    it("21〜24秒は跳ね、24秒以降は低く収まる", () => {
      expect(Math.max(...[21.25, 21.75, 22.25].map((s) => sec(s).height))).toBeGreaterThan(14);
      expect(sec(24.9).height).toBeCloseTo(11, 0);
    });
  });
});
