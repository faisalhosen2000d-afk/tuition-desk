import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { getTodayStr } from "../core/db";

const u = (s: string) => JSON.parse(`"${s}"`);

const MONTHS_BN = [
  "\u099c\u09be\u09a8\u09c1\u09df\u09be\u09b0\u09bf",
  "\u09ab\u09c7\u09ac\u09cd\u09b0\u09c1\u09df\u09be\u09b0\u09bf",
  "\u09ae\u09be\u09b0\u09cd\u099a",
  "\u098f\u09aa\u09cd\u09b0\u09bf\u09b2",
  "\u09ae\u09c7",
  "\u099c\u09c1\u09a8",
  "\u099c\u09c1\u09b2\u09be\u0987",
  "\u0986\u0997\u09b8\u09cd\u099f",
  "\u09b8\u09c7\u09aa\u09cd\u099f\u09c7\u09ae\u09cd\u09ac\u09b0",
  "\u0985\u0995\u09cd\u099f\u09cb\u09ac\u09b0",
  "\u09a8\u09ad\u09c7\u09ae\u09cd\u09ac\u09b0",
  "\u09a1\u09bf\u09b8\u09c7\u09ae\u09cd\u09ac\u09b0",
];

const WEEKDAYS_BN = [
  "\u09b0\u09ac\u09bf",
  "\u09b8\u09cb\u09ae",
  "\u09ae\u0999\u09cd\u0997\u09b2",
  "\u09ac\u09c1\u09a7",
  "\u09ac\u09c3\u09b9",
  "\u09b6\u09c1\u0995\u09cd\u09b0",
  "\u09b6\u09a8\u09bf",
];

interface PremiumDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
}

export function PremiumDatePicker({ value, onChange }: PremiumDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : getTodayStr();
  const [selY, selM, selD] = safeDate.split("-").map(Number);

  const [viewYear, setViewYear] = useState<number>(selY);
  const [viewMonth, setViewMonth] = useState<number>(selM - 1); // 0-indexed

  useEffect(() => {
    setViewYear(selY);
    setViewMonth(selM - 1);
  }, [selY, selM]);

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

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const formattedLabel = `${String(selD).padStart(2, "0")} ${MONTHS_BN[selM - 1] || ""}, ${selY}`;
  const todayStr = getTodayStr();

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-extrabold bg-[var(--bg-subtle)] text-[var(--text-main)] transition-all cursor-pointer ${
          open
            ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/20"
            : "border-[var(--border-card)] hover:border-[var(--accent)]/60"
        }`}
      >
        <span className="truncate">{formattedLabel}</span>
        <CalendarIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
      </button>

      {open && (
        <div className="animate-dropdown-pop absolute right-0 sm:left-0 top-full mt-1.5 z-[75] w-68 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl p-3 space-y-2.5 ring-1 ring-black/10 dark:ring-white/15">
          {/* Month & Year Navigation */}
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-main)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-xs font-extrabold text-[var(--text-main)]">
              {MONTHS_BN[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-main)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS_BN.map((w) => (
              <div key={w} className="text-[10px] font-bold text-[var(--text-muted)] py-0.5">
                {w}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((day, i) => {
              if (!day) return <div key={`empty_${i}`} className="h-7" />;
              const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const isSelected = iso === safeDate;
              const isToday = iso === todayStr;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`h-7 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent)] text-white shadow-xs"
                      : isToday
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40"
                      : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Quick Today Footer */}
          <div className="pt-1.5 border-t border-[var(--border-card)] flex justify-between items-center">
            <span className="text-[10px] font-semibold text-[var(--text-muted)]">{safeDate}</span>
            <button
              type="button"
              onClick={() => {
                onChange(todayStr);
                setOpen(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-extrabold cursor-pointer"
            >
              {u("\u0986\u099c\u0995\u09c7\u09b0 \u09a4\u09be\u09b0\u09bf\u0996")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}