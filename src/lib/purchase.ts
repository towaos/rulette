/** ブラウザ側の支払い確認と付与 */
import type { SaveData } from "./storage";

const without = (ids: string[], id: string) => ids.filter((v) => v !== id);

export function addPending(save: SaveData, id: string): SaveData {
  if (save.pendingSessionIds.includes(id) || save.grantedSessionIds.includes(id)) return save;
  return { ...save, pendingSessionIds: [...save.pendingSessionIds, id] };
}

export function removePending(save: SaveData, id: string): SaveData {
  return { ...save, pendingSessionIds: without(save.pendingSessionIds, id) };
}

/** 付与済みの ID なら null（二重付与しない） */
export function grantChips(save: SaveData, id: string, chips: number): SaveData | null {
  if (save.grantedSessionIds.includes(id)) return null;
  return {
    ...removePending(save, id),
    balance: save.balance + chips,
    grantedSessionIds: [...save.grantedSessionIds, id],
  };
}

/** retry は通信やサーバーの失敗で、あとで確認し直せる */
export type Confirmation = { kind: "paid"; chips: number } | { kind: "rejected" } | { kind: "retry" };

export async function confirmSession(id: string, fetcher: typeof fetch = fetch): Promise<Confirmation> {
  try {
    const res = await fetcher(`/api/checkout/verify?session_id=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (res.status === 400) return { kind: "rejected" };
    if (!res.ok) return { kind: "retry" };
    const body = await res.json();
    if (body.paid === false) return { kind: "rejected" };
    return body.paid === true && Number.isSafeInteger(body.chips) && body.chips > 0
      ? { kind: "paid", chips: body.chips }
      : { kind: "retry" };
  } catch {
    return { kind: "retry" };
  }
}
