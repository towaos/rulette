/** ホイールの時計回りの並び（実物のヨーロピアン・ルーレットと同じ） */
export const WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const RED_NUMBERS: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type PocketColor = "red" | "black" | "green";

export function colorOf(n: number): PocketColor {
  if (n === 0) return "green";
  return RED_NUMBERS.has(n) ? "red" : "black";
}

export const COLOR_NAME: Record<PocketColor, string> = { red: "赤", black: "黒", green: "緑" };

export const DENOMINATIONS = [1, 5, 25, 100, 500] as const;
export type Denomination = (typeof DENOMINATIONS)[number];

export const INITIAL_BALANCE = 1000;
export const HISTORY_LIMIT = 20;
