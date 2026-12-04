import { getBet, PAYOUT, type BetId } from "./bets";

/** テーブル上の賭け（BetId → 賭け金） */
export type Bets = Readonly<Record<BetId, number>>;

export const totalStake = (bets: Bets): number =>
  Object.values(bets).reduce((sum, v) => sum + v, 0);

export function isWinner(id: BetId, result: number): boolean {
  return getBet(id).numbers.includes(result);
}

/** 返却額（賭け金 + 配当）。はずれは 0 */
export function returnFor(id: BetId, stake: number, result: number): number {
  return isWinner(id, result) ? stake * (PAYOUT[getBet(id).type] + 1) : 0;
}

export function totalReturn(bets: Bets, result: number): number {
  return Object.entries(bets).reduce((sum, [id, stake]) => sum + returnFor(id, stake, result), 0);
}
