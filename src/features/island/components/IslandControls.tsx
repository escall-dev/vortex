import { ChevronUp, Pin, PinOff } from "lucide-react";

interface IslandControlsProps {
  isPinned: boolean;
  onTogglePin: () => void;
  onCollapse: () => void;
}

export function IslandControls({
  isPinned,
  onTogglePin,
  onCollapse,
}: IslandControlsProps) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={onTogglePin}
        aria-label={isPinned ? "Unpin island" : "Pin island"}
        title={isPinned ? "Unpin island" : "Pin island"}
        className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
          isPinned
            ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.35)]"
            : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-blue-400/40 hover:bg-blue-500/15 hover:text-cyan-200"
        }`}
      >
        {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={onCollapse}
        aria-label="Collapse island"
        title="Collapse (Esc)"
        className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:border-blue-400/40 hover:bg-blue-500/15 hover:text-slate-100"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
