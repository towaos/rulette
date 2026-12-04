"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { addPending, confirmSession, grantChips, removePending } from "@/lib/purchase";
import { isTestSessionId } from "@/lib/stripe/verify";
import { updateSave } from "@/lib/store";

export type NoticeState = { text: string; tone: "info" | "success" | "error"; retry?: boolean };

/** 決済画面から戻ったときの処理と、確認待ちの再確認 */
export function usePurchaseReturn(onCancel: () => void) {
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [checking, setChecking] = useState(false);
  const started = useRef(false);

  const confirmPending = useCallback(async () => {
    const pending = (await updateSave((d) => d))?.pendingSessionIds ?? [];
    if (pending.length === 0) return;
    setChecking(true);
    setNotice({ tone: "info", text: "支払いを確認中です…" });
    let added = 0;
    let retry = false;
    for (const id of pending) {
      const result = await confirmSession(id);
      if (result.kind === "paid") {
        if (await updateSave((d) => grantChips(d, id, result.chips))) added += result.chips;
      } else if (result.kind === "rejected") {
        await updateSave((d) => removePending(d, id));
      } else {
        retry = true;
      }
    }
    const got = added > 0 ? `${added.toLocaleString()}チップを追加しました。` : "";
    if (retry) setNotice({ tone: "error", text: `${got}支払いを確認できませんでした`, retry: true });
    else if (added > 0) setNotice({ tone: "success", text: got });
    else setNotice({ tone: "error", text: "支払いを確認できなかったため、チップは追加されていません" });
    setChecking(false);
  }, []);

  useEffect(() => {
    if (started.current) return; // 開発時の二重実行を防ぐ
    started.current = true;

    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const checkout = params.get("checkout");
      const id = params.get("session_id");
      const clearUrl = () => window.history.replaceState(null, "", window.location.pathname);

      if (checkout === "cancel") {
        clearUrl();
        onCancel();
        setNotice({ tone: "info", text: "購入をキャンセルしました" });
      } else if (checkout === "success") {
        if (!isTestSessionId(id)) {
          clearUrl();
          setNotice({ tone: "error", text: "支払いを確認できませんでした" });
        } else {
          // 保存してから URL を消す（確認に失敗しても ID が残る）
          const saved = await updateSave((d) => addPending(d, id));
          clearUrl();
          if (saved?.grantedSessionIds.includes(id)) {
            setNotice({ tone: "info", text: "この支払いのチップは追加済みです" });
          }
        }
      }
      await confirmPending();
    };
    run().catch(() => setNotice({ tone: "error", text: "保存できませんでした。ブラウザの設定を確認してください" }));
  }, [confirmPending, onCancel]);

  return { notice, checking, retry: confirmPending, closeNotice: () => setNotice(null) };
}
