import { ChevronUp, Pin, PinOff, X } from "lucide-react";

interface IslandControlsProps {
  isPinned: boolean;
  onTogglePin: () => void;
  onCollapse: () => void;
  onClose?: () => void;
}

export function IslandControls({
  isPinned,
  onTogglePin,
  onCollapse,
  onClose,
}: IslandControlsProps) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onTogglePin}
        aria-label={isPinned ? "Unpin island" : "Pin island"}
        title={isPinned ? "Unpin island" : "Pin island"}
        className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
          isPinned
            ? "bg-[#3A2210] text-[#F58220]"
            : "bg-white/[0.06] text-[#8E8E93] hover:bg-white/15 hover:text-white"
        }`}
      >
        {isPinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
      </button>
      <button
        type="button"
        onClick={onCollapse}
        aria-label="Collapse island"
        title="Collapse (Esc)"
        className="flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.06] text-[#8E8E93] transition-colors hover:bg-white/15 hover:text-white"
      >
        <ChevronUp className="h-3 w-3" />
      </button>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close island to tray"
          title="Close to tray"
          className="flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.06] text-[#8E8E93] transition-colors hover:bg-[#FF453A]/20 hover:text-[#FF453A]"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
