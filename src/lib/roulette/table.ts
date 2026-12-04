import type { BetId } from "./bets";
import { totalStake, type Bets } from "./payout";

export type TableState = {
  bets: Bets;
  /** 取り消し用。操作前の bets を積む */
  undo: readonly Bets[];
};

export const EMPTY_TABLE: TableState = { bets: {}, undo: [] };

const apply = (state: TableState, bets: Bets): TableState => ({
  bets,
  undo: [...state.undo, state.bets],
});

/** 所持チップを超える場合は null */
export function placeChip(state: TableState, id: BetId, amount: number, balance: number): TableState | null {
  if (totalStake(state.bets) + amount > balance) return null;
  return apply(state, { ...state.bets, [id]: (state.bets[id] ?? 0) + amount });
}

export function undo(state: TableState): TableState {
  if (state.undo.length === 0) return state;
  return { bets: state.undo[state.undo.length - 1], undo: state.undo.slice(0, -1) };
}

export function clearBets(state: TableState): TableState {
  return totalStake(state.bets) === 0 ? state : apply(state, {});
}

export function canRebet(lastBets: Bets, balance: number): boolean {
  const total = totalStake(lastBets);
  return total > 0 && total <= balance;
}

export function rebet(state: TableState, lastBets: Bets, balance: number): TableState {
  return canRebet(lastBets, balance) ? apply(state, { ...lastBets }) : state;
}
