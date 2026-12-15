import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Wallet,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Plus,
  Trash2,
  AlertTriangle,
  Sparkles,
  Clock,
  CheckCircle2,
  ShieldCheck,
  BarChart3,
  History,
  Flame,
  Award,
  XCircle,
  BookOpen,
  Printer,
  PlayCircle,
  StopCircle,
  FileText,
  X,
} from "lucide-react";
import { StudentCycle, getTodayStr } from "../../core/db";
import {
  EXPENSE_CATEGORIES,
  ExpenseBucket,
  PaidTuitionRecord,
  WalletExpense,
  WalletWishlistItem,
  addWalletExpense,
  addWishlistItem,
  buildDemoSandboxData,
  buildMergedPaidRecords,
  deleteWalletExpense,
  formatMonthBn,
  getCachedExpenses,
  getCachedPaidRecords,
  getCachedWishlist,
  getMonthKeyFromDate,
  getRecentMonthKeys,
  syncWalletData,
  updateWishlistStatus,
} from "../../core/wallet";
import { PremiumSelect } from "../../components/PremiumSelect";
import { PremiumDatePicker } from "../../components/PremiumDatePicker";

const u = (s: string) => JSON.parse(`"${s}"`);
const BENGALI_FONT = "'Noto Sans Bengali', 'Hind Siliguri', 'Inter', sans-serif";

interface WalletPageProps {
  teacherId: string;
  students: StudentCycle[];
  onBack: () => void;
}

export function WalletPage({ teacherId, students, onBack }: WalletPageProps) {
  const currentMonthKey = getTodayStr().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [realExpenses, setRealExpenses] = useState<WalletExpense[]>(() => getCachedExpenses(teacherId));
  const [realWishlist, setRealWishlist] = useState<WalletWishlistItem[]>(() => getCachedWishlist(teacherId));
  const [realPaidRecords, setRealPaidRecords] = useState<PaidTuitionRecord[]>(() =>
    buildMergedPaidRecords(students, getCachedPaidRecords(teacherId))
  );
  const [syncing, setSyncing] = useState<boolean>(true);

  // Interactive Test Demo Sandbox Mode (Asol data 100% safe)
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoExpenses, setDemoExpenses] = useState<WalletExpense[]>([]);
  const [demoWishlist, setDemoWishlist] = useState<WalletWishlistItem[]>([]);
  const [demoPaidRecords, setDemoPaidRecords] = useState<PaidTuitionRecord[]>([]);

  // In-app Monthly Receipt Preview Modal
  const [showReceiptPreview, setShowReceiptPreview] = useState<boolean>(false);

  const [amountInput, setAmountInput] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>(EXPENSE_CATEGORIES[0].id);
  const [noteInput, setNoteInput] = useState<string>("");
  const [dateInput, setDateInput] = useState<string>(getTodayStr());
  const [savingExp, setSavingExp] = useState<boolean>(false);

  const [wishTitle, setWishTitle] = useState<string>("");
  const [wishAmount, setWishAmount] = useState<string>("");
  const [showWishForm, setShowWishForm] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setSyncing(true);
    syncWalletData(teacherId, students).then((res) => {
      if (!active) return;
      setRealExpenses(res.expenses);
      setRealWishlist(res.wishlist);
      setRealPaidRecords(res.paidRecords);
      setSyncing(false);
    });
    return () => {
      active = false;
    };
  }, [teacherId, students]);

  const handleToggleDemo = () => {
    if (!isDemoMode) {
      const demo = buildDemoSandboxData(teacherId);
      setDemoExpenses(demo.expenses);
      setDemoWishlist(demo.wishlist);
      setDemoPaidRecords(demo.paidRecords);
      setIsDemoMode(true);
    } else {
      setIsDemoMode(false);
      setDemoExpenses([]);
      setDemoWishlist([]);
      setDemoPaidRecords([]);
    }
  };

  const expenses = isDemoMode ? demoExpenses : realExpenses;
  const wishlist = isDemoMode ? demoWishlist : realWishlist;
  const paidRecords = isDemoMode ? demoPaidRecords : realPaidRecords;

  const avgClassRate = useMemo(() => {
    const valid = students.filter((s) => s.targetDays > 0 && s.monthlyFee > 0);
    if (valid.length === 0) return 250;
    const sum = valid.reduce((acc, s) => acc + s.monthlyFee / s.targetDays, 0);
    return Math.max(50, Math.round(sum / valid.length));
  }, [students]);

  const expectedMonthlyTuition = useMemo(
    () => students.reduce((sum, s) => sum + Number(s.monthlyFee || 0), 0),
    [students]
  );

  const monthOptions = useMemo(() => {
    const set = new Set<string>(getRecentMonthKeys(6));
    expenses.forEach((e) => set.add(e.month_key));
    paidRecords.forEach((p) => set.add(p.monthKey));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [expenses, paidRecords]);

  const monthPaidList = useMemo(
    () => paidRecords.filter((p) => p.monthKey === selectedMonth),
    [paidRecords, selectedMonth]
  );
  const monthExpenseList = useMemo(
    () => expenses.filter((e) => e.month_key === selectedMonth),
    [expenses, selectedMonth]
  );

  const collectedIncome = useMemo(
    () => monthPaidList.reduce((sum, p) => sum + p.amount, 0),
    [monthPaidList]
  );

  const pendingTuitionThisCycle = useMemo(
    () =>
      !isDemoMode && selectedMonth === currentMonthKey
        ? students
            .filter((s) => s.paymentStatus !== "PAID")
            .reduce((sum, s) => sum + Number(s.monthlyFee || 0), 0)
        : 0,
    [students, selectedMonth, currentMonthKey, isDemoMode]
  );

  const totalExpense = useMemo(
    () => monthExpenseList.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenseList]
  );

  const baseIncomeForBudget = collectedIncome > 0 ? collectedIncome : expectedMonthlyTuition;
  const autoVaultTarget = Math.round(collectedIncome * 0.2);
  const netBalance = collectedIncome - totalExpense;
  const spendableAfterVault = Math.max(0, netBalance - autoVaultTarget);

  const bucketTotals = useMemo(() => {
    let needs = 0;
    let wants = 0;
    let savings = 0;
    for (const e of monthExpenseList) {
      if (e.bucket === "NEEDS") needs += e.amount;
      else if (e.bucket === "WANTS") wants += e.amount;
      else savings += e.amount;
    }
    return { needs, wants, savings };
  }, [monthExpenseList]);

  const needsLimit = Math.round(baseIncomeForBudget * 0.5);
  const wantsLimit = Math.round(baseIncomeForBudget * 0.3);
  const savingsTarget = Math.round(baseIncomeForBudget * 0.2);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; bucket: ExpenseBucket; amount: number; count: number }>();
    for (const e of monthExpenseList) {
      const def = EXPENSE_CATEGORIES.find((c) => c.id === e.category);
      const label = def?.label || e.category;
      const prev = map.get(e.category) || { label, bucket: e.bucket, amount: 0, count: 0 };
      prev.amount += e.amount;
      prev.count += 1;
      map.set(e.category, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [monthExpenseList]);

  const sixMonthChart = useMemo(() => {
    const keys = getRecentMonthKeys(6);
    const rows = keys.map((k) => {
      const inc = paidRecords
        .filter((p) => p.monthKey === k)
        .reduce((s, p) => s + p.amount, 0);
      const exp = expenses
        .filter((e) => e.month_key === k)
        .reduce((s, e) => s + e.amount, 0);
      const sav = inc - exp;
      const savRate = inc > 0 ? Math.round((sav / inc) * 100) : 0;
      const fullBn = formatMonthBn(k);
      const [monthFull, yearFull] = fullBn.split(" ");
      return {
        monthKey: k,
        monthFull: monthFull || fullBn,
        yearFull: yearFull || "",
        fullLabel: fullBn,
        income: inc,
        expense: exp,
        savings: sav,
        savingsRate: savRate,
      };
    });
    const maxVal = Math.max(1000, ...rows.map((r) => Math.max(r.income, r.expense)));
    return { rows, maxVal };
  }, [paidRecords, expenses]);

  const comparisonWithPrev = useMemo(() => {
    const idx = sixMonthChart.rows.findIndex((r) => r.monthKey === selectedMonth);
    if (idx <= 0) return null;
    const curr = sixMonthChart.rows[idx];
    const prev = sixMonthChart.rows[idx - 1];
    if (prev.income === 0 && prev.expense === 0) return null;
    const savingsDiff = curr.savings - prev.savings;
    return {
      prevLabel: prev.fullLabel,
      savingsDiff,
      improved: savingsDiff >= 0,
    };
  }, [sixMonthChart, selectedMonth]);

  const healthScore = useMemo(() => {
    if (collectedIncome === 0 && totalExpense === 0) return 75;
    if (collectedIncome === 0 && totalExpense > 0) return 35;
    const savingsRatio = Math.max(-0.5, Math.min(1, netBalance / collectedIncome));
    const wantsPenalty = wantsLimit > 0 && bucketTotals.wants > wantsLimit ? 15 : 0;
    const raw = Math.round(55 + savingsRatio * 55 - wantsPenalty);
    return Math.max(10, Math.min(100, raw));
  }, [collectedIncome, totalExpense, netBalance, wantsLimit, bucketTotals.wants]);

  const impulseSavedTotal = useMemo(
    () =>
      wishlist
        .filter((w) => w.status === "SKIPPED")
        .reduce((sum, w) => sum + w.amount, 0),
    [wishlist]
  );

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountInput);
    if (!amt || amt <= 0 || savingExp) return;
    const catObj = EXPENSE_CATEGORIES.find((c) => c.id === categoryId) || EXPENSE_CATEGORIES[0];
    const expDate = dateInput || getTodayStr();
    if (isDemoMode) {
      const demoItem: WalletExpense = {
        id: `demo_custom_${Date.now()}`,
        teacher_id: teacherId,
        amount: amt,
        category: catObj.id,
        bucket: catObj.bucket,
        note: noteInput.trim() || "টেস্ট এন্ট্রি",
        expense_date: expDate,
        month_key: getMonthKeyFromDate(expDate),
        created_at: new Date().toISOString(),
      };
      setDemoExpenses((prev) => [demoItem, ...prev]);
      setSelectedMonth(demoItem.month_key);
      setAmountInput("");
      setNoteInput("");
      return;
    }

    setSavingExp(true);
    try {
      const updated = await addWalletExpense(teacherId, {
        amount: amt,
        category: catObj.id,
        bucket: catObj.bucket,
        note: noteInput,
        expenseDate: expDate,
      });
      setRealExpenses(updated);
      setSelectedMonth(expDate.slice(0, 7));
      setAmountInput("");
      setNoteInput("");
    } finally {
      setSavingExp(false);
    }
  };

  const handleAddWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(wishAmount);
    if (!wishTitle.trim() || !amt || amt <= 0) return;
    if (isDemoMode) {
      setDemoWishlist((prev) => [
        {
          id: `demo_w_${Date.now()}`,
          teacher_id: teacherId,
          title: wishTitle.trim(),
          amount: amt,
          status: "WAITING",
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setWishTitle("");
      setWishAmount("");
      setShowWishForm(false);
      return;
    }
    const updated = await addWishlistItem(teacherId, wishTitle, amt);
    setRealWishlist(updated);
    setWishTitle("");
    setWishAmount("");
    setShowWishForm(false);
  };

  const handleDownloadPdfReceipt = () => {
    const win = window.open("", "_blank", "width=840,height=940");
    if (!win) {
      window.print();
      return;
    }
    const monthTitle = formatMonthBn(selectedMonth);
    const catRows = categoryBreakdown
      .map((c) => {
        const pct = totalExpense > 0 ? Math.round((c.amount / totalExpense) * 100) : 0;
        return `<tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${c.label} (${c.bucket})</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${c.count} বার (${pct}%)</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">৳${c.amount.toLocaleString()}</td></tr>`;
      })
      .join("");
    const expRows = monthExpenseList
      .map((e) => {
        const lbl = EXPENSE_CATEGORIES.find((c) => c.id === e.category)?.label || e.category;
        return `<tr><td style="padding:7px;border-bottom:1px solid #f1f5f9;">${e.expense_date}</td><td style="padding:7px;border-bottom:1px solid #f1f5f9;">${lbl}${e.note ? ` — <span style="color:#64748b">${e.note}</span>` : ""}</td><td style="padding:7px;border-bottom:1px solid #f1f5f9;text-align:right;color:#e11d48;font-weight:700;">-৳${e.amount.toLocaleString()}</td></tr>`;
      })
      .join("");
    const incRows = monthPaidList
      .map(
        (p) =>
          `<tr><td style="padding:7px;border-bottom:1px solid #f1f5f9;">${p.studentName}</td><td style="padding:7px;border-bottom:1px solid #f1f5f9;">${new Date(p.paidAt).toLocaleDateString("en-GB")}</td><td style="padding:7px;border-bottom:1px solid #f1f5f9;text-align:right;color:#059669;font-weight:700;">+৳${p.amount.toLocaleString()}</td></tr>`
      )
      .join("");

    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Monthly Wallet Receipt - ${monthTitle}</title>
      <style>
        body{font-family:'Noto Sans Bengali','Hind Siliguri',system-ui,sans-serif;padding:28px;color:#0f172a;max-width:780px;margin:auto}
        .header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px}
        .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px}
        .card{border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc}
        h3{margin:18px 0 8px;font-size:15px;border-left:4px solid #2563eb;padding-left:8px}
        table{width:100%;border-collapse:collapse;font-size:13px}
        th{background:#f1f5f9;text-align:left;padding:8px;border-bottom:1px solid #cbd5e1}
        @media print{.no-print{display:none}}
      </style></head><body>
      <div class="header">
        <div><h2 style="margin:0">TuitionDesk — মাসিক আয়-ব্যয় রিসিট${isDemoMode ? " (DEMO)" : ""}</h2><div style="font-size:13px;color:#475569">হিসাবের মাস: <strong>${monthTitle}</strong> • ফাইন্যান্সিয়াল স্কোর: <strong>${healthScore}/100</strong></div></div>
        <button class="no-print" onclick="window.print()" style="padding:8px 16px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer">PDF সেভ / প্রিন্ট করুন</button>
      </div>
      <div class="cards">
        <div class="card"><div style="font-size:12px;color:#475569">মোট টিউশন আয়</div><div style="font-size:20px;font-weight:800;color:#059669">৳${collectedIncome.toLocaleString()}</div></div>
        <div class="card"><div style="font-size:12px;color:#475569">মোট ব্যয়</div><div style="font-size:20px;font-weight:800;color:#e11d48">৳${totalExpense.toLocaleString()}</div></div>
        <div class="card"><div style="font-size:12px;color:#475569">নিট সঞ্চয় (Net Savings)</div><div style="font-size:20px;font-weight:800;color:#2563eb">৳${netBalance.toLocaleString()}</div></div>
      </div>
      <h3>১. খাতওয়ারি ব্যয়ের সারসংক্ষেপ (Category Summary)</h3>
      <table><thead><tr><th>খাতের নাম</th><th style="text-align:center">সংখ্যা ও হার</th><th style="text-align:right">মোট ব্যয়</th></tr></thead><tbody>${catRows || '<tr><td colspan="3" style="padding:10px;text-align:center;color:#64748b">এই মাসে কোনো ব্যয় নেই</td></tr>'}</tbody></table>
      <h3>২. পরিশোধিত টিউশন আয়ের তালিকা (${monthPaidList.length})</h3>
      <table><thead><tr><th>শিক্ষার্থী</th><th>পেইড তারিখ</th><th style="text-align:right">পরিমাণ</th></tr></thead><tbody>${incRows || '<tr><td colspan="3" style="padding:10px;text-align:center;color:#64748b">কোনো পেইড রেকর্ড নেই</td></tr>'}</tbody></table>
      <h3>৩. দৈনিক খরচের বিস্তারিত বিবরণ (${monthExpenseList.length})</h3>
      <table><thead><tr><th>তারিখ</th><th>খাত ও বিবরণ</th><th style="text-align:right">পরিমাণ</th></tr></thead><tbody>${expRows || '<tr><td colspan="3" style="padding:10px;text-align:center;color:#64748b">কোনো খরচ এন্ট্রি নেই</td></tr>'}</tbody></table>
      <p style="margin-top:24px;font-size:11px;color:#64748b;text-align:center">Generated by TuitionDesk Smart Wallet • ${new Date().toLocaleDateString("en-GB")}</p>
      <script>setTimeout(()=>window.print(),350);</script>
      </body></html>`);
    win.document.close();
  };

  const parsedInputAmt = Number(amountInput) || 0;
  const classesNeededForInput =
    parsedInputAmt > 0 ? Math.max(1, Math.ceil(parsedInputAmt / avgClassRate)) : 0;
  const taka = u("\u09f3");

  return (
    <div
      style={{ fontFamily: BENGALI_FONT }}
      className="animate-screen-enter max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 leading-relaxed text-[var(--text-main)]"
    >
      {/* Interactive Test Demo Sandbox Banner */}
      {isDemoMode && (
        <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
            <strong>{u("\u099f\u09c7\u09b8\u09cd\u099f \u09a1\u09c7\u09ae\u09cb \u09ae\u09cb\u09a1 \u099a\u09be\u09b2\u09c1 \u0986\u099b\u09c7:")}</strong>{" "}
            {u("\u098f\u0996\u09be\u09a8\u09c7 \u09a8\u09ae\u09c1\u09a8\u09be \u0986\u09df-\u09ac\u09cd\u09af\u09df \u09a6\u09bf\u09df\u09c7 \u09aa\u09c1\u09b0\u09cb \u09b8\u09bf\u09b8\u09cd\u099f\u09c7\u09ae \u09af\u09be\u099a\u09be\u0987 \u0995\u09b0\u09c1\u09a8 (\u0986\u09aa\u09a8\u09be\u09b0 \u0986\u09b8\u09b2 \u09a1\u09c7\u099f\u09be \u09e7\u09e6\u09e6% \u09b8\u09c1\u09b0\u0995\u09cd\u09b7\u09bf\u09a4)\u0964")}
          </div>
          <button
            type="button"
            onClick={handleToggleDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer shadow-xs"
          >
            <StopCircle className="w-3.5 h-3.5" />
            <span>{u("\u09a1\u09c7\u09ae\u09cb \u09ac\u09a8\u09cd\u09a7 \u0995\u09b0\u09c1\u09a8")}</span>
          </button>
        </div>
      )}

      {/* Top Navigation & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-card)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] text-xs font-extrabold cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--accent)]" />
            <span>{u("\u09a1\u09cd\u09af\u09be\u09b6\u09ac\u09cb\u09b0\u09cd\u09a1")}</span>
          </button>
          <div>
            <h1 className="text-base sm:text-xl font-extrabold flex items-center gap-2 tracking-tight">
              <Wallet className="w-5 h-5 text-[var(--accent)]" />
              <span>{u("\u09b8\u09cd\u09ae\u09be\u09b0\u09cd\u099f \u0993\u09df\u09be\u09b2\u09c7\u099f \u0993 \u09b8\u099e\u09cd\u099a\u09df")}</span>
            </h1>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {u("\u09b8\u09be\u0987\u0995\u09c7\u09b2 \u09b6\u09c1\u09b0\u09c1\u09b0 \u09ae\u09be\u09b8 \u0985\u09a8\u09c1\u09af\u09be\u09df\u09c0 \u0986\u09df-\u09b8\u09bf\u0999\u09cd\u0995 • \u09ec\u099f\u09bf \u0985\u09b0\u09cd\u09a5\u09a8\u09c8\u09a4\u09bf\u0995 \u09a8\u09c0\u09a4\u09bf")}
              {syncing && !isDemoMode ? " • Syncing..." : ""}
            </p>
          </div>
        </div>

        {/* Action Buttons: Demo Mode + Receipt Preview/PDF + Month Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleDemo}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
              isDemoMode
                ? "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300"
                : "bg-[var(--bg-card)] border-[var(--border-card)] hover:border-[var(--accent)] text-[var(--text-main)]"
            }`}
          >
            {isDemoMode ? <StopCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5 text-amber-500" />}
            <span>{isDemoMode ? u("\u09a1\u09c7\u09ae\u09cb \u09ac\u09a8\u09cd\u09a7") : u("\u099f\u09c7\u09b8\u09cd\u099f \u09a1\u09c7\u09ae\u09cb")}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReceiptPreview(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold hover:opacity-90 cursor-pointer shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{u("\u09ae\u09be\u09b8\u09bf\u0995 \u09b0\u09bf\u09b8\u09bf\u099f / PDF")}</span>
          </button>

          <div className="w-44 sm:w-48">
            <PremiumSelect
              value={selectedMonth}
              align="right"
              direction="down"
              options={monthOptions.map((m) => ({
                value: m,
                label:
                  m === currentMonthKey
                    ? `${formatMonthBn(m)} (${u("\u099a\u09b2\u09a4\u09bf")})`
                    : formatMonthBn(m),
              }))}
              onChange={(val) => setSelectedMonth(String(val))}
            />
          </div>
        </div>
      </div>

      {/* 1. Core Financial Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
            <span>{u("\u09b9\u09be\u09a4\u09c7 \u0986\u09b8\u09be \u0986\u09df (PAID)")}</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {taka}{collectedIncome.toLocaleString()}
          </div>
          <div className="text-xs font-medium text-[var(--text-muted)]">
            {pendingTuitionThisCycle > 0
              ? `${u("\u09ac\u09be\u0995\u09bf \u09aa\u09be\u0993\u09a8\u09be:")} ${taka}${pendingTuitionThisCycle.toLocaleString()}`
              : `${monthPaidList.length} ${u("\u099f\u09bf \u09aa\u09c7\u09ae\u09c7\u09a8\u09cd\u099f \u09b8\u09bf\u0999\u09cd\u0995 \u09b9\u09df\u09c7\u099b\u09c7")}`}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
            <span>{u("\u09ae\u09cb\u099f \u0996\u09b0\u099a")}</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-rose-600 dark:text-rose-400">
            {taka}{totalExpense.toLocaleString()}
          </div>
          <div className="text-xs font-medium text-[var(--text-muted)]">
            {monthExpenseList.length} {u("\u09ac\u09be\u09b0 \u0996\u09b0\u099a \u098f\u09a8\u09cd\u099f\u09cd\u09b0\u09bf")}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
            <span>{u("\u09b8\u099e\u09cd\u099a\u09df \u09ad\u09b2\u09cd\u099f (20%)")}</span>
            <PiggyBank className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
            {taka}{autoVaultTarget.toLocaleString()}
          </div>
          <div className="text-[11px] font-semibold text-indigo-600/85 dark:text-indigo-300/85">
            Pay Yourself First • {u("\u0996\u09b0\u099a\u09af\u09cb\u0997\u09cd\u09af:")} {taka}{spendableAfterVault.toLocaleString()}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
            <span>{u("\u09ab\u09be\u0987\u09a8\u09cd\u09af\u09be\u09a8\u09cd\u09b8\u09bf\u09df\u09be\u09b2 \u09b8\u09cd\u0995\u09cb\u09b0")}</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[var(--accent)]">
            {healthScore}/100
          </div>
          <div className="text-xs font-medium text-[var(--text-muted)]">
            {healthScore >= 75
              ? u("\u099a\u09ae\u09ce\u0995\u09be\u09b0 \u09b6\u09c3\u0999\u09cd\u0996\u09b2\u09be!")
              : healthScore >= 50
              ? u("\u09ae\u09cb\u099f\u09be\u09ae\u09c1\u099f\u09bf \u09a0\u09bf\u0995 \u0986\u099b\u09c7")
              : u("\u09ac\u09be\u09dc\u09a4\u09bf \u0996\u09b0\u099a \u0995\u09ae\u09be\u09a8")}
          </div>
        </div>
      </div>

      {/* 2. Improvement vs Decrement Banner & 6-Month Graphical Analysis */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent)]" />
              <span>{u("\u0997\u09a4 \u09ec \u09ae\u09be\u09b8\u09c7\u09b0 \u0986\u09df-\u09ac\u09cd\u09af\u09df \u0993 \u09b8\u099e\u09cd\u099a\u09df \u0997\u09cd\u09b0\u09be\u09ab")}</span>
            </h2>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {u("\u09af\u09c7\u0995\u09cb\u09a8\u09cb \u09ae\u09be\u09b8\u09c7\u09b0 \u09ac\u09be\u09b0\u09c7 \u0995\u09cd\u09b2\u09bf\u0995 \u0995\u09b0\u09b2\u09c7 \u0993\u0987 \u09ae\u09be\u09b8\u09c7\u09b0 \u09ac\u09bf\u09b8\u09cd\u09a4\u09be\u09b0\u09bf\u09a4 \u09b9\u09bf\u09b8\u09cd\u099f\u09cd\u09b0\u09bf \u09a6\u09c7\u0996\u09ac\u09c7\u09a8")}
            </p>
          </div>

          {comparisonWithPrev && (
            <div
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold border ${
                comparisonWithPrev.improved
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30"
              }`}
            >
              {comparisonWithPrev.improved ? (
                <>
                  <TrendingUp className="w-4 h-4" />
                  <span>
                    {u("\u0987\u09ae\u09aa\u09cd\u09b0\u09c1\u09ad\u09ae\u09c7\u09a8\u09cd\u099f:")} +{taka}{Math.abs(comparisonWithPrev.savingsDiff).toLocaleString()} ({comparisonWithPrev.prevLabel} {u("\u09a5\u09c7\u0995\u09c7 \u09ad\u09be\u09b2\u09cb")})
                  </span>
                </>
              ) : (
                <>
                  <TrendingDown className="w-4 h-4" />
                  <span>
                    {u("\u09a1\u09bf\u0995\u09cd\u09b0\u09bf\u09ae\u09c7\u09a8\u09cd\u099f:")} -{taka}{Math.abs(comparisonWithPrev.savingsDiff).toLocaleString()} ({comparisonWithPrev.prevLabel} {u("\u09a5\u09c7\u0995\u09c7 \u0995\u09ae\u09c7\u099b\u09c7")})
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="pb-1">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3 pt-2 items-end px-1">
            {sixMonthChart.rows.map((r) => {
              const incH = Math.max(8, Math.round((r.income / sixMonthChart.maxVal) * 104));
              const expH = Math.max(8, Math.round((r.expense / sixMonthChart.maxVal) * 104));
              const isActive = r.monthKey === selectedMonth;
              return (
                <button
                  key={r.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(r.monthKey)}
                  className={`group flex flex-col items-center justify-end h-44 p-2 rounded-2xl border transition-all cursor-pointer ${
                    isActive
                      ? "bg-[var(--accent-soft)] border-[var(--accent)] shadow-xs"
                      : "bg-[var(--bg-subtle)]/60 border-[var(--border-card)] hover:border-[var(--accent)]/60"
                  }`}
                >
                  <div className="text-[11px] font-extrabold text-[var(--text-muted)] mb-1">
                    {r.income > 0 ? `${r.savingsRate}%` : "—"}
                  </div>
                  <div className="flex items-end justify-center gap-1.5 w-full h-24">
                    <div
                      style={{ height: `${incH}px` }}
                      title={`${u("\u0986\u09df:")} ${taka}${r.income.toLocaleString()}`}
                      className="w-3.5 sm:w-4 rounded-t-md bg-emerald-500 transition-all duration-300"
                    />
                    <div
                      style={{ height: `${expH}px` }}
                      title={`${u("\u0996\u09b0\u099a:")} ${taka}${r.expense.toLocaleString()}`}
                      className="w-3.5 sm:w-4 rounded-t-md bg-rose-500 transition-all duration-300"
                    />
                  </div>
                  <span
                    className={`mt-2 text-xs font-extrabold leading-tight ${
                      isActive ? "text-[var(--accent)]" : "text-[var(--text-main)]"
                    }`}
                  >
                    {r.monthFull}
                  </span>
                  <span className="text-[10px] font-bold text-[var(--text-muted)]">
                    {r.yearFull}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-card)] text-xs font-semibold text-[var(--text-muted)]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-emerald-500" /> {u("\u0986\u09df (Income)")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-rose-500" /> {u("\u0996\u09b0\u099a (Expense)")}
            </span>
          </div>
          <span>{u("\u0989\u09aa\u09b0\u09c7\u09b0 % = \u09b8\u099e\u09cd\u099a\u09df \u09b9\u09be\u09b0 (Savings Rate)")}</span>
        </div>
      </div>

      {/* 3. Quick Expense Entry + Life Energy Cost Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleAddExpense}
          className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--accent)]" />
              <span>{u("\u09a8\u09a4\u09c1\u09a8 \u0996\u09b0\u099a \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8")}</span>
            </h3>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300">
              Life Energy Rule
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5">
                {u("\u099f\u09be\u0995\u09be\u09b0 \u09aa\u09b0\u09bf\u09ae\u09be\u09a3")} ({taka})
              </label>
              <input
                type="number"
                min="1"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 rounded-xl text-sm font-extrabold bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-main)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5">
                {u("\u09a4\u09be\u09b0\u09bf\u0996")}
              </label>
              <PremiumDatePicker value={dateInput} onChange={(val) => setDateInput(val)} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5">
              {u("\u0996\u09b0\u099a\u09c7\u09b0 \u0996\u09be\u09a4 (Category)")}
            </label>
            <PremiumSelect
              value={categoryId}
              direction="down"
              options={EXPENSE_CATEGORIES.map((c) => ({
                value: c.id,
                label: `${c.label} (${c.bucket === "NEEDS" ? "Needs" : c.bucket === "WANTS" ? "Wants" : "Savings"})`,
              }))}
              onChange={(val) => setCategoryId(String(val))}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--text-muted)] mb-1.5">
              {u("\u099b\u09cb\u099f \u09a8\u09cb\u099f (\u0990\u099a\u09cd\u099b\u09bf\u0995)")}
            </label>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={u("\u09af\u09c7\u09ae\u09a8: \u09ac\u09bf\u0995\u09c7\u09b2\u09c7 \u09a8\u09be\u09b8\u09cd\u09a4\u09be, \u09b0\u09bf\u0995\u09b6\u09be \u09ad\u09be\u09dc\u09be...")}
              className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-main)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {parsedInputAmt > 0 ? (
                <>
                  {u("Your Money or Your Life:")} {taka}{parsedInputAmt} {u("\u0989\u09aa\u09be\u09b0\u09cd\u099c\u09a8 \u0995\u09b0\u09a4\u09c7 \u0986\u09aa\u09a8\u09be\u0995\u09c7 \u09aa\u09cd\u09b0\u09be\u09df")}{" "}
                  <strong className="underline">{classesNeededForInput} {u("\u099f\u09bf \u099f\u09bf\u0989\u09b6\u09a8 \u0995\u09cd\u09b2\u09be\u09b8")}</strong> {u("\u0995\u09b0\u09be\u09a4\u09c7 \u09b9\u09ac\u09c7!")}
                </>
              ) : (
                <>
                  {u("\u0997\u09dc \u09aa\u09cd\u09b0\u09a4\u09bf \u0995\u09cd\u09b2\u09be\u09b8 \u0986\u09df:")} {taka}{avgClassRate} — {u("\u099f\u09be\u0995\u09be \u09b2\u09bf\u0996\u09b2\u09c7\u0987 \u09a6\u09c7\u0996\u09ac\u09c7\u09a8 \u0995\u09df\u099f\u09bf \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b6\u09cd\u09b0\u09ae \u0996\u09b0\u099a \u09b9\u099a\u09cd\u099b\u09c7\u0964")}
                </>
              )}
            </span>
          </div>

          <button
            type="submit"
            disabled={savingExp}
            className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs sm:text-sm font-extrabold hover:opacity-90 cursor-pointer shadow-xs"
          >
            {savingExp ? u("\u09b8\u09c7\u09ad \u09b9\u099a\u09cd\u099b\u09c7...") : u("\u0996\u09b0\u099a \u09b9\u09bf\u09b8\u09be\u09ac\u09c7 \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8")}
          </button>
        </form>

        {/* 4. 50-30-20 Digital Envelopes & Leakage Detector */}
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
              <span>{u("\u09eb\u09e6-\u09e9\u09e6-\u09e8\u09e6 \u09a1\u09bf\u099c\u09bf\u099f\u09be\u09b2 \u0996\u09be\u09ae (Budget Envelopes)")}</span>
            </h3>
            <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-main)]">
              {u("\u09ad\u09bf\u09a4\u09cd\u09a4\u09bf:")} {taka}{baseIncomeForBudget.toLocaleString()}
            </span>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-sky-500/8 dark:bg-sky-500/12 border border-sky-500/30 space-y-2">
              <div className="flex justify-between items-center text-xs sm:text-sm font-extrabold">
                <span className="text-sky-900 dark:text-sky-200">
                  {u("\u09e7. \u09aa\u09cd\u09b0\u09df\u09cb\u099c\u09a8\u09c0\u09df \u0996\u09b0\u099a (Needs - \u09eb\u09e6%)")}
                </span>
                <span className={bucketTotals.needs > needsLimit && needsLimit > 0 ? "text-rose-500" : "text-sky-700 dark:text-sky-300"}>
                  {taka}{bucketTotals.needs.toLocaleString()} / {taka}{needsLimit.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <div
                  style={{
                    width: `${needsLimit > 0 ? Math.min(100, Math.round((bucketTotals.needs / needsLimit) * 100)) : 0}%`,
                  }}
                  className="h-full bg-sky-500 rounded-full transition-all duration-300"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/8 dark:bg-amber-500/12 border border-amber-500/30 space-y-2">
              <div className="flex justify-between items-center text-xs sm:text-sm font-extrabold">
                <span className="flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
                  <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                  {u("\u09e8. \u09ac\u09cd\u09af\u0995\u09cd\u09a4\u09bf\u0997\u09a4 / \u09b2\u09be\u0987\u09ab\u09b8\u09cd\u099f\u09be\u0987\u09b2 (Wants - \u09e9\u09e6%)")}
                </span>
                <span className={bucketTotals.wants > wantsLimit && wantsLimit > 0 ? "text-rose-500" : "text-amber-700 dark:text-amber-300"}>
                  {taka}{bucketTotals.wants.toLocaleString()} / {taka}{wantsLimit.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <div
                  style={{
                    width: `${wantsLimit > 0 ? Math.min(100, Math.round((bucketTotals.wants / wantsLimit) * 100)) : 0}%`,
                  }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    bucketTotals.wants > wantsLimit && wantsLimit > 0 ? "bg-rose-500" : "bg-amber-500"
                  }`}
                />
              </div>
              {wantsLimit > 0 && bucketTotals.wants > wantsLimit && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-300 flex items-center gap-1.5 pt-0.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {u("Latte Factor \u09b8\u09a4\u09b0\u09cd\u0995\u09a4\u09be: \u09ac\u09be\u09dc\u09a4\u09bf \u0996\u09b0\u099a \u09b8\u09c0\u09ae\u09be\u09b0 \u099a\u09c7\u09df\u09c7")} {taka}{(bucketTotals.wants - wantsLimit).toLocaleString()} {u("\u09ac\u09c7\u09b6\u09bf \u09b9\u09df\u09c7 \u0997\u09c7\u099b\u09c7!")}
                  </span>
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-500/8 dark:bg-emerald-500/12 border border-emerald-500/30 space-y-2">
              <div className="flex justify-between items-center text-xs sm:text-sm font-extrabold">
                <span className="text-emerald-900 dark:text-emerald-200">
                  {u("\u09e9. \u09a8\u09bf\u099f \u09b8\u099e\u09cd\u099a\u09df \u099f\u09be\u09b0\u09cd\u0997\u09c7\u099f (Savings - \u09e8\u09e6%)")}
                </span>
                <span className="text-emerald-700 dark:text-emerald-300">
                  {taka}{Math.max(0, netBalance).toLocaleString()} / {taka}{savingsTarget.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <div
                  style={{
                    width: `${
                      savingsTarget > 0
                        ? Math.min(100, Math.round((Math.max(0, netBalance) / savingsTarget) * 100))
                        : 0
                    }%`,
                  }}
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                />
              </div>
            </div>
          </div>

          {categoryBreakdown.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-card)] space-y-2">
              <div className="text-xs font-extrabold text-[var(--text-muted)]">
                {u("Latte Factor — \u0995\u09cb\u09a8 \u0996\u09be\u09a4\u09c7 \u09b8\u09ac\u099a\u09c7\u09df\u09c7 \u09ac\u09c7\u09b6\u09bf \u099f\u09be\u0995\u09be \u0997\u09c7\u099b\u09c7:")}
              </div>
              <div className="flex flex-wrap gap-2">
                {categoryBreakdown.slice(0, 4).map((c) => {
                  const pct = totalExpense > 0 ? Math.round((c.amount / totalExpense) * 100) : 0;
                  return (
                    <span
                      key={c.label}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-xs font-bold"
                    >
                      <span>{c.label}:</span>
                      <span className="font-extrabold text-[var(--accent)]">
                        {taka}{c.amount.toLocaleString()} ({pct}%)
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. 24-Hour Impulse Rule Wishlist */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>{u("\u09e8\u09ea-\u0998\u09a3\u09cd\u099f\u09be\u09b0 \u0987\u09ae\u09cd\u09aa\u09be\u09b2\u09b8 \u0995\u09a8\u09cd\u099f\u09cd\u09b0\u09cb\u09b2 (The Psychology of Money)")}</span>
            </h3>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {u("\u09b9\u09a0\u09be\u09ce \u0995\u09bf\u099b\u09c1 \u0995\u09bf\u09a8\u09a4\u09c7 \u0987\u099a\u09cd\u099b\u09c7 \u09b9\u09b2\u09c7 \u098f\u0996\u09be\u09a8\u09c7 \u09b0\u09be\u0996\u09c1\u09a8 • \u09b8\u09be\u09b6\u09cd\u09b0\u09df \u09b9\u09df\u09c7\u099b\u09c7:")}{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">{taka}{impulseSavedTotal.toLocaleString()}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowWishForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold cursor-pointer"
          >
            + {u("\u0987\u099a\u09cd\u099b\u09be \u09b2\u09bf\u09b8\u09cd\u099f\u09c7 \u09b0\u09be\u0996\u09c1\u09a8")}
          </button>
        </div>

        {showWishForm && (
          <form onSubmit={handleAddWish} className="animate-dropdown-pop flex flex-wrap gap-2 pt-1">
            <input
              type="text"
              required
              value={wishTitle}
              onChange={(e) => setWishTitle(e.target.value)}
              placeholder={u("\u0995\u09c0 \u0995\u09bf\u09a8\u09a4\u09c7 \u099a\u09be\u09a8? (\u09af\u09c7\u09ae\u09a8: \u09b9\u09c7\u09a1\u09ab\u09cb\u09a8, \u0998\u09dc\u09bf)")}
              className="flex-1 min-w-[12rem] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-main)] outline-none"
            />
            <input
              type="number"
              required
              min="1"
              value={wishAmount}
              onChange={(e) => setWishAmount(e.target.value)}
              placeholder={`${u("\u09a6\u09be\u09ae")} (${taka})`}
              className="w-32 px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-main)] outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              {u("\u09e8\u09ea \u0998\u09a3\u09cd\u099f\u09be \u0985\u09aa\u09c7\u0995\u09cd\u09b7\u09be")}
            </button>
          </form>
        )}

        {wishlist.filter((w) => w.status === "WAITING").length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {wishlist
              .filter((w) => w.status === "WAITING")
              .map((w) => (
                <div
                  key={w.id}
                  className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-extrabold text-sm">{w.title}</div>
                    <div className="text-xs font-bold text-[var(--text-muted)]">
                      {taka}{w.amount.toLocaleString()} • {Math.max(1, Math.ceil(w.amount / avgClassRate))} {u("\u099f\u09bf \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b8\u09ae\u09be\u09a8")}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        if (isDemoMode) {
                          setDemoWishlist((prev) =>
                            prev.map((item) => (item.id === w.id ? { ...item, status: "SKIPPED" } : item))
                          );
                          return;
                        }
                        const next = await updateWishlistStatus(teacherId, w.id, "SKIPPED");
                        setRealWishlist(next);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-extrabold cursor-pointer"
                    >
                      {u("\u09ac\u09be\u09a6 \u09a6\u09bf\u09b2\u09be\u09ae")}
                    </button>
                    <button
                      type="button"
                      title={u("\u0995\u09bf\u09a8\u09c7\u099b\u09bf")}
                      onClick={async () => {
                        if (isDemoMode) {
                          setDemoWishlist((prev) =>
                            prev.map((item) => (item.id === w.id ? { ...item, status: "BOUGHT" } : item))
                          );
                          return;
                        }
                        const next = await updateWishlistStatus(teacherId, w.id, "BOUGHT");
                        setRealWishlist(next);
                      }}
                      className="p-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--text-muted)] cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* 6. Selected Month History Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
          <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {formatMonthBn(selectedMonth)} — {u("\u0985\u099f\u09cb-\u09b8\u09bf\u0999\u09cd\u0995 \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df")} ({monthPaidList.length})
            </span>
          </h3>
          {monthPaidList.length === 0 ? (
            <p className="text-xs font-medium text-[var(--text-muted)] py-4 text-center">
              {u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u098f\u0996\u09a8\u09cb \u0995\u09cb\u09a8\u09cb \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 PAID \u09b9\u09df\u09a8\u09bf\u0964")}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-card)] max-h-64 overflow-y-auto no-scrollbar">
              {monthPaidList.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-xs sm:text-sm">
                  <div>
                    <div className="font-extrabold">{p.studentName}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {new Date(p.paidAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </div>
                  </div>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    +{taka}{p.amount.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <History className="w-4 h-4" />
              <span>
                {formatMonthBn(selectedMonth)} — {u("\u0996\u09b0\u099a\u09c7\u09b0 \u09b9\u09bf\u09b8\u09cd\u099f\u09cd\u09b0\u09bf")} ({monthExpenseList.length})
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setShowReceiptPreview(true)}
              className="text-xs font-extrabold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {u("\u09aa\u09cd\u09b0\u09bf\u09ad\u09bf\u0989 / PDF →")}
            </button>
          </div>
          {monthExpenseList.length === 0 ? (
            <p className="text-xs font-medium text-[var(--text-muted)] py-4 text-center">
              {u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u098f\u0996\u09a8\u09cb \u0995\u09cb\u09a8\u09cb \u0996\u09b0\u099a \u09b2\u09c7\u0996\u09be \u09b9\u09df\u09a8\u09bf\u0964")}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-card)] max-h-64 overflow-y-auto no-scrollbar">
              {monthExpenseList.map((e) => {
                const catLabel =
                  EXPENSE_CATEGORIES.find((c) => c.id === e.category)?.label || e.category;
                return (
                  <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{catLabel}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate">
                        {e.expense_date}
                        {e.note ? ` • ${e.note}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-extrabold text-rose-600 dark:text-rose-400">
                        -{taka}{e.amount.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (isDemoMode) {
                            setDemoExpenses((prev) => prev.filter((item) => item.id !== e.id));
                            return;
                          }
                          const next = await deleteWalletExpense(teacherId, e.id);
                          setRealExpenses(next);
                        }}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 7. Proof Strip: All 6 Implemented Economic Rules */}
      <div className="p-4 rounded-2xl bg-[var(--bg-subtle)]/80 border border-[var(--border-card)] space-y-2.5">
        <div className="text-xs font-extrabold flex items-center gap-1.5 text-[var(--accent)]">
          <BookOpen className="w-4 h-4" />
          <span>{u("\u09b8\u0995\u09cd\u09b0\u09bf\u09df \u09ec\u099f\u09bf \u0985\u09b0\u09cd\u09a5\u09a8\u09c8\u09a4\u09bf\u0995 \u09b8\u09c2\u09a4\u09cd\u09b0 (Active Money Management Frameworks)")}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
            <span className="font-extrabold">1. Pay Yourself First (20%):</span>{" "}
            <span className="text-[var(--text-muted)]">{u("\u0986\u09df \u098f\u09b2\u09c7\u0987 \u09e8\u09e6% \u09ad\u09b2\u09cd\u099f\u09c7 \u0986\u09b2\u09be\u09a6\u09be \u09b9\u09df")}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
            <span className="font-extrabold">2. 50-30-20 Envelopes:</span>{" "}
            <span className="text-[var(--text-muted)]">Needs (50%), Wants (30%), Savings (20%)</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
            <span className="font-extrabold">3. The Latte Factor:</span>{" "}
            <span className="text-[var(--text-muted)]">{u("\u099b\u09cb\u099f \u0996\u09b0\u099a\u09c7\u09b0 % \u09b2\u09bf\u0995\u09c7\u099c \u09a1\u09bf\u099f\u09c7\u0995\u09cd\u099f\u09b0")}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
            <span className="font-extrabold">4. Life Energy Cost:</span>{" "}
            <span className="text-[var(--text-muted)]">{u("\u0995\u09df\u099f\u09bf \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b6\u09cd\u09b0\u09ae\u09c7\u09b0 \u09b8\u09ae\u09be\u09a8 \u0996\u09b0\u099a")}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
            <span className="font-extrabold">5. 24h Impulse Shield:</span>{" "}
            <span className="text-[var(--text-muted)]">{u("\u09b9\u09a0\u09be\u09ce \u0995\u09c7\u09a8\u09be\u0995\u09be\u099f\u09be \u09a5\u09c7\u0995\u09c7 \u09b8\u09be\u09b6\u09cd\u09b0\u09df")}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
            <span className="font-extrabold">6. Health Score & Trend:</span>{" "}
            <span className="text-[var(--text-muted)]">{u("\u0986\u0997\u09c7\u09b0 \u09ae\u09be\u09b8\u09c7\u09b0 \u09b8\u09be\u09a5\u09c7 \u09a4\u09c1\u09b2\u09a8\u09be\u09ae\u09c2\u09b2\u0995 \u0997\u09cd\u09b0\u09be\u09ab")}</span>
          </div>
        </div>
      </div>

      {/* In-App Monthly Receipt Preview & PDF Download Modal */}
      {showReceiptPreview && (
        <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="animate-dropdown-pop w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-card)]">
              <div>
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[var(--accent)]" />
                  <span>
                    {formatMonthBn(selectedMonth)} — {u("\u09ae\u09be\u09b8\u09bf\u0995 \u0986\u09df-\u09ac\u09cd\u09af\u09df \u09b0\u09bf\u09b8\u09bf\u099f \u09aa\u09cd\u09b0\u09bf\u09ad\u09bf\u0989")}
                  </span>
                </h2>
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {u("\u09ab\u09be\u0987\u09a8\u09cd\u09af\u09be\u09a8\u09cd\u09b8\u09bf\u09df\u09be\u09b2 \u09b8\u09cd\u0995\u09cb\u09b0:")} <strong>{healthScore}/100</strong> •{" "}
                  {isDemoMode ? u("\u09a1\u09c7\u09ae\u09cb \u09b8\u09cd\u099f\u09c7\u099f\u09ae\u09c7\u09a8\u09cd\u099f") : u("\u0985\u09ab\u09bf\u09b6\u09bf\u09df\u09be\u09b2 \u09b8\u09cd\u099f\u09c7\u099f\u09ae\u09c7\u09a8\u09cd\u099f")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptPreview(false)}
                className="p-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">{u("\u09ae\u09cb\u099f \u0986\u09df")}</div>
                <div className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  {taka}{collectedIncome.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">{u("\u09ae\u09cb\u099f \u09ac\u09cd\u09af\u09df")}</div>
                <div className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400">
                  {taka}{totalExpense.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/25">
                <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">{u("\u09a8\u09bf\u099f \u09b8\u099e\u09cd\u099a\u09df")}</div>
                <div className="text-base sm:text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                  {taka}{netBalance.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                {u("\u0996\u09be\u09a4\u0993\u09df\u09be\u09b0\u09bf \u09ac\u09cd\u09af\u09df\u09c7\u09b0 \u09b8\u09be\u09b0\u09b8\u0982\u0995\u09cd\u09b7\u09c7\u09aa")}
              </h4>
              {categoryBreakdown.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] p-3 rounded-xl bg-[var(--bg-subtle)] text-center">
                  {u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u0995\u09cb\u09a8\u09cb \u09ac\u09cd\u09af\u09df \u098f\u09a8\u09cd\u099f\u09cd\u09b0\u09bf \u09a8\u09c7\u0987\u0964")}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--border-card)] divide-y divide-[var(--border-card)]">
                  {categoryBreakdown.map((c) => {
                    const pct = totalExpense > 0 ? Math.round((c.amount / totalExpense) * 100) : 0;
                    return (
                      <div key={c.label} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-extrabold">{c.label}</span>{" "}
                          <span className="text-[var(--text-muted)]">({c.bucket} • {c.count} বার)</span>
                        </div>
                        <span className="font-extrabold text-rose-600 dark:text-rose-400">
                          {taka}{c.amount.toLocaleString()} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Daily Expense List */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                {u("\u09aa\u09cd\u09b0\u09a4\u09bf\u09a6\u09bf\u09a8\u09c7\u09b0 \u0996\u09b0\u099a\u09c7\u09b0 \u09a4\u09be\u09b2\u09bf\u0995\u09be")} ({monthExpenseList.length})
              </h4>
              {monthExpenseList.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] p-3 rounded-xl bg-[var(--bg-subtle)] text-center">
                  {u("\u0995\u09cb\u09a8\u09cb \u0996\u09b0\u099a \u09aa\u09be\u0993\u09df\u09be \u09af\u09be\u09df\u09a8\u09bf\u0964")}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--border-card)] divide-y divide-[var(--border-card)] max-h-52 overflow-y-auto no-scrollbar">
                  {monthExpenseList.map((e) => {
                    const lbl = EXPENSE_CATEGORIES.find((c) => c.id === e.category)?.label || e.category;
                    return (
                      <div key={e.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold truncate">{lbl}</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {e.expense_date}{e.note ? ` • ${e.note}` : ""}
                          </div>
                        </div>
                        <span className="font-extrabold text-rose-600 dark:text-rose-400 shrink-0">
                          -{taka}{e.amount.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-card)]">
              <button
                type="button"
                onClick={() => setShowReceiptPreview(false)}
                className="px-4 py-2 rounded-xl bg-[var(--bg-subtle)] text-xs font-extrabold cursor-pointer"
              >
                {u("\u09ac\u09a8\u09cd\u09a7 \u0995\u09b0\u09c1\u09a8")}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdfReceipt}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold hover:opacity-90 cursor-pointer shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>{u("PDF \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 / \u09aa\u09cd\u09b0\u09bf\u09a8\u09cd\u099f \u0995\u09b0\u09c1\u09a8")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}