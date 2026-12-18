/**
 * ボールの軌道アニメーション（物理エンジンなし）。
 * 時刻 t(0..1) から、ホイール・ボールの角度と、ボールの半径・高さを直接計算する。
 * 角度は度。0 が真上、時計回りが正。
 *
 * タイムライン（全体 25 秒）
 *   0〜 5 秒  外周を高速で周回（ボールはホイールと逆回り）
 *   5〜15 秒  外周を保ったまま徐々に減速
 *  15〜21 秒  外周から内側へ落下。金属の突起に当たって跳ねる
 *  21〜24 秒  ポケット付近で跳ね、仕切りに当たる
 *  24〜25 秒  着地して小さく揺れる
 */
export const TRACK_R = 184;
export const POCKET_R = 139;
export const TRACK_Y = 17;
export const POCKET_Y = 11;

export const SPIN_MS = 25000;
/** ボールが回る周回数と、ホイールが回る周回数（planSpin が使う） */
export const BALL_REVS = 10;
export const ROTOR_REVS = 1;

const T_FAST = 5 / 25;
const T_SLOW = 15 / 25;
const T_DROP = 21 / 25;
const T_BOUNCE = 24 / 25;
const STUD_HITS = 5;
const POCKET_HITS = 6;

export type OrbitPlan = { rotorStart: number; rotorEnd: number; ballStart: number; ballEnd: number; result: number };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
/** ホイール: 3乗の減速 */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** ボールの角速度（相対値）。区間ごとに直線でつなぐ */
const SPEED: readonly (readonly [number, number])[] = [[0, 1], [T_FAST, 1], [T_SLOW, 0.35], [T_DROP, 0.05]];
const SPEED_AREA = SPEED.slice(1).reduce((sum, [t, v], i) => sum + ((t - SPEED[i][0]) * (v + SPEED[i][1])) / 2, 0);

/** 速さを積分した、ボールの進み具合（0..1）。T_DROP で 1 になる */
export function ballProgress(t: number): number {
  let area = 0;
  for (let i = 1; i < SPEED.length; i++) {
    const [t0, v0] = SPEED[i - 1];
    const [t1, v1] = SPEED[i];
    if (t <= t0) break;
    const end = Math.min(t, t1);
    const v = v0 + ((v1 - v0) * (end - t0)) / (t1 - t0);
    area += ((end - t0) * (v0 + v)) / 2;
  }
  return area / SPEED_AREA;
}

export type OrbitState = {
  rotor: number;
  ball: number;
  radius: number;
  height: number;
};

export function orbitAt(t: number, p: OrbitPlan): OrbitState {
  t = clamp01(t);
  const rotor = p.rotorStart + (p.rotorEnd - p.rotorStart) * easeOut(t);

  // 発射: 最初にポケットの位置から外周トラックへ上がる
  const launch = clamp01(t / 0.03);
  const trackR = POCKET_R + (TRACK_R - POCKET_R) * launch;
  const trackY = POCKET_Y + (TRACK_Y - POCKET_Y) * launch;

  // 15〜21 秒: 内側へ落下しながら、金属の突起に当たって外へ跳ね返される
  const dp = clamp01((t - T_SLOW) / (T_DROP - T_SLOW));
  const stud = Math.abs(Math.sin(dp * STUD_HITS * Math.PI)) * 9 * (1 - dp);
  const fall = smooth(dp);
  let radius = trackR - (trackR - POCKET_R) * fall + stud;
  let height = trackY - (trackY - POCKET_Y) * fall + stud * 0.7;

  // 21〜24 秒: ポケット付近で跳ね、隣のポケットへ行き来しながら収まっていく
  const q = clamp01((t - T_DROP) / (T_BOUNCE - T_DROP));
  height += Math.abs(Math.sin(q * POCKET_HITS * Math.PI)) * 10 * (1 - q) ** 2;
  const wobble = Math.sin(q * 5 * Math.PI) * 24 * (1 - q) ** 2;

  // 24〜25 秒: 着地して小さく揺れる
  const u = clamp01((t - T_BOUNCE) / (1 - T_BOUNCE));
  radius += Math.sin(u * 3 * Math.PI) * 1.2 * (1 - u);

  // 周回はホイールの外（地面基準）、落ちた後はホイールと一緒に回る
  const ground = p.ballStart + (p.ballEnd - p.ballStart) * ballProgress(t);
  const locked = rotor + (p.ballEnd - p.rotorEnd);
  const k = smooth(clamp01((t - (T_DROP - 0.08)) / 0.08));
  const ball = ground * (1 - k) + locked * k + wobble;

  return { rotor, ball, radius, height };
}
