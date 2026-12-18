/** 角度は度。0 が真上、時計回りが正 */
import { WHEEL_ORDER } from "./constants";
import { BALL_REVS, ROTOR_REVS } from "./orbit";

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

/**
 * 停止角度を決める。ホイールは時計回り、ボールは反時計回り。
 * @param restOffset ホイールの停止位置のばらつき（見た目だけ。0以上1未満）
 */
export function planSpin(result: number, rotorStart: number, ballStart: number, restOffset: number) {
  const rotorEnd = rotorStart + ROTOR_REVS * 360 + restOffset * 360;
  const target = rotorEnd + pocketCenter(result);
  const ballEnd = ballStart - BALL_REVS * 360 - mod(ballStart - target, 360);
  return { rotorEnd, ballEnd };
}
