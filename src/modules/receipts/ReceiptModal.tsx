import { X, MessageCircle, RotateCcw, FileCheck2, CalendarDays } from "lucide-react";
import { StudentCycle } from "../../core/db";

const u = (s: string) => JSON.parse(`"${s}"`);

interface Props {
  student: StudentCycle;
  onClose: () => void;
  onResetCycle: (id: string) => void;
}

export function ReceiptModal({ student, onClose, onResetCycle }: Props) {
  const today = new Date().toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });

  const formatBnDate = (iso: string) => {
    try {
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString("bn-BD", { day: "numeric", month: "short" });
    } catch {
      return iso;
    }
  };

  const presentDates = (student.classDates || [])
    .filter((d) => d.status === "PRESENT")
    .map((d) => formatBnDate(d.date));

  const datesLine =
    presentDates.length > 0
      ? `\n${u("\\u09aa\\u09dc\\u09be\\u09a8\\u09cb\\u09b0 \\u09a4\\u09be\\u09b0\\u09bf\\u0996\\u09b8\\u09ae\\u09c2\\u09b9:")} ${presentDates.join(", ")}`
      : "";

  const receiptText = `*${u("\\u099f\\u09bf\\u0989\\u09b6\\u09a8\\u09bf \\u09ae\\u09be\\u09b8\\u09bf\\u0995 \\u09b9\\u09bf\\u09b8\\u09be\\u09ac \\u0993 \\u09b0\\u09bf\\u09b8\\u09bf\\u099f")}*
${u("\\u09a4\\u09be\\u09b0\\u09bf\\u0996:")} ${today}
${u("\\u09b8\\u09cd\\u099f\\u09c1\\u09a1\\u09c7\\u09a8\\u09cd\\u099f:")} ${student.name} (${student.classLevel})
${u("\\u09b8\\u09ae\\u09cd\\u09aa\\u09a8\\u09cd\\u09a8 \\u0995\\u09cd\\u09b2\\u09be\\u09b8:")} ${student.completedDays} / ${student.targetDays} ${u("\\u09a6\\u09bf\\u09a8")}${datesLine}
${u("\\u09ae\\u09be\\u09b8\\u09bf\\u0995 \\u09b8\\u09ae\\u09cd\\u09ae\\u09be\\u09a8\\u09c0:")} ${u("\\u09f3")}${student.monthlyFee}

${u("\\u09a7\\u09a8\\u09cd\\u09af\\u09ac\\u09be\\u09a6\\u0964")}`;

  const cleanPhone = (student.guardianPhone || "").replace(/[^0-9]/g, "");
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(receiptText)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(receiptText)}`;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
      <div className="bg-[var(--bg-card)] border border-[var(--border-card)] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-w-md w-full max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-card)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[var(--accent)]" /> {u("\\u09a1\\u09bf\\u099c\\u09bf\\u099f\\u09be\\u09b2 \\u09b0\\u09bf\\u09b8\\u09bf\\u099f")}
          </h3>
          <button onClick={onClose} className="p-1 text-[var(--muted)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="my-4 p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-[var(--muted)]">{u("\\u09b8\\u09cd\\u099f\\u09c1\\u09a1\\u09c7\\u09a8\\u09cd\\u099f:")}</span>
            <span className="font-bold">{student.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--muted)]">{u("\\u0995\\u09cd\\u09b2\\u09be\\u09b8:")}</span>
            <span>{student.classLevel}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--muted)]">{u("\\u09ae\\u09cb\\u099f \\u0995\\u09cd\\u09b2\\u09be\\u09b8 \\u09b8\\u09ae\\u09cd\\u09aa\\u09a8\\u09cd\\u09a8:")}</span>
            <span className="font-bold text-[var(--accent)]">
              {student.completedDays} / {student.targetDays} {u("\\u09a6\\u09bf\\u09a8")}
            </span>
          </div>

          {presentDates.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-card)]">
              <p className="text-xs text-[var(--muted)] flex items-center gap-1 mb-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-[var(--accent)]" />{" "}
                {u("\\u09aa\\u09dc\\u09be\\u09a8\\u09cb\\u09b0 \\u09a4\\u09be\\u09b0\\u09bf\\u0996\\u09b8\\u09ae\\u09c2\\u09b9 (\\u0985\\u099f\\u09cb \\u09b0\\u09c7\\u0995\\u09b0\\u09cd\\u09a1):")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {presentDates.map((dt) => (
                  <span
                    key={dt}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--accent)] text-white shadow-xs"
                  >
                    {dt}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between pt-2 border-t border-[var(--border-card)]">
            <span className="text-[var(--muted)]">{u("\\u09ae\\u09cb\\u099f \\u09aa\\u09cd\\u09b0\\u09a6\\u09c7\\u09df \\u09ac\\u09c7\\u09a4\\u09a8:")}</span>
            <span className="text-base font-bold">{u("\\u09f3")}{student.monthlyFee}</span>
          </div>
        </div>

        <div className="space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-white text-sm font-semibold transition"
          >
            <MessageCircle className="w-4 h-4" /> {u("\\u09b0\\u09bf\\u09b8\\u09bf\\u099f\\u099f\\u09bf WhatsApp-\\u098f \\u09aa\\u09be\\u09a0\\u09be\\u09a8")}
          </a>

          <button
            onClick={() => {
              onResetCycle(student.id);
              onClose();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-sm font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> {u("\\u09ac\\u09c7\\u09a4\\u09a8 \\u09aa\\u09c7\\u09df\\u09c7\\u099b\\u09bf \\u2014 \\u09a8\\u09a4\\u09c1\\u09a8 \\u09ae\\u09be\\u09b8 \\u09b6\\u09c1\\u09b0\\u09c1 \\u0995\\u09b0\\u09c1\\u09a8")} (0/{student.targetDays})
          </button>
        </div>
      </div>
    </div>
  );
}
