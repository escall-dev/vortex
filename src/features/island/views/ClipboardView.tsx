import { Image as ImageIcon, Link2, Palette, Star, Trash2, Type } from "lucide-react";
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
    <div className="flex h-full w-full flex-col justify-between gap-2 pr-1">
      {/* Category Tabs + Clear Button */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 overflow-x-auto" data-horizontal-scroll="true">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-medium transition-colors ${
                category === cat
                  ? "bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/40"
                  : "bg-white/[0.04] text-slate-400 hover:text-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={clearClipboard}
          aria-label="Clear clipboard history"
          className="flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9px] font-medium text-slate-300 hover:border-rose-400/40 hover:text-rose-200"
        >
          <Trash2 className="h-2.5 w-2.5" />
          Clear
        </button>
      </div>

      {/* Horizontal Scrollable Strip of Cards */}
      <div
        data-horizontal-scroll="true"
        className="flex flex-1 items-stretch gap-2 overflow-x-auto pb-1"
      >
        {filtered.length === 0 ? (
          <div className="flex w-full items-center justify-center rounded-xl border border-dashed border-white/10 text-[11px] text-slate-500">
            No clipboard items in {category}
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="flex w-[142px] shrink-0 flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[9px] font-semibold text-cyan-300">
                  {item.type === "Text" && <Type className="h-3 w-3" />}
                  {item.type === "Links" && <Link2 className="h-3 w-3" />}
                  {item.type === "Colors" && <Palette className="h-3 w-3" />}
                  {item.type === "Images" && <ImageIcon className="h-3 w-3" />}
                  {item.type}
                </span>
                <button
                  type="button"
                  onClick={() => toggleStar(item.id)}
                  aria-label={`Toggle star for ${item.title}`}
                  className={item.starred ? "text-amber-300" : "text-slate-500 hover:text-slate-300"}
                >
                  <Star className="h-3 w-3" fill={item.starred ? "currentColor" : "none"} />
                </button>
              </div>

              {item.type === "Colors" && item.hex ? (
                <div className="my-1 flex items-center gap-2">
                  <span
                    className="h-6 w-6 shrink-0 rounded-md border border-white/20"
                    style={{ backgroundColor: item.hex }}
                  />
                  <span className="truncate font-mono text-[11px] font-semibold text-white">
                    {item.hex}
                  </span>
                </div>
              ) : (
                <div className="my-1">
                  <p className="truncate text-[11px] font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="line-clamp-2 text-[9px] leading-snug text-slate-400">
                    {item.preview}
                  </p>
                </div>
              )}

              <span className="truncate text-[9px] text-slate-500">{item.meta}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
