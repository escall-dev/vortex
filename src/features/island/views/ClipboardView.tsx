import { Link2, Star, Trash2 } from "lucide-react";
import {
  useWidgetsStore,
  type ClipboardCategory,
} from "../../../stores/useWidgetsStore";

const CATEGORIES: readonly ClipboardCategory[] = [
  "All",
  "Starred",
  "Text",
  "Links",
  "Colors",
  "Images",
];

export function ClipboardView() {
  const category = useWidgetsStore((s) => s.clipboardCategory);
  const items = useWidgetsStore((s) => s.clipboardItems);
  const setCategory = useWidgetsStore((s) => s.setClipboardCategory);
  const toggleStar = useWidgetsStore((s) => s.toggleStarClipboardItem);
  const clearClipboard = useWidgetsStore((s) => s.clearClipboard);

  const filtered = items.filter((item) => {
    if (category === "All") return true;
    if (category === "Starred") return item.starred;
    return item.type === category;
  });

  return (
    <div className="flex h-full w-full flex-col justify-between gap-2.5 pr-1">
      {/* Category Tabs + Trash Clear Button */}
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
          onClick={clearClipboard}
          aria-label="Clear clipboard history"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition-colors hover:bg-white/10 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Horizontal Scrollable Strip of Cards */}
      <div
        data-horizontal-scroll="true"
        className="flex flex-1 items-stretch gap-2.5 overflow-x-auto pb-0.5"
      >
        {filtered.length === 0 ? (
          <div className="flex w-full items-center justify-center rounded-2xl border border-dashed border-white/10 text-[11px] text-[#6E6E73]">
            No clipboard items in {category}
          </div>
        ) : (
          filtered.map((item) => {
            if (item.type === "Colors" && item.hex) {
              return (
                <div
                  key={item.id}
                  className="relative flex w-[124px] shrink-0 flex-col justify-between rounded-2xl p-2.5 shadow-inner"
                  style={{ backgroundColor: item.hex }}
                >
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => toggleStar(item.id)}
                      aria-label={`Toggle star for ${item.title}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-[#F5B700] transition-transform hover:scale-105"
                    >
                      <Star
                        className="h-3 w-3"
                        fill={item.starred ? "#F5B700" : "none"}
                      />
                    </button>
                  </div>
                  <div className="leading-tight">
                    <p className="font-mono text-[11px] font-bold text-black/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.25)]">
                      {item.hex}
                    </p>
                    <p className="text-[9px] font-medium text-black/70">
                      {item.timestamp}
                    </p>
                  </div>
                </div>
              );
            }

            if (item.type === "Links") {
              return (
                <div
                  key={item.id}
                  className="flex w-[124px] shrink-0 flex-col justify-between rounded-2xl bg-gradient-to-br from-[#52461D] via-[#2B2616] to-[#161618] p-2.5"
                >
                  <div>
                    <Link2 className="h-3.5 w-3.5 text-white/85" />
                    <p className="mt-1.5 truncate text-[11px] font-semibold text-white">
                      {item.title}
                    </p>
                  </div>
                  <div className="leading-tight">
                    <p className="truncate text-[10px] font-medium text-white/90">
                      {item.preview}
                    </p>
                    <p className="text-[9px] text-[#A1A1A6]">{item.timestamp}</p>
                  </div>
                </div>
              );
            }

            if (item.type === "Images") {
              return (
                <div
                  key={item.id}
                  className="flex w-[124px] shrink-0 flex-col justify-end rounded-2xl bg-gradient-to-tr from-[#18181B] via-[#3F3F46] to-[#09090B] p-2.5"
                >
                  <p className="text-[11px] font-semibold text-white">{item.preview}</p>
                  <p className="text-[9px] text-[#A1A1A6]">{item.timestamp}</p>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className="flex w-[124px] shrink-0 flex-col justify-between rounded-2xl bg-[#1C1C1E] p-2.5"
              >
                <p className="line-clamp-3 text-[11px] leading-snug text-white/95">
                  {item.preview}
                </p>
                <div className="leading-tight">
                  <p className="text-[9px] font-medium text-[#8E8E93]">{item.meta}</p>
                  <p className="text-[9px] text-[#6E6E73]">{item.timestamp}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
