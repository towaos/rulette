/** 角度は度。0 が真上、時計回りが正 */
import { WHEEL_ORDER } from "./constants";

export const POCKET_ANGLE = 360 / WHEEL_ORDER.length;

const mod = (a: number, m: number) => ((a % m) + m) % m;

/** ホイール上（回転前）のポケット中心の角度 */
export function pocketCenter(n: number): number {
  return WHEEL_ORDER.indexOf(n) * POCKET_ANGLE;
}

/** ホイールとボールの角度から、ボールが乗っているポケットの番号を返す */
export function pocketAt(rotorAngle: number, ballAngle: number): number {
  const index = Math.round(mod(ballAngle - rotorAngle, 360) / POCKET_ANGLE) % WHEEL_ORDER.length;
  return WHEEL_ORDER[index];
}
