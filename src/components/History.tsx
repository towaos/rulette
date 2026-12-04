import { COLOR_NAME, colorOf } from "@/lib/roulette/constants";

const BG = { red: "bg-[#b3121b]", black: "bg-[#141414]", green: "bg-[#0f8a45]" };

export default function History({ history }: { history: readonly number[] }) {
  return (
    <section>
      <h2 className="mb-1 text-sm text-yellow-100">当選番号の履歴（新しい順・直近20回）</h2>
      {history.length === 0 ? (
        <p className="text-sm text-white/60">まだありません</p>
      ) : (
        <ol className="flex flex-wrap gap-1">
          {history.map((n, i) => (
            <li key={i} aria-label={`${COLOR_NAME[colorOf(n)]} ${n}`}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${BG[colorOf(n)]} ${i === 0 ? "ring-2 ring-yellow-300" : "ring-1 ring-white/30"}`}>
              {n}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
