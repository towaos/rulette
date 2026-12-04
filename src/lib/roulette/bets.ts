import { RED_NUMBERS } from "./constants";

export type BetType =
  | "straight" | "split" | "street" | "corner" | "sixline"
  | "dozen" | "column" | "color" | "parity" | "range";

/** 賭け金を除いた配当倍率 */
export const PAYOUT: Record<BetType, number> = {
  straight: 35, split: 17, street: 11, corner: 8, sixline: 5,
  dozen: 2, column: 2, color: 1, parity: 1, range: 1,
};

export type BetId = string;

export type Bet = {
  id: BetId;
  type: BetType;
  numbers: readonly number[];
  label: string;
};

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const ALL = range(1, 36);

function inside(type: "straight" | "split" | "street" | "corner" | "sixline", numbers: number[]): Bet {
  const name = {
    straight: "ストレート", split: "スプリット", street: "ストリート",
    corner: "コーナー", sixline: "シックスライン",
  }[type];
  const text = type === "sixline" ? `${numbers[0]}〜${numbers[5]}` : numbers.join("-");
  return { id: `${type}:${numbers.join("-")}`, type, numbers, label: `${name} ${text}` };
}

function outside(id: string, type: BetType, label: string, numbers: number[]): Bet {
  return { id, type, numbers, label };
}

function buildBets(): Bet[] {
  const bets: Bet[] = [];

  for (let n = 0; n <= 36; n++) bets.push(inside("straight", [n]));

  for (const n of ALL) if (n % 3 !== 0) bets.push(inside("split", [n, n + 1]));
  for (let n = 1; n <= 33; n++) bets.push(inside("split", [n, n + 3]));
  for (const n of [1, 2, 3]) bets.push(inside("split", [0, n]));

  for (let n = 1; n <= 34; n += 3) bets.push(inside("street", [n, n + 1, n + 2]));
  bets.push(inside("street", [0, 1, 2]), inside("street", [0, 2, 3]));

  for (let n = 1; n <= 32; n++) if (n % 3 !== 0) bets.push(inside("corner", [n, n + 1, n + 3, n + 4]));
  bets.push(inside("corner", [0, 1, 2, 3]));

  for (let n = 1; n <= 31; n += 3) bets.push(inside("sixline", range(n, n + 5)));

  bets.push(
    outside("dozen:1", "dozen", "1st 12（1〜12）", range(1, 12)),
    outside("dozen:2", "dozen", "2nd 12（13〜24）", range(13, 24)),
    outside("dozen:3", "dozen", "3rd 12（25〜36）", range(25, 36)),
  );
  for (const c of [1, 2, 3]) {
    bets.push(outside(`column:${c}`, "column", `第${c}カラム`, ALL.filter((n) => n % 3 === c % 3)));
  }
  bets.push(
    outside("color:red", "color", "赤", ALL.filter((n) => RED_NUMBERS.has(n))),
    outside("color:black", "color", "黒", ALL.filter((n) => !RED_NUMBERS.has(n))),
    outside("parity:odd", "parity", "奇数", ALL.filter((n) => n % 2 === 1)),
    outside("parity:even", "parity", "偶数", ALL.filter((n) => n % 2 === 0)),
    outside("range:low", "range", "1-18", range(1, 18)),
    outside("range:high", "range", "19-36", range(19, 36)),
  );
  return bets;
}

export const BETS: readonly Bet[] = buildBets();

const BY_ID = new Map(BETS.map((b) => [b.id, b]));

export const isBetId = (id: string): boolean => BY_ID.has(id);

export function getBet(id: BetId): Bet {
  const bet = BY_ID.get(id);
  if (!bet) throw new Error(`unknown bet: ${id}`);
  return bet;
}
