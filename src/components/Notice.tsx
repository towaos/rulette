import type { NoticeState } from "./usePurchaseReturn";

const TONE = { info: "bg-sky-900 border-sky-400", success: "bg-emerald-800 border-yellow-300", error: "bg-red-900 border-red-400" };

type Props = { notice: NoticeState; onRetry: () => void; onClose: () => void };

export default function Notice({ notice, onRetry, onClose }: Props) {
  return (
    <div role="status" className={`mb-3 flex items-center gap-3 rounded-md border px-4 py-2 ${TONE[notice.tone]}`}>
      <p className="flex-1">{notice.text}</p>
      {notice.retry && (
        <button type="button" onClick={onRetry} className="rounded border border-white/70 px-3 py-1 text-sm">再試行</button>
      )}
      <button type="button" aria-label="通知を閉じる" onClick={onClose} className="px-2">×</button>
    </div>
  );
}
