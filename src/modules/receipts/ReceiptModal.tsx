import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import {
  X,
  RotateCcw,
  FileCheck2,
  CheckCircle2,
  History,
  Receipt,
  Trash2,
  Pencil,
  Clock,
  GraduationCap,
  Phone,
  MapPin,
  FileDown,
  Copy,
  Check,
  MessageCircle,
  Sparkles,
  Loader2,
} from "lucide-react";
import {
  StudentCycle,
  CycleHistoryRecord,
  TeacherProfile,
  PaymentProvider,
  getTeacherPaymentAccounts,
  getTodayStr,
  getWeekdayLabels,
} from "../../core/db";
import {
  fetchStudentCycleHistory,
  deleteCycleHistoryRecord,
  markCycleHistoryPaid,
} from "../../core/supabase";
import { generateReceiptPdfBlob } from "./receiptPdf";

const u = (s: string) => JSON.parse(`"${s}"`);

const BADGE_COLORS: Record<PaymentProvider, string> = {
  bKash: "bg-[#E2136E]",
  Nagad: "bg-[#F6921E]",
  Rocket: "bg-[#8C3494]",
  Upay: "bg-[#0066B3]",
};

interface Props {
  teacherId: string;
  teacherProfile: TeacherProfile;
  student: StudentCycle;
  onClose: () => void;
  onMarkPaid: (id: string) => void;
  onUndoPaid: (id: string) => void;
  onResetCycle: (id: string) => void;
  onDuesChanged: () => void;
  onDeleteLogEntry?: (studentId: string, date: string) => void;
  onEditLogEntry?: (studentId: string, oldDate: string, newDate: string, newTime?: string) => void;
}

interface PreparedReceipt {
  key: string;
  pdfBlob: Blob;
  pngBlob: Blob | null;
  fileName: string;
}

export function ReceiptModal({
  teacherId,
  teacherProfile,
  student,
  onClose,
  onResetCycle,
  onDuesChanged,
  onDeleteLogEntry,
  onEditLogEntry,
}: Props) {
  const [tab, setTab] = useState<"current" | "history">("current");
  const [history, setHistory] = useState<CycleHistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [prepared, setPrepared] = useState<PreparedReceipt | null>(null);
  const [preparingKey, setPreparingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>("");
  const [sentCurrent, setSentCurrent] = useState<boolean>(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [editDateVal, setEditDateVal] = useState<string>("");
  const [editTimeVal, setEditTimeVal] = useState<string>("");

  const isAndroidDevice = /Android/i.test(navigator.userAgent);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    fetchStudentCycleHistory(teacherId, student.id).then((list) => {
      if (active) {
        setHistory(list);
        setLoadingHistory(false);
      }
    });
    return () => {
      active = false;
    };
  }, [teacherId, student.id, student.currentCycle]);

  useEffect(() => {
    setPrepared(null);
    setCopiedKey("");
    setSentCurrent(false);
  }, [student.paymentStatus, student.completedDays, student.currentCycle]);

  const handleConfirmHistoryPaid = async (item: CycleHistoryRecord) => {
    const updated = await markCycleHistoryPaid(
      teacherId,
      student.id,
      item.id,
      item.cycleNumber
    );
    setHistory(updated);
    setPrepared(null);
    onDuesChanged();
  };

  const handleDeleteHistory = async (item: CycleHistoryRecord) => {
    const updated = await deleteCycleHistoryRecord(
      teacherId,
      student.id,
      item.id,
      item.cycleNumber
    );
    setHistory(updated);
    onDuesChanged();
  };

  const formatEnDate = (iso: string) => {
    try {
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return iso;
    }
  };

  const formatClassLabel = (lvl: string) =>
    /^\d+$/.test((lvl || "").trim()) ? `Class ${lvl.trim()}` : lvl;

  const formatDateRange = (
    dates: { date: string }[],
    fallbackStart?: string,
    fallbackEnd?: string
  ) => {
    const sorted = [...dates].map((d) => d.date).sort();
    const s = sorted[0] || fallbackStart || getTodayStr();
    const e = sorted[sorted.length - 1] || fallbackEnd || s;
    const sEn = formatEnDate(s);
    const eEn = formatEnDate(e);
    return s === e ? sEn : `${sEn} – ${eEn}`;
  };

  const formatPaidDateTime = (iso?: string) => {
    if (!iso) return { dateStr: "", timeStr: "" };
    try {
      const dt = new Date(iso);
      const dateStr = dt.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const timeStr = dt.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
      return { dateStr, timeStr };
    } catch {
      return { dateStr: "", timeStr: "" };
    }
  };

  const paymentAccounts = getTeacherPaymentAccounts(teacherProfile);

  const ratePerDay =
    student.targetDays > 0
      ? Math.round((student.monthlyFee / student.targetDays) * 100) / 100
      : 0;

  const earnedSoFar = Math.round(student.completedDays * ratePerDay * 100) / 100;
  const isPaid = student.paymentStatus === "PAID";
  const isCycleComplete = student.completedDays >= student.targetDays;
  const paidInfo = formatPaidDateTime(student.paidAt);
  const sortedClassDates = [...(student.classDates || [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const currentRange = formatDateRange(sortedClassDates);

  const handlePrepareCard = async (
    key: string,
    opts: {
      rangeLabel: string;
      completedDays: number;
      targetDays: number;
      monthlyFee: number;
      ratePerDay: number;
      status: "PENDING" | "PAID";
      paidAt?: string;
      dates: { date: string; time?: string; status: "PRESENT" | "ABSENT" }[];
    }
  ) => {
    if (preparingKey) return;
    setPreparingKey(key);
    await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 60)));
    try {
      const pDt = formatPaidDateTime(opts.paidAt);
      const { blob, pngBlob, fileName } = await generateReceiptPdfBlob({
        teacher: teacherProfile,
        student,
        rangeLabel: opts.rangeLabel,
        completedDays: opts.completedDays,
        targetDays: opts.targetDays,
        monthlyFee: opts.monthlyFee,
        ratePerDay: opts.ratePerDay,
        status: opts.status,
        paidDateTime: pDt.dateStr ? `${pDt.dateStr}, ${pDt.timeStr}` : undefined,
        dates: opts.dates,
        formatEnDate,
      });
      setPrepared({ key, pdfBlob: blob, pngBlob, fileName });
      setCopiedKey("");
    } finally {
      setPreparingKey(null);
    }
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

  const handleCopyCard = async (item: PreparedReceipt) => {
    if (copiedKey === item.key) return;
    setCopiedKey(item.key);
    try {
      if (item.pngBlob && navigator.clipboard && "write" in navigator.clipboard) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": item.pngBlob })]);
        return;
      }
    } catch {}
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(
          `${teacherProfile.name} - ${student.name} (${currentRange}) | Total: Tk ${student.monthlyFee}`
        );
      }
    } catch {}
  };

  const handleOpenWhatsApp = async (markCurrentSent = false) => {
    if (markCurrentSent) setSentCurrent(true);
    const digits = (student.guardianPhone || "").replace(/[^0-9]/g, "");
    const formattedPhone =
      digits.length === 11 && digits.startsWith("01")
        ? `88${digits}`
        : digits.length === 10 && digits.startsWith("1")
        ? `880${digits}`
        : digits;

    const targetUrl = isAndroidDevice
      ? formattedPhone
        ? `whatsapp://send?phone=${formattedPhone}`
        : "whatsapp://send"
      : formattedPhone
      ? `https://wa.me/${formattedPhone}`
      : "https://web.whatsapp.com";

    try {
      await openUrl(targetUrl);
    } catch {
      const fallback = formattedPhone ? `https://wa.me/${formattedPhone}` : "https://web.whatsapp.com";
      window.open(fallback, "_blank", "noopener,noreferrer");
    }
  };

  const handleAndroidSaveAndOpenWhatsApp = async (
    item: PreparedReceipt,
    markCurrentSent = false
  ) => {
    if (item.pngBlob) {
      const nativeBridge = (
        window as unknown as {
          AndroidNative?: {
            saveImage?: (base64Png: string, fileName: string) => void;
          };
        }
      ).AndroidNative;
      if (nativeBridge?.saveImage) {
        const dataUrl = await blobToDataUrl(item.pngBlob);
        nativeBridge.saveImage(dataUrl, `receipt_${Date.now()}.png`);
      }
    }
    await handleOpenWhatsApp(markCurrentSent);
  };

  const handleDownloadPdf = (item: PreparedReceipt) => {
    const url = URL.createObjectURL(item.pdfBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = item.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const pendingHistoryCount = history.filter((h) => h.paymentStatus !== "PAID").length;

  return (
    <div
      onClick={onClose}
      style={{ fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', 'Inter', sans-serif" }}
      className="animate-backdrop-in fixed inset-0 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in bg-[var(--bg-card)] border border-[var(--border-card)] rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 max-w-lg w-full max-h-[94vh] overflow-y-auto no-scrollbar shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-card)]">
          <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[var(--accent)]" />
            {u("\\u09a1\\u09bf\\u099c\\u09bf\\u099f\\u09be\\u09b2 \\u09ae\\u09be\\u09a8\\u09bf \\u09b0\\u09bf\\u09b8\\u09bf\\u099f")}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 mt-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("current")}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition-all cursor-pointer ${
              tab === "current"
                ? "bg-[var(--bg-card)] text-[var(--accent)] shadow-xs"
                : "text-[var(--text-muted)] hover:opacity-80"
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            {u("\\u099a\\u09b2\\u09a4\\u09bf \\u09b9\\u09bf\\u09b8\\u09be\\u09ac")} ({student.completedDays}/{student.targetDays})
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition-all cursor-pointer ${
              tab === "history"
                ? "bg-[var(--bg-card)] text-[var(--accent)] shadow-xs"
                : "text-[var(--text-muted)] hover:opacity-80"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            {u("\\u0986\\u0997\\u09c7\\u09b0 \\u09b9\\u09bf\\u09b8\\u09cd\\u099f\\u09cd\\u09b0\\u09bf")} ({history.length})
            {pendingHistoryCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-bold animate-pulse">
                {pendingHistoryCount}
              </span>
            )}
          </button>
        </div>

        {tab === "current" ? (
          <>
            <div className="my-4 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-subtle)] overflow-hidden shadow-xs">
              <div className="p-4 bg-[var(--accent)]/12 border-b border-[var(--border-card)] flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-base font-extrabold text-[var(--accent)]">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span className="truncate">{teacherProfile.name}</span>
                  </div>
                  {teacherProfile.designation && (
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {teacherProfile.designation}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-bold text-[var(--text-muted)]">
                    {teacherProfile.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-[var(--accent)]" /> {teacherProfile.phone}
                      </span>
                    )}
                    {teacherProfile.address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" /> {teacherProfile.address}
                      </span>
                    )}
                  </div>
                  {paymentAccounts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {paymentAccounts.map((acc) => (
                        <div
                          key={acc.method}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-card)]"
                        >
                          <span
                            className={`px-1.5 py-0.2 rounded ${BADGE_COLORS[acc.method]} text-white text-[10px] font-extrabold`}
                          >
                            {acc.method}
                          </span>
                          <span className="font-extrabold text-[11px]">{acc.number}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold tracking-wider uppercase -rotate-2">
                      <CheckCircle2 className="w-3.5 h-3.5" /> PAID
                    </span>
                  ) : isCycleComplete ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-rose-600 bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-extrabold tracking-wider uppercase -rotate-2 animate-pulse">
                      PAYMENT PENDING
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-extrabold tracking-wider uppercase">
                      IN PROGRESS
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-3 text-xs sm:text-sm">
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
                  <div>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                      {u("\\u09b6\\u09bf\\u0995\\u09cd\\u09b7\\u09be\\u09b0\\u09cd\\u09a5\\u09c0")}
                    </span>
                    <span className="font-extrabold text-sm">{student.name}</span>
                    <span className="text-xs font-bold text-[var(--text-muted)] block">
                      {formatClassLabel(student.classLevel)}
                      {student.batchName ? ` • ${student.batchName}` : ""}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                      {u("\\u09a4\\u09be\\u09b0\\u09bf\\u0996 / \\u09b8\\u09ae\\u09df\\u0995\\u09be\\u09b2")}
                    </span>
                    <span className="font-extrabold text-xs text-[var(--accent)] block">
                      {currentRange}
                    </span>
                    <span className="text-xs font-bold text-[var(--text-muted)] block">
                      {u("\\u09b0\\u09c7\\u099f:")} ৳{ratePerDay}/{u("\\u09a6\\u09bf\\u09a8")}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] overflow-hidden">
                  <div className="grid grid-cols-12 px-3 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-card)] text-[11px] font-extrabold text-[var(--text-muted)]">
                    <div className="col-span-5">{u("\\u09a4\\u09be\\u09b0\\u09bf\\u0996, \\u09ac\\u09be\\u09b0 \\u0993 \\u09b8\\u09ae\\u09df")}</div>
                    <div className="col-span-4 text-center">{u("\\u0985\\u09ac\\u09b8\\u09cd\\u09a5\\u09be")}</div>
                    <div className="col-span-3 text-right">{u("\\u099f\\u09be\\u0995\\u09be")}</div>
                  </div>

                  {sortedClassDates.length === 0 ? (
                    <div className="px-3 py-5 text-center text-xs text-[var(--text-muted)]">
                      {u("\\u098f\\u0996\\u09a8\\u09cb \\u0995\\u09cb\\u09a8\\u09cb \\u09a4\\u09be\\u09b0\\u09bf\\u0996 \\u09b0\\u09c7\\u0995\\u09b0\\u09cd\\u09a1 \\u0995\\u09b0\\u09be \\u09b9\\u09df\\u09a8\\u09bf\\u0964")}
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-card)] max-h-44 overflow-y-auto no-scrollbar">
                      {sortedClassDates.map((row) => (
                        <div key={row.date} className="px-2.5 sm:px-3 py-2 text-xs space-y-1.5">
                          <div className="grid grid-cols-12 gap-1 items-center">
                            <div className="col-span-4 font-bold leading-tight min-w-0">
                              <div>{formatEnDate(row.date)}</div>
                              <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                                {getWeekdayLabels(row.date).bn}{row.time ? ` • ${row.time}` : ""}
                              </div>
                            </div>
                            <div className="col-span-4 text-center">
                              {row.status === "PRESENT" ? (
                                <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] sm:text-[11px] whitespace-nowrap">
                                  {u("\u09aa\u09dc\u09bf\u09df\u09c7\u099b\u09bf ✓")}
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold text-[10px] sm:text-[11px] whitespace-nowrap">
                                  {u("\u09aa\u09dc\u09be\u0987\u09a8\u09bf ✕")}
                                </span>
                              )}
                            </div>
                            <div className="col-span-4 flex items-center justify-end gap-0.5 sm:gap-1 font-extrabold whitespace-nowrap">
                              <span>{row.status === "PRESENT" ? `\u09f3${ratePerDay}` : "\u09f3০"}</span>
                              {onEditLogEntry && (
                                <button
                                  type="button"
                                  title={u("\u09a4\u09be\u09b0\u09bf\u0996/\u09b8\u09ae\u09df \u098f\u09a1\u09bf\u099f")}
                                  onClick={() => {
                                    if (editingDate === row.date) {
                                      setEditingDate(null);
                                    } else {
                                      setEditingDate(row.date);
                                      setEditDateVal(row.date);
                                      setEditTimeVal(row.time || "04:00 PM");
                                    }
                                  }}
                                  className="p-1 rounded hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--accent)] transition cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                              {onDeleteLogEntry && (
                                <button
                                  type="button"
                                  title={u("\u098f\u09a8\u09cd\u099f\u09cd\u09b0\u09bf \u09ae\u09c1\u099b\u09c1\u09a8")}
                                  onClick={() => onDeleteLogEntry(student.id, row.date)}
                                  className="p-1 rounded hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-600 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          {editingDate === row.date && onEditLogEntry && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-dashed border-[var(--border-card)] bg-[var(--bg-subtle)] p-2 rounded-lg">
                              <input
                                type="date"
                                value={editDateVal}
                                onChange={(e) => setEditDateVal(e.target.value)}
                                className="px-2 py-1 rounded-md border border-[var(--border-card)] bg-[var(--bg-card)] text-[11px] font-bold"
                              />
                              <input
                                type="text"
                                value={editTimeVal}
                                placeholder="04:00 PM"
                                onChange={(e) => setEditTimeVal(e.target.value)}
                                className="w-24 px-2 py-1 rounded-md border border-[var(--border-card)] bg-[var(--bg-card)] text-[11px] font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onEditLogEntry(student.id, row.date, editDateVal, editTimeVal);
                                  setEditingDate(null);
                                }}
                                className="px-2.5 py-1 rounded-md bg-[var(--accent)] text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                {u("\u09b8\u09c7\u09ad")}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="px-3 py-2.5 bg-[var(--bg-subtle)] border-t border-[var(--border-card)] space-y-1 text-xs">
                    <div className="flex justify-between font-bold text-[var(--text-muted)]">
                      <span>
                        {u("\\u09b8\\u09ae\\u09cd\\u09aa\\u09a8\\u09cd\\u09a8 \\u0995\\u09cd\\u09b2\\u09be\\u09b8:")} {student.completedDays} / {student.targetDays} {u("\\u09a6\\u09bf\\u09a8")}
                      </span>
                      <span>
                        {u("\\u098f \\u09aa\\u09b0\\u09cd\\u09af\\u09a8\\u09cd\\u09a4 \\u09b9\\u09bf\\u09b8\\u09be\\u09ac:")} ৳{earnedSoFar}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-dashed border-[var(--border-card)] text-sm font-extrabold">
                      <span>{u("\\u09ae\\u09cb\\u099f \\u09ae\\u09be\\u09b8\\u09bf\\u0995 \\u09aa\\u09cd\\u09b0\\u09a6\\u09c7\\u09df:")}</span>
                      <span className="text-base text-[var(--accent)]">৳{student.monthlyFee}</span>
                    </div>
                  </div>
                </div>

                {isPaid && paidInfo.dateStr && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
                    <span className="font-bold flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {u("\\u09aa\\u09c7\\u09ae\\u09c7\\u09a8\\u09cd\\u099f \\u0997\\u09cd\\u09b0\\u09b9\\u09a3:")}
                    </span>
                    <div className="text-right font-extrabold leading-tight">
                      <div>{paidInfo.dateStr}</div>
                      {paidInfo.timeStr && (
                        <div className="text-[11px] opacity-90">{paidInfo.timeStr}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {!isCycleComplete && student.completedDays > 0 && (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={preparingKey === "partial"}
                  onClick={() =>
                    void handlePrepareCard("partial", {
                      rangeLabel: currentRange,
                      completedDays: student.completedDays,
                      targetDays: student.targetDays,
                      monthlyFee: earnedSoFar,
                      ratePerDay,
                      status: student.paymentStatus,
                      paidAt: student.paidAt,
                      dates: sortedClassDates,
                    })
                  }
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] border border-[var(--border-card)] text-xs sm:text-sm font-bold text-[var(--text-primary)] transition cursor-pointer"
                >
                  {preparingKey === "partial" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[var(--accent)]" />
                      <span>{u("\u0986\u0982\u09b6\u09bf\u0995 \u09b0\u09bf\u09b8\u09bf\u099f \u09a4\u09c8\u09b0\u09bf \u09b9\u099a\u09cd\u099b\u09c7...")}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 shrink-0 text-[var(--accent)]" />
                      <span>
                        {u("\u09ae\u09be\u09b8 \u09aa\u09c2\u09b0\u09cd\u09a3\u09c7\u09b0 \u0986\u0997\u09c7\u0987 \u09b0\u09bf\u09b8\u09bf\u099f \u09a4\u09c8\u09b0\u09bf \u0995\u09b0\u09c1\u09a8")} ({student.completedDays} {u("\u09a6\u09bf\u09a8 • ৳")}{earnedSoFar})
                      </span>
                    </>
                  )}
                </button>

                {prepared?.key === "partial" && (
                  <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-2">
                    {isAndroidDevice ? (
                      <button
                        type="button"
                        onClick={() => void handleAndroidSaveAndOpenWhatsApp(prepared, false)}
                        className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-extrabold transition cursor-pointer shadow-xs"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>{u("\u0985\u09ad\u09bf\u09ad\u09be\u09ac\u0995\u09c7\u09b0 WhatsApp-\u098f \u09aa\u09be\u09a0\u09be\u09a8")}</span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyCard(prepared)}
                          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                            copiedKey === "partial"
                              ? "bg-emerald-600 text-white"
                              : "bg-[var(--bg-card)] border border-[var(--border-card)] hover:opacity-90"
                          }`}
                        >
                          {copiedKey === "partial" ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> {u("\u0995\u09aa\u09bf \u09b9\u09df\u09c7\u099b\u09c7 ✓")}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-indigo-600" /> {u("\u0995\u09be\u09b0\u09cd\u09a1 \u0995\u09aa\u09bf \u0995\u09b0\u09c1\u09a8")}
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenWhatsApp(false)}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-extrabold transition cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {u("WhatsApp \u0996\u09c1\u09b2\u09c1\u09a8")}
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-0.5">
                      <span>{u("\u09b6\u09c1\u09a7\u09c1 \u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8 \u09b9\u0993\u09df\u09be \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b9\u09bf\u09b8\u09be\u09ac \u09b0\u09bf\u09b8\u09bf\u099f\u09c7 \u09af\u09c1\u0995\u09cd\u09a4 \u09b9\u09df\u09c7\u099b\u09c7")}</span>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(prepared)}
                        className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <FileDown className="w-3 h-3" /> PDF {u("\u09b8\u09c7\u09ad")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {isCycleComplete && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={preparingKey === "current"}
                  onClick={() =>
                    void handlePrepareCard("current", {
                      rangeLabel: currentRange,
                      completedDays: student.completedDays,
                      targetDays: student.targetDays,
                      monthlyFee: student.monthlyFee,
                      ratePerDay,
                      status: student.paymentStatus,
                      paidAt: student.paidAt,
                      dates: sortedClassDates,
                    })
                  }
                  className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-bold transition shadow-xs ${
                    sentCurrent
                      ? "bg-emerald-600/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      : "bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-extrabold shrink-0 ${
                      sentCurrent
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-indigo-700"
                    }`}
                  >
                    {sentCurrent ? "\u2713" : "1"}
                  </span>
                  <span className="flex items-center justify-center gap-1.5 text-center leading-tight">
                    {preparingKey === "current" ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>{u("\\u09b0\\u09bf\\u09b8\\u09bf\\u099f \\u0995\\u09be\\u09b0\\u09cd\\u09a1 \\u09a4\\u09c8\\u09b0\\u09bf \\u09b9\\u099a\\u09cd\\u099b\\u09c7...")}</span>
                      </>
                    ) : sentCurrent ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{u("\\u09b0\\u09bf\\u09b8\\u09bf\\u099f \\u09aa\\u09be\\u09a0\\u09be\\u09a8\\u09cb \\u09b9\\u09df\\u09c7\\u099b\\u09c7 (\u0986\u09ac\u09be\u09b0 \u09a4\u09c8\u09b0\u09bf \u0995\u09b0\u09c1\u09a8)")}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>{u("PDF / \\u09b0\\u09bf\\u09b8\\u09bf\\u099f \\u0995\\u09be\\u09b0\\u09cd\\u09a1 \\u09a4\\u09c8\\u09b0\\u09bf \\u0995\\u09b0\\u09c1\\u09a8")}</span>
                      </>
                    )}
                  </span>
                  <span className="w-6 shrink-0" />
                </button>

                {prepared?.key === "current" && (
                  <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-2">
                    {isAndroidDevice ? (
                      <button
                        type="button"
                        onClick={() => void handleAndroidSaveAndOpenWhatsApp(prepared, true)}
                        className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-extrabold transition cursor-pointer shadow-xs"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>{u("\\u0985\\u09ad\\u09bf\\u09ad\\u09be\\u09ac\\u0995\\u09c7\\u09b0 WhatsApp-\\u098f \\u09aa\\u09be\\u09a0\\u09be\\u09a8")}</span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyCard(prepared)}
                          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                            copiedKey === "current"
                              ? "bg-emerald-600 text-white"
                              : "bg-[var(--bg-card)] border border-[var(--border-card)] hover:opacity-90"
                          }`}
                        >
                          {copiedKey === "current" ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> {u("\\u0995\\u09aa\\u09bf \\u09b9\\u09df\\u09c7\\u099b\\u09c7 ✓")}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-indigo-600" /> {u("\\u0995\\u09be\\u09b0\\u09cd\\u09a1 \\u0995\\u09aa\\u09bf \\u0995\\u09b0\\u09c1\\u09a8")}
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenWhatsApp(true)}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-extrabold transition cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {u("WhatsApp \\u0996\\u09c1\\u09b2\\u09c1\\u09a8")}
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-0.5">
                      <span>
                        {isAndroidDevice
                          ? u("\\u0985\\u09ad\\u09bf\\u09ad\\u09be\\u09ac\\u0995\\u09c7\\u09b0 WhatsApp-\\u098f \\u09b8\\u09b0\\u09be\\u09b8\\u09b0\\u09bf \\u099a\\u09cd\\u09af\\u09be\\u099f \\u0996\\u09c1\\u09b2\\u09ac\\u09c7 \\u0993 \\u0997\\u09cd\\u09af\\u09be\\u09b2\\u09be\\u09b0\\u09bf\\u09a4\\u09c7 \\u099b\\u09ac\\u09bf \\u09b8\\u09c7\\u09ad \\u09b9\\u09ac\\u09c7")
                          : u("\\u0995\\u09aa\\u09bf \\u0995\\u09b0\\u09c7 WhatsApp-\\u098f Ctrl+V \\u09a6\\u09bf\\u09a8")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(prepared)}
                        className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <FileDown className="w-3 h-3" /> PDF {u("\\u09b8\\u09c7\\u09ad")}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onResetCycle(student.id);
                    onDuesChanged();
                    void fetchStudentCycleHistory(teacherId, student.id).then(setHistory);
                  }}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] border border-[var(--border-card)] text-sm font-bold transition cursor-pointer"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-extrabold">
                    2
                  </span>
                  <span className="flex items-center gap-1.5">
                    <RotateCcw className="w-4 h-4 text-[var(--accent)]" />
                    {u("\\u0986\\u09b0\\u09cd\\u0995\\u09be\\u0987\\u09ad \\u0995\\u09b0\\u09c7 \\u09a8\\u09a4\\u09c1\\u09a8 \\u09ae\\u09be\\u09b8 \\u09b6\\u09c1\\u09b0\\u09c1 \\u0995\\u09b0\\u09c1\\u09a8")} (0/{student.targetDays})
                  </span>
                  <span className="w-6" />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="my-4 space-y-3">
            {loadingHistory ? (
              <p className="text-center text-xs text-[var(--text-muted)] py-6">
                {u("\\u09b9\\u09bf\\u09b8\\u09cd\\u099f\\u09cd\\u09b0\\u09bf \\u09b2\\u09cb\\u09a1 \\u09b9\\u099a\\u09cd\\u099b\\u09c7...")}
              </p>
            ) : history.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-[var(--border-card)] text-xs text-[var(--text-muted)]">
                {u("\\u098f\\u0996\\u09a8\\u09cb \\u0995\\u09cb\\u09a8\\u09cb \\u0986\\u0997\\u09c7\\u09b0 \\u09b9\\u09bf\\u09b8\\u09cd\\u099f\\u09cd\\u09b0\\u09bf \\u0986\\u09b0\\u09cd\\u0995\\u09be\\u0987\\u09ad \\u0995\\u09b0\\u09be \\u09b9\\u09df\\u09a8\\u09bf\\u0964")}
              </div>
            ) : (
              history.map((item) => {
                const itemPaid = formatPaidDateTime(item.paidAt);
                const rangeLabel = formatDateRange(
                  item.classDates || [],
                  item.startDate,
                  item.endDate
                );
                const itemKey = `hist_${item.id}`;

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                      item.paymentStatus !== "PAID"
                        ? "bg-rose-500/8 border-rose-500/50"
                        : "bg-[var(--bg-subtle)] border-[var(--border-card)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-sm text-[var(--accent)]">
                          {rangeLabel}
                        </div>
                        <div className="text-[11px] font-bold text-[var(--text-muted)]">
                          {u("\\u0995\\u09cd\\u09b2\\u09be\\u09b8:")} {item.completedDays}/{item.targetDays} {u("\\u09a6\\u09bf\\u09a8")} • {u("\\u09b0\\u09c7\\u099f:")} ৳{item.ratePerDay}/{u("\\u09a6\\u09bf\\u09a8")} • {u("\\u09ae\\u09cb\\u099f:")} ৳{item.monthlyFee}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.paymentStatus === "PAID" ? (
                          <span className="px-2 py-0.5 rounded-md border border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">
                            PAID ✓
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md border border-rose-600 bg-rose-500/15 text-rose-600 dark:text-rose-400 font-extrabold animate-pulse">
                            PAYMENT PENDING
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteHistory(item)}
                          title={u("\\u09b9\\u09bf\\u09b8\\u09cd\\u099f\\u09cd\\u09b0\\u09bf \\u09a1\\u09bf\\u09b2\\u09bf\\u099f \\u0995\\u09b0\\u09c1\\u09a8")}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/15 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {itemPaid.dateStr && (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">
                        {u("\\u09aa\\u09c7\\u09ae\\u09c7\\u09a8\\u09cd\\u099f \\u0997\\u09cd\\u09b0\\u09b9\\u09a3:")} {itemPaid.dateStr} ({itemPaid.timeStr})
                      </div>
                    )}

                    {Array.isArray(item.classDates) && item.classDates.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.classDates.map((dt) => (
                          <span
                            key={dt.date}
                            className={`px-2 py-0.5 rounded-md border font-bold ${
                              dt.status === "PRESENT"
                                ? "bg-[var(--bg-card)] border-[var(--border-card)]"
                                : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatEnDate(dt.date)} ({dt.status === "PRESENT" ? `\u09f3${item.ratePerDay}` : "\u09f3০"})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
                      {item.paymentStatus !== "PAID" && (
                        <button
                          type="button"
                          onClick={() => void handleConfirmHistoryPaid(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {u("\\u099f\\u09be\\u0995\\u09be \\u09aa\\u09c7\\u09df\\u09c7\\u099b\\u09bf (Confirm Paid)")}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={preparingKey === itemKey}
                        onClick={() =>
                          void handlePrepareCard(itemKey, {
                            rangeLabel,
                            completedDays: item.completedDays,
                            targetDays: item.targetDays,
                            monthlyFee: item.monthlyFee,
                            ratePerDay: item.ratePerDay,
                            status: item.paymentStatus,
                            paidAt: item.paidAt,
                            dates: item.classDates || [],
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                      >
                        {preparingKey === itemKey ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {preparingKey === itemKey
                          ? u("\\u09a4\\u09c8\\u09b0\\u09bf \\u09b9\\u099a\\u09cd\\u099b\\u09c7...")
                          : u("\\u0995\\u09be\\u09b0\\u09cd\\u09a1 \\u09a4\\u09c8\\u09b0\\u09bf \\u0995\\u09b0\\u09c1\\u09a8")}
                      </button>
                    </div>

                    {prepared?.key === itemKey && (
                      <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 space-y-2">
                        {isAndroidDevice ? (
                          <button
                            type="button"
                            onClick={() => void handleAndroidSaveAndOpenWhatsApp(prepared, false)}
                            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                          >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{u("\\u0985\\u09ad\\u09bf\\u09ad\\u09be\\u09ac\\u0995\\u09c7\\u09b0 WhatsApp-\\u098f \\u09aa\\u09be\\u09a0\\u09be\\u09a8")}</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleCopyCard(prepared)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-extrabold cursor-pointer ${
                                  copiedKey === itemKey
                                    ? "bg-emerald-600 text-white"
                                    : "bg-[var(--bg-card)] border border-[var(--border-card)]"
                                }`}
                              >
                                {copiedKey === itemKey ? (
                                  <>
                                    <Check className="w-3 h-3" /> {u("\\u0995\\u09aa\\u09bf \\u09b9\\u09df\\u09c7\\u099b\\u09c7 ✓")}
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-indigo-600" /> {u("\\u0995\\u09aa\\u09bf")}
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleOpenWhatsApp(false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#25D366] text-white font-extrabold cursor-pointer"
                              >
                                <MessageCircle className="w-3 h-3" /> WhatsApp
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(prepared)}
                              className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              <FileDown className="w-3 h-3" /> PDF
                            </button>
                          </div>
                        )}

                        {isAndroidDevice && (
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-0.5">
                            <span>{u("\\u0997\\u09cd\\u09af\\u09be\\u09b2\\u09be\\u09b0\\u09bf\\u09a4\\u09c7 \\u099b\\u09ac\\u09bf \\u09b8\\u09c7\\u09ad \\u09b9\\u09ac\\u09c7 \\u0993 \\u099a\\u09cd\\u09af\\u09be\\u099f \\u0996\\u09c1\\u09b2\\u09ac\\u09c7")}</span>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(prepared)}
                              className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              <FileDown className="w-3 h-3" /> PDF {u("\\u09b8\\u09c7\\u09ad")}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
