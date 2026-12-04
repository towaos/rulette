"use client";

import { useState, type CSSProperties } from "react";
import Chip from "./Chip";
import { BETS, getBet, PAYOUT, type Bet, type BetId } from "@/lib/roulette/bets";
import { colorOf } from "@/lib/roulette/constants";
import {
  chipPoint, GRID_HEIGHT, GRID_WIDTH, LINE_BETS, lineSpot, numberRect, OUTSIDE_BETS, outsideRect, type Rect,
} from "@/lib/roulette/layout";
import type { Bets } from "@/lib/roulette/payout";

const W = 52;
const H = 60;
const BG = { red: "#b3121b", black: "#141414", green: "#0f8a45" };

const box = (r: Rect): CSSProperties => ({ left: r.x * W, top: r.y * H, width: r.w * W, height: r.h * H });

/** 境目のクリック範囲。見た目の線より広くとる */
function zone(bet: Bet): CSSProperties {
  const { x, y } = lineSpot(bet)!;
  const onVertical = Number.isInteger(x);
  const onHorizontal = Number.isInteger(y);
  const [w, h] =
    onVertical && onHorizontal ? [18, 18] : onVertical ? [14, H - 18] : [W - 18, 16];
  return { left: x * W - w / 2, top: y * H - h / 2, width: w, height: h };
}

const STRAIGHTS = BETS.filter((b) => b.type === "straight");

const OUTSIDE_TEXT: Record<string, string> = {
  "dozen:1": "1st 12", "dozen:2": "2nd 12", "dozen:3": "3rd 12",
  "column:1": "2 to 1", "column:2": "2 to 1", "column:3": "2 to 1",
  "range:low": "1-18", "range:high": "19-36", "parity:even": "EVEN", "parity:odd": "ODD",
};

type Props = {
  bets: Bets;
  winner: number | null;
  disabled: boolean;
  onPlace: (id: BetId) => void;
};

export default function Table({ bets, winner, disabled, onPlace }: Props) {
  const [active, setActive] = useState<BetId | null>(null);
  const activeBet = active && !disabled ? getBet(active) : null;
  const lit = new Set(activeBet?.numbers);

  const handlers = (bet: Bet) => ({
    type: "button" as const,
    disabled,
    "aria-label": `${bet.label}、配当${PAYOUT[bet.type]}倍${bets[bet.id] ? `、${bets[bet.id]}チップ` : ""}`,
    onClick: () => onPlace(bet.id),
    onPointerEnter: () => setActive(bet.id),
    onPointerLeave: () => setActive(null),
    onFocus: () => setActive(bet.id),
    onBlur: () => setActive(null),
  });

  return (
    <div className="felt rounded-xl p-3">
      <div className="overflow-x-auto pb-2">
        <div className="relative mx-auto select-none" style={{ width: GRID_WIDTH * W, height: GRID_HEIGHT * H }}>
          {STRAIGHTS.map((bet) => {
            const n = bet.numbers[0];
            return (
              <button key={bet.id} {...handlers(bet)} className={`absolute border border-white/80 text-xl font-bold ${winner === n ? "win-cell z-[1]" : ""}`}
                style={{ ...box(numberRect(n)), background: BG[colorOf(n)] }}>
                {n}
                {lit.has(n) && <span className="pointer-events-none absolute inset-0 bg-white/30" />}
              </button>
            );
          })}
          {OUTSIDE_BETS.map((bet) => (
            <button key={bet.id} {...handlers(bet)} className={`absolute border border-white/80 text-sm font-bold tracking-wide hover:bg-white/15 ${active === bet.id ? "bg-white/15" : ""}`}
              style={box(outsideRect(bet)!)}>
              {bet.type === "color" ? (
                <span className="mx-auto block h-6 w-10 border border-white/70"
                  style={{ background: bet.id === "color:red" ? BG.red : BG.black, clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" }} />
              ) : (
                OUTSIDE_TEXT[bet.id]
              )}
            </button>
          ))}
          {LINE_BETS.map((bet) => (
            <button key={bet.id} {...handlers(bet)} className="absolute z-10 rounded-sm hover:bg-yellow-200/60 focus-visible:bg-yellow-200/60" style={zone(bet)} />
          ))}
          {Object.entries(bets).map(([id, value]) => {
            const p = chipPoint(getBet(id));
            return (
              <span key={id} className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2" style={{ left: p.x * W, top: p.y * H }}>
                <Chip value={value} size={32} />
              </span>
            );
          })}
        </div>
      </div>
      <p className="h-5 text-center text-sm text-yellow-100" aria-live="polite">
        {activeBet ? `${activeBet.label} ／ ${PAYOUT[activeBet.type]}倍` : ""}
      </p>
    </div>
  );
}
