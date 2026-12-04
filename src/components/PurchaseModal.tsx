"use client";

import { useEffect, useRef, useState } from "react";
import { PACKS, packName } from "@/lib/stripe/packs";

export default function PurchaseModal({ outOfChips, onClose }: { outOfChips: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    // 決済画面からブラウザの「戻る」で復元されたときに操作できるようにする
    const reset = () => setLoading(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const buy = async (packId: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const body = await res.json();
      if (res.ok && body.url) {
        window.location.assign(body.url);
        return;
      }
      setError(body.error === "not_configured" ? "Stripeのテストキーが設定されていません" : "決済画面を開けませんでした");
    } catch {
      setError("通信に失敗しました。もう一度お試しください");
    }
    setLoading(false);
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="buy-title"
      className="felt m-auto w-[min(92vw,420px)] rounded-xl p-6 text-center text-white backdrop:bg-black/70">
      <h2 id="buy-title" className="mb-1 text-xl font-bold">チップ購入</h2>
      <p className="mb-3 text-xs font-bold text-orange-300">テストモードで動作しています。実際の請求は発生しません</p>
      {outOfChips && <p className="mb-2">チップがなくなりました。</p>}
      <ul className="mb-3 space-y-2">
        {PACKS.map((pack) => (
          <li key={pack.id}>
            <button type="button" disabled={loading} onClick={() => buy(pack.id)}
              className="flex w-full justify-between rounded-md border border-yellow-500 bg-black/40 px-4 py-3 disabled:opacity-40">
              <span>{packName(pack)}</span>
              <span className="font-bold text-yellow-200">{pack.amount.toLocaleString()}円</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="h-5 text-sm text-orange-300" role="alert">{loading ? "決済画面へ移動します…" : error}</p>
      <p className="my-3 text-xs text-white/80">チップは換金・景品交換できません。</p>
      <button type="button" onClick={() => ref.current?.close()} className="rounded-md border border-yellow-500 px-6 py-2">閉じる</button>
    </dialog>
  );
}
