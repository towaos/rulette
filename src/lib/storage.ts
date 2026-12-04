import { isBetId } from "./roulette/bets";
import { HISTORY_LIMIT, INITIAL_BALANCE } from "./roulette/constants";
import { totalReturn, totalStake, type Bets } from "./roulette/payout";

export const STORAGE_KEY = "roulette:v1";

export type SaveData = {
  version: 1;
  balance: number;
  /** 新しい順 */
  history: number[];
  lastBets: Bets;
  grantedSessionIds: string[];
  pendingSessionIds: string[];
};

export const initialSave = (): SaveData => ({
  version: 1,
  balance: INITIAL_BALANCE,
  history: [],
  lastBets: {},
  grantedSessionIds: [],
  pendingSessionIds: [],
});

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");

/** 保存がない、または壊れている場合は初期状態 */
export function parseSave(raw: string | null): SaveData {
  if (raw === null) return initialSave();
  try {
    const d = JSON.parse(raw);
    const valid =
      d?.version === 1 &&
      isCount(d.balance) &&
      Array.isArray(d.history) &&
      d.history.every((n: unknown) => isCount(n) && n <= 36) &&
      typeof d.lastBets === "object" && d.lastBets !== null &&
      Object.entries(d.lastBets).every(([id, v]) => isBetId(id) && isCount(v) && v > 0) &&
      isStrings(d.grantedSessionIds) &&
      isStrings(d.pendingSessionIds);
    return valid ? (d as SaveData) : initialSave();
  } catch {
    return initialSave();
  }
}

/** スピンを確定する。賭けが空、または残高不足なら null */
export function settleSpin(save: SaveData, bets: Bets, result: number): SaveData | null {
  const stake = totalStake(bets);
  if (stake === 0 || stake > save.balance) return null;
  return {
    ...save,
    balance: save.balance - stake + totalReturn(bets, result),
    history: [result, ...save.history].slice(0, HISTORY_LIMIT),
    lastBets: { ...bets },
  };
}
