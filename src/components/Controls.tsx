type Props = {
  canUndo: boolean;
  canClear: boolean;
  canRebet: boolean;
  canSpin: boolean;
  onUndo: () => void;
  onClear: () => void;
  onRebet: () => void;
  onSpin: () => void;
};

const SUB = "rounded-md border border-yellow-600 bg-black/40 px-2 py-2 text-sm whitespace-nowrap sm:px-3 disabled:opacity-40";

export default function Controls(p: Props) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
      <button type="button" className={SUB} disabled={!p.canUndo} onClick={p.onUndo}>取り消し</button>
      <button type="button" className={SUB} disabled={!p.canClear} onClick={p.onClear}>全部クリア</button>
      <button type="button" className={SUB} disabled={!p.canRebet} onClick={p.onRebet}>リベット</button>
      <button type="button" disabled={!p.canSpin} onClick={p.onSpin}
        className="rounded-md bg-gradient-to-b from-yellow-300 to-yellow-600 px-5 py-2 font-bold whitespace-nowrap sm:px-8 text-black disabled:opacity-40">
        スピン
      </button>
    </div>
  );
}
