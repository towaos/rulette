import Chip from "./Chip";
import { DENOMINATIONS, type Denomination } from "@/lib/roulette/constants";

type Props = { selected: Denomination; onSelect: (d: Denomination) => void };

export default function ChipSelector({ selected, onSelect }: Props) {
  return (
    <div className="flex justify-center gap-2" role="group" aria-label="チップの額面">
      {DENOMINATIONS.map((d) => (
        <button key={d} type="button" aria-label={`${d}チップ`} aria-pressed={selected === d} onClick={() => onSelect(d)}
          className={`rounded-full p-0.5 ring-2 transition ${selected === d ? "-translate-y-1 ring-yellow-300" : "ring-transparent"}`}>
          <Chip value={d} size={44} />
        </button>
      ))}
    </div>
  );
}
