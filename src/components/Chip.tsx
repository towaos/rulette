import { DENOMINATIONS, type Denomination } from "@/lib/roulette/constants";

const STYLE: Record<Denomination, { body: string; text: string; stripe: string }> = {
  1: { body: "#f2f2ee", text: "#111", stripe: "#2b4c7e" },
  5: { body: "#c1272d", text: "#fff", stripe: "#fff" },
  25: { body: "#1e8e4a", text: "#fff", stripe: "#fff" },
  100: { body: "#1b1b1b", text: "#fff", stripe: "#fff" },
  500: { body: "#6b2d8c", text: "#fff", stripe: "#fff" },
};

const short = (v: number) => (v < 1000 ? String(v) : `${Math.floor(v / 100) / 10}K`);

/** value 以下で最大の額面の色で描く */
export default function Chip({ value, size }: { value: number; size: number }) {
  const denom = [...DENOMINATIONS].reverse().find((d) => d <= value) ?? 1;
  const { body, text, stripe } = STYLE[denom];
  const label = short(value);
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.7)]">
      <circle cx="20" cy="20" r="19" fill={body} stroke="#fff" strokeWidth="1" />
      {/* 外周の縞: 半径16の円周を12分割 */}
      <circle cx="20" cy="20" r="16" fill="none" stroke={stripe} strokeWidth="5" strokeDasharray="4.19 4.19" />
      <circle cx="20" cy="20" r="12.5" fill={body} stroke={stripe} strokeWidth="0.8" strokeDasharray="2 1.5" />
      <text x="20" y="20" dy="0.35em" textAnchor="middle" fontSize={label.length > 3 ? 8.5 : 11} fontWeight="700" fill={text}>
        {label}
      </text>
    </svg>
  );
}
