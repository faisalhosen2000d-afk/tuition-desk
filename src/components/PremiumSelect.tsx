import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: number | string;
  label: string;
}

interface PremiumSelectProps {
  value: number | string;
  options: SelectOption[];
  onChange: (val: any) => void;
  compact?: boolean;
  align?: "left" | "right";
}

export function PremiumSelect({
  value,
  options,
  onChange,
  compact = false,
  align = "left",
}: PremiumSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => String(o.value) === String(value)) || options[0];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) {
      const activeEl = listRef.current.querySelector("[data-selected='true']") as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-1.5 rounded-xl border transition-all duration-150 cursor-pointer ${
          compact
            ? "px-2 py-1.5 text-xs font-extrabold bg-[var(--bg-subtle)]/70 border-[var(--border-card)]"
            : "px-2.5 py-2 text-sm font-extrabold bg-[var(--bg-card)] border-[var(--border-card)]"
        } ${
          open
            ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/20"
            : "hover:border-[var(--accent)]/60"
        }`}
      >
        <span className="truncate text-[var(--text-main)]">{selectedOption?.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--accent)] shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          ref={listRef}
          className={`animate-dropdown-pop absolute ${
            align === "right" ? "right-0" : "left-0"
          } bottom-full mb-1.5 z-[60] w-full min-w-[5.25rem] max-h-48 overflow-y-auto no-scrollbar rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl p-1 space-y-0.5 ring-1 ring-black/5 dark:ring-white/10`}
        >
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                data-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[var(--accent)] text-white shadow-xs"
                    : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <span>{opt.label}</span>
                {isSelected && <Check className="w-3 h-3 shrink-0" strokeWidth={2.8} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}