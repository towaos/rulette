/**
 * テーブル上の位置。単位はマス。
 * x: 0〜1 が「0」、1〜13 が数字の12列、13〜14 が「2 to 1」
 * y: 0〜3 が数字の3段、3〜4 がダズン、4〜5 が一番下の段
 */
import { BETS, type Bet } from "./bets";

export const GRID_WIDTH = 14;
export const GRID_HEIGHT = 5;

export type Rect = { x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };

const colOf = (n: number) => Math.floor((n - 1) / 3);
/** 0 が上段（3,6,…）、2 が下段（1,4,…） */
const rowOf = (n: number) => 2 - ((n - 1) % 3);

export function numberRect(n: number): Rect {
  return n === 0 ? { x: 0, y: 0, w: 1, h: 3 } : { x: 1 + colOf(n), y: rowOf(n), w: 1, h: 1 };
}

const OUTSIDE_ORDER = ["range:low", "parity:even", "color:red", "color:black", "parity:odd", "range:high"];

export function outsideRect(bet: Bet): Rect | null {
  if (bet.type === "column") return { x: 13, y: 3 - Number(bet.id.split(":")[1]), w: 1, h: 1 };
  if (bet.type === "dozen") return { x: 1 + 4 * (Number(bet.id.split(":")[1]) - 1), y: 3, w: 4, h: 1 };
  const i = OUTSIDE_ORDER.indexOf(bet.id);
  return i < 0 ? null : { x: 1 + 2 * i, y: 4, w: 2, h: 1 };
}

/** 境目の賭け（スプリット・ストリート・コーナー・シックスライン）の位置 */
export function lineSpot(bet: Bet): Point | null {
  const [a, b] = bet.numbers;
  const hasZero = a === 0;
  switch (bet.type) {
    case "split":
      if (hasZero) return { x: 1, y: rowOf(b) + 0.5 };
      return b - a === 1
        ? { x: colOf(a) + 1.5, y: rowOf(a) }
        : { x: colOf(a) + 2, y: rowOf(a) + 0.5 };
    case "street":
      // 0-1-2 は 1 と 2 の境、0-2-3 は 2 と 3 の境
      if (hasZero) return { x: 1, y: bet.numbers[2] === 2 ? 2 : 1 };
      return { x: colOf(a) + 1.5, y: 3 };
    case "corner":
      return hasZero ? { x: 1, y: 3 } : { x: colOf(a) + 2, y: rowOf(a) };
    case "sixline":
      return { x: colOf(a) + 2, y: 3 };
    default:
      return null;
  }
}

/** チップを描く位置（中心） */
export function chipPoint(bet: Bet): Point {
  const spot = lineSpot(bet);
  if (spot) return spot;
  const r = bet.type === "straight" ? numberRect(bet.numbers[0]) : outsideRect(bet)!;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export const LINE_BETS = BETS.filter((b) => lineSpot(b) !== null);
export const OUTSIDE_BETS = BETS.filter((b) => outsideRect(b) !== null);
