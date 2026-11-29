import { Check, Image as ImageIcon, Link2, Star, Trash2, X } from "lucide-react";
import {
  formatClipboardTime,
  type ClipboardCategory,
} from "../../../services/native/clipboardService";
import { useClipboardStore } from "../../../stores/useClipboardStore";

const CATEGORIES: readonly ClipboardCategory[] = [
  "All",
  "Starred",
  "Text",
  "Links",
  "Colors",
  "Images",
];

export function ClipboardView() {
  const category = useClipboardStore((s) => s.category);
  const items = useClipboardStore((s) => s.items);
  const copiedId = useClipboardStore((s) => s.copiedId);
  const setCategory = useClipboardStore((s) => s.setCategory);
  const copyItem = useClipboardStore((s) => s.copyItem);
  const toggleStar = useClipboardStore((s) => s.toggleStar);
  const deleteItem = useClipboardStore((s) => s.deleteItem);
  const clearHistory = useClipboardStore((s) => s.clearHistory);

  const filtered = items.filter((item) => {
    if (category === "All") return true;
    if (category === "Starred") return item.starred;
    return item.kind === category;
  });

  return (
    <div
      data-testid="clipboard-view"
      className="flex h-full w-full flex-col justify-between gap-2.5 pr-1"
    >
      {/* Category Tabs + Clear Button */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 overflow-x-auto" data-horizontal-scroll="true">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                aria-pressed={active}
                aria-label={cat}
                className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                  active
                    ? "bg-white text-black"
                    : "bg-transparent text-[#8E8E93] hover:text-white"
                }`}
              >
                {cat === "Starred" ? (
                  <Star className="h-3 w-3 text-[#F5B700]" fill="#F5B700" />
                ) : (
                  cat
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void clearHistory()}
          aria-label="Clear clipboard history"
          title="Clear unpinned clipboard history"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition-colors hover:bg-white/10 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Horizontal Scrollable Strip of Live Cards */}
      <div
        data-horizontal-scroll="true"
        className="flex flex-1 items-stretch gap-2.5 overflow-x-auto pb-0.5"
      >
        {filtered.length === 0 ? (
          <div
            data-testid="clipboard-empty-state"
            className="flex w-full items-center justify-center rounded-2xl border border-dashed border-white/10 text-[11px] text-[#6E6E73]"
          >
            No clipboard items in {category}
          </div>
        ) : (
          filtered.map((item) => {
            const isCopied = copiedId === item.id;
            const timeLabel = formatClipboardTime(item.created_at_ms);

            const cardActions = (
              <div className="flex items-center justify-end gap-1">
                {isCopied && (
                  <span
                    data-testid={`clipboard-copied-${item.id}`}
                    className="flex items-center gap-0.5 rounded-full bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-[#F58220]"
                  >
                    <Check className="h-2.5 w-2.5" />
                    Copied
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleStar(item.id);
                  }}
                  aria-label={`Toggle star for ${item.title}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-[#F5B700] transition-transform hover:scale-105"
                >
                  <Star className="h-2.5 w-2.5" fill={item.starred ? "#F5B700" : "none"} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void deleteItem(item.id);
                  }}
                  aria-label={`Delete ${item.title}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-white/75 transition-colors hover:bg-black/80 hover:text-white"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            );

            if (item.kind === "Colors" && item.hex) {
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`clipboard-card-${item.id}`}
                  onClick={() => void copyItem(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void copyItem(item.id);
                    }
                  }}
                  className="relative flex w-[124px] shrink-0 cursor-pointer flex-col justify-between rounded-2xl p-2.5 shadow-inner transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: item.hex }}
                >
                  {cardActions}
                  <div className="leading-tight">
                    <p className="font-mono text-[11px] font-bold text-black/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.25)]">
                      {item.hex}
                    </p>
                    <p className="text-[9px] font-medium text-black/70">{timeLabel}</p>
                  </div>
                </div>
              );
            }

            if (item.kind === "Links") {
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`clipboard-card-${item.id}`}
                  onClick={() => void copyItem(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void copyItem(item.id);
                    }
                  }}
                  className="flex w-[128px] shrink-0 cursor-pointer flex-col justify-between rounded-2xl bg-gradient-to-br from-[#52461D] via-[#2B2616] to-[#161618] p-2.5 transition-transform active:scale-[0.98]"
                >
                  <div className="flex items-start justify-between gap-1">
                    <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F58220]" />
                    {cardActions}
                  </div>
                  <div className="leading-tight">
                    <p className="truncate text-[11px] font-semibold text-white">{item.title}</p>
                    <p className="truncate text-[10px] text-white/80">{item.preview}</p>
                    <p className="text-[9px] text-[#A1A1A6]">{timeLabel}</p>
                  </div>
                </div>
              );
            }

            if (item.kind === "Images") {
              return (
                <div
                  key={item.id}
                  data-testid={`clipboard-card-${item.id}`}
                  className="relative flex w-[128px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl bg-[#161618] p-2.5"
                >
                  {item.thumbnail_data_url && (
                    <img
                      src={item.thumbnail_data_url}
                      alt={item.preview}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-between">
                    <ImageIcon className="h-3.5 w-3.5 text-white/85" />
                    {cardActions}
                  </div>
                  <div className="relative z-10 rounded-lg bg-black/55 px-1.5 py-0.5 leading-tight backdrop-blur-xs">
                    <p className="text-[11px] font-semibold text-white">{item.preview}</p>
                    <p className="text-[9px] text-[#A1A1A6]">{timeLabel}</p>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                data-testid={`clipboard-card-${item.id}`}
                onClick={() => void copyItem(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void copyItem(item.id);
                  }
                }}
                className="flex w-[128px] shrink-0 cursor-pointer flex-col justify-between rounded-2xl bg-[#161618] p-2.5 transition-transform active:scale-[0.98]"
              >
                {cardActions}
                <p className="line-clamp-3 text-[11px] leading-snug text-white/95">
                  {item.preview}
                </p>
                <div className="leading-tight">
                  <p className="text-[9px] font-medium text-[#8E8E93]">{item.meta}</p>
                  <p className="text-[9px] text-[#6E6E73]">{timeLabel}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
