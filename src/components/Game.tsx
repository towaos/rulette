"use client";

import { useCallback, useRef, useState } from "react";
import ChipSelector from "./ChipSelector";
import Controls from "./Controls";
import History from "./History";
import Notice from "./Notice";
import PurchaseModal from "./PurchaseModal";
import Table from "./Table";
import { usePurchaseReturn } from "./usePurchaseReturn";
import Wheel, { type SpinPhase, type WheelHandle } from "./Wheel";
import type { BetId } from "@/lib/roulette/bets";
import { COLOR_NAME, colorOf, type Denomination } from "@/lib/roulette/constants";
import { totalReturn, totalStake, type Bets } from "@/lib/roulette/payout";
import { drawNumber } from "@/lib/roulette/random";
import { canRebet, clearBets, EMPTY_TABLE, placeChip, rebet, undo } from "@/lib/roulette/table";
import { settleSpin, type SaveData } from "@/lib/storage";
import { updateSave, useSave } from "@/lib/store";

const PHASE_TEXT: Record<SpinPhase, string> = {
  orbit: "ボールが勢いよく回っています…",
  slow: "ボールが減速しています…",
  drop: "ボールが内側へ落ちていきます…！",
  bounce: "ポケットの間を跳ねています…！！",
  landed: "…止まる…？",
};
const BADGE = { red: "bg-[#b3121b]", black: "bg-[#141414]", green: "bg-[#0f8a45]" } as const;
const REVEAL_DELAY_MS = 300;

type Result = { number: number; bets: Bets; stake: number; payout: number };

export default function Game() {
  const save = useSave();
  const [table, setTable] = useState(EMPTY_TABLE);
  const [denom, setDenom] = useState<Denomination>(5);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  /** スピン中は開始前の値を表示し、結果を先に見せない */
  const [frozen, setFrozen] = useState<SaveData | null>(null);
  const [phase, setPhase] = useState<SpinPhase>("orbit");
  const [buyOpen, setBuyOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const wheel = useRef<WheelHandle>(null);
  const wheelBox = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  // キャンセルして戻ったときは、残高0でもメッセージが見えるように自動表示しない
  const onCancel = useCallback(() => setDismissed(true), []);
  const purchase = usePurchaseReturn(onCancel);

  if (!save) return <p className="p-8 text-center">読み込み中…</p>;

  const spinning = frozen !== null;
  const view = frozen ?? save;
  const stake = totalStake(table.bets);
  const outOfChips = !spinning && save.balance === 0;
  const showBuy = buyOpen || (outOfChips && !dismissed && !purchase.checking);

  const change = (next: typeof table) => {
    setTable(next);
    setResult(null);
    setMessage("");
  };

  const place = (id: BetId) => {
    const next = placeChip(table, id, denom, save.balance);
    if (next) change(next);
    else setMessage("チップが足りません");
  };

  const spin = async () => {
    if (busy.current || stake === 0) return;
    busy.current = true;
    const bets = table.bets;
    const number = drawNumber();
    setFrozen(save);
    setResult(null);
    setMessage("");
    try {
      // 結果はアニメーションの前に保存する（再読み込みで引き直せないように）
      const settled = await updateSave((data) => settleSpin(data, bets, number));
      if (!settled) {
        setMessage("チップが足りません");
        return;
      }
      if (window.innerWidth < 1280) wheelBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      setPhase("orbit");
      await wheel.current?.spin(number);
      // ボールが止まってから少し間を置いて結果を発表する
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await new Promise((r) => setTimeout(r, REVEAL_DELAY_MS));
      }
      setResult({ number, bets, stake: totalStake(bets), payout: totalReturn(bets, number) });
      setTable(EMPTY_TABLE);
      setDismissed(false);
    } catch {
      setMessage("保存できませんでした。ブラウザの設定を確認してください");
    } finally {
      setFrozen(null);
      busy.current = false;
    }
  };

  const net = result ? result.payout - result.stake : 0;

  return (
    <div className="mx-auto max-w-[1220px] px-3 pb-44 xl:pb-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
        <h1 className="text-2xl font-bold tracking-widest text-yellow-300">ROULETTE</h1>
        <span className="rounded bg-orange-500 px-2 py-0.5 text-xs font-bold text-black">テストモード</span>
        <dl className="ml-auto flex gap-4 text-sm">
          {[["所持", view.balance], ["ベット", stake], ["残り", view.balance - stake]].map(([label, value]) => (
            <div key={label} className="text-right">
              <dt className="text-white/60">{label}</dt>
              <dd className="text-lg font-bold tabular-nums">{value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
        <button type="button" disabled={spinning} onClick={() => setBuyOpen(true)}
          className="rounded-md border border-yellow-500 px-3 py-2 text-sm disabled:opacity-40">
          チップ購入
        </button>
      </header>

      {purchase.notice && (
        <Notice notice={purchase.notice} onRetry={purchase.retry} onClose={purchase.closeNotice} />
      )}

      <main className="grid grid-cols-1 gap-4 xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start">
        <div className="min-w-0 space-y-3">
          <div ref={wheelBox} className="scroll-mt-2"><Wheel ref={wheel} onPhase={setPhase} /></div>
          <div className="min-h-24 rounded-lg bg-black/30 p-3 text-center" aria-live="polite">
            {spinning ? (
              <p className={`pt-6 text-lg ${phase === "drop" || phase === "bounce" ? "animate-pulse font-bold text-yellow-300" : ""}`}>{PHASE_TEXT[phase]}</p>
            ) : result ? (
              <>
                <p className="text-2xl font-bold">
                  <span className={`mr-2 inline-block min-w-12 rounded-full px-3 py-1 text-white ring-2 ring-yellow-300 ${BADGE[colorOf(result.number)]}`}>{result.number}</span>
                  {COLOR_NAME[colorOf(result.number)]}
                </p>
                <p className={`text-lg font-bold ${net > 0 ? "text-yellow-300" : "text-white/80"}`}>
                  {net > 0 ? "🎉 当たり！ " : "ハズレ… "}獲得チップ {result.payout.toLocaleString()}
                </p>
                <p className="text-sm">収支 {net > 0 ? "+" : ""}{net.toLocaleString()}</p>
              </>
            ) : (
              <p className="pt-6 text-white/70">チップを置いてスピンしてください</p>
            )}
          </div>
          <History history={view.history} />
        </div>

        <div className="min-w-0 space-y-3">
          <Table bets={result && stake === 0 ? result.bets : table.bets} winner={result?.number ?? null} disabled={spinning} onPlace={place} />
          <div className="fixed inset-x-0 bottom-0 z-30 space-y-2 border-t border-yellow-600 bg-[#041a12]/95 p-2 xl:p-3 xl:static xl:rounded-xl xl:border">
            <p className="text-center text-sm text-orange-300 empty:-mb-2 xl:h-5 xl:empty:mb-0" role="status">{message}</p>
            <ChipSelector selected={denom} onSelect={setDenom} />
            <Controls
              canUndo={!spinning && table.undo.length > 0}
              canClear={!spinning && stake > 0}
              canRebet={!spinning && canRebet(save.lastBets, save.balance)}
              canSpin={!spinning && stake > 0}
              onUndo={() => change(undo(table))}
              onClear={() => change(clearBets(table))}
              onRebet={() => change(rebet(table, save.lastBets, save.balance))}
              onSpin={spin}
            />
          </div>
        </div>
      </main>

      <footer className="mt-4 text-center text-xs text-white/70">
        テストモードで動作しています。実際の請求は発生しません。チップは換金・景品交換できません。
      </footer>

      {showBuy && (
        <PurchaseModal outOfChips={outOfChips} onClose={() => { setBuyOpen(false); setDismissed(true); }} />
      )}
    </div>
  );
}
