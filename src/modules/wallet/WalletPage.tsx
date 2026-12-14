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
  buildMergedPaidRecords,
  deleteWalletExpense,
  formatMonthBn,
  getCachedExpenses,
  getCachedPaidRecords,
  getCachedWishlist,
  getRecentMonthKeys,
  syncWalletData,
  updateWishlistStatus,
} from "../../core/wallet";
import { PremiumSelect } from "../../components/PremiumSelect";

const u = (s: string) => JSON.parse(`"${s}"`);

interface WalletPageProps {
  teacherId: string;
  students: StudentCycle[];
  onBack: () => void;
}

export function WalletPage({ teacherId, students, onBack }: WalletPageProps) {
  const currentMonthKey = getTodayStr().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [expenses, setExpenses] = useState<WalletExpense[]>(() => getCachedExpenses(teacherId));
  const [wishlist, setWishlist] = useState<WalletWishlistItem[]>(() => getCachedWishlist(teacherId));
  const [paidRecords, setPaidRecords] = useState<PaidTuitionRecord[]>(() =>
    buildMergedPaidRecords(students, getCachedPaidRecords(teacherId))
  );
  const [syncing, setSyncing] = useState<boolean>(true);

  // Quick Expense Form State
  const [amountInput, setAmountInput] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>(EXPENSE_CATEGORIES[0].id);
  const [noteInput, setNoteInput] = useState<string>("");
  const [dateInput, setDateInput] = useState<string>(getTodayStr());
  const [savingExp, setSavingExp] = useState<boolean>(false);

  // 24-Hour Impulse Wishlist State
  const [wishTitle, setWishTitle] = useState<string>("");
  const [wishAmount, setWishAmount] = useState<string>("");
  const [showWishForm, setShowWishForm] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setSyncing(true);
    syncWalletData(teacherId, students).then((res) => {
      if (!active) return;
      setExpenses(res.expenses);
      setWishlist(res.wishlist);
      setPaidRecords(res.paidRecords);
      setSyncing(false);
    });
    return () => {
      active = false;
    };
  }, [teacherId, students]);

  // Average rate per tuition class (for "Life Energy Cost" calculation)
  const avgClassRate = useMemo(() => {
    const valid = students.filter((s) => s.targetDays > 0 && s.monthlyFee > 0);
    if (valid.length === 0) return 250;
    const sum = valid.reduce((acc, s) => acc + s.monthlyFee / s.targetDays, 0);
    return Math.max(50, Math.round(sum / valid.length));
  }, [students]);

  // Expected monthly tuition total from all active students
  const expectedMonthlyTuition = useMemo(
    () => students.reduce((sum, s) => sum + Number(s.monthlyFee || 0), 0),
    [students]
  );

  // Available months for history switcher (last 6 months + any older data months)
  const monthOptions = useMemo(() => {
    const set = new Set<string>(getRecentMonthKeys(6));
    expenses.forEach((e) => set.add(e.month_key));
    paidRecords.forEach((p) => set.add(p.monthKey));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [expenses, paidRecords]);

  // Selected Month Metrics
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
      selectedMonth === currentMonthKey
        ? students
            .filter((s) => s.paymentStatus !== "PAID")
            .reduce((sum, s) => sum + Number(s.monthlyFee || 0), 0)
        : 0,
    [students, selectedMonth, currentMonthKey]
  );

  const totalExpense = useMemo(
    () => monthExpenseList.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenseList]
  );

  // Pay Yourself First (20% Auto-Savings Vault)
  const baseIncomeForBudget = collectedIncome > 0 ? collectedIncome : expectedMonthlyTuition;
  const autoVaultTarget = Math.round(collectedIncome * 0.2);
  const netBalance = collectedIncome - totalExpense;
  const spendableAfterVault = Math.max(0, netBalance - autoVaultTarget);

  // 50-30-20 Envelope Breakdown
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

  // Latte Factor / Small Leak Detector (Top categories in selected month)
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

  // 6-Month Graphical Analysis (Previous Months vs Current Month)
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
      return {
        monthKey: k,
        shortLabel: formatMonthBn(k).split(" ")[0].slice(0, 3),
        fullLabel: formatMonthBn(k),
        income: inc,
        expense: exp,
        savings: sav,
        savingsRate: savRate,
      };
    });
    const maxVal = Math.max(
      1000,
      ...rows.map((r) => Math.max(r.income, r.expense))
    );
    return { rows, maxVal };
  }, [paidRecords, expenses]);

  // Improvement vs Decrement compared to previous month
  const comparisonWithPrev = useMemo(() => {
    const idx = sixMonthChart.rows.findIndex((r) => r.monthKey === selectedMonth);
    if (idx <= 0) return null;
    const curr = sixMonthChart.rows[idx];
    const prev = sixMonthChart.rows[idx - 1];
    if (prev.income === 0 && prev.expense === 0) return null;
    const savingsDiff = curr.savings - prev.savings;
    const expenseDiff = curr.expense - prev.expense;
    return {
      prevLabel: prev.fullLabel,
      savingsDiff,
      expenseDiff,
      improved: savingsDiff >= 0,
    };
  }, [sixMonthChart, selectedMonth]);

  // Financial Health Score (0-100)
  const healthScore = useMemo(() => {
    if (collectedIncome === 0 && totalExpense === 0) return 75;
    if (collectedIncome === 0 && totalExpense > 0) return 35;
    const savingsRatio = Math.max(-0.5, Math.min(1, netBalance / collectedIncome));
    const wantsPenalty = wantsLimit > 0 && bucketTotals.wants > wantsLimit ? 15 : 0;
    const raw = Math.round(55 + savingsRatio * 55 - wantsPenalty);
    return Math.max(10, Math.min(100, raw));
  }, [collectedIncome, totalExpense, netBalance, wantsLimit, bucketTotals.wants]);

  // Saved money from skipped 24h impulse items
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
    setSavingExp(true);
    try {
      const updated = await addWalletExpense(teacherId, {
        amount: amt,
        category: catObj.id,
        bucket: catObj.bucket,
        note: noteInput,
        expenseDate: dateInput || getTodayStr(),
      });
      setExpenses(updated);
      setSelectedMonth((dateInput || getTodayStr()).slice(0, 7));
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
    const updated = await addWishlistItem(teacherId, wishTitle, amt);
    setWishlist(updated);
    setWishTitle("");
    setWishAmount("");
    setShowWishForm(false);
  };

  const parsedInputAmt = Number(amountInput) || 0;
  const classesNeededForInput =
    parsedInputAmt > 0 ? Math.max(1, Math.ceil(parsedInputAmt / avgClassRate)) : 0;

  return (
    <div className="animate-screen-enter max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Top Navigation & Month History Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-card)]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] text-xs font-extrabold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--accent)]" />
            <span>{u("\u09a1\u09cd\u09af\u09be\u09b6\u09ac\u09cb\u09b0\u09cd\u09a1")}</span>
          </button>
          <div>
            <h1 className="text-base sm:text-xl font-extrabold flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[var(--accent)]" />
              <span>{u("\u09b8\u09cd\u09ae\u09be\u09b0\u09cd\u099f \u0993\u09df\u09be\u09b2\u09c7\u099f \u0993 \u09b8\u099e\u09cd\u099a\u09df")}</span>
            </h1>
            <p className="text-[11px] text-[var(--text-muted)]">
              {u("\u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df \u0985\u099f\u09cb-\u09b8\u09bf\u0999\u09cd\u0995 • \u09eb\u09e6-\u09e9\u09e6-\u09e8\u09e6 \u09a8\u09c0\u09a4\u09bf • \u09ae\u09be\u09b8\u09bf\u0995 \u0997\u09cd\u09b0\u09be\u09ab")}
              {syncing ? " • Syncing..." : ""}
            </p>
          </div>
        </div>

        {/* Month History Selector */}
        <div className="w-44 sm:w-48">
          <PremiumSelect
            value={selectedMonth}
            align="right"
            options={monthOptions.map((m) => ({
              value: m,
              label: m === currentMonthKey ? `${formatMonthBn(m)} (\u099a\u09b2\u09a4\u09bf)` : formatMonthBn(m),
            }))}
            onChange={(val) => setSelectedMonth(String(val))}
          />
        </div>
      </div>

      {/* 1. Core Financial Summary Cards (Auto-Synced Tuition Income + Pay Yourself First Vault) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
            <span>{u("\u09b9\u09be\u09a4\u09c7 \u0986\u09b8\u09be \u0986\u09df (PAID)")}</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            ৳{collectedIncome.toLocaleString()}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {pendingTuitionThisCycle > 0
              ? `${u("\u09ac\u09be\u0995\u09bf \u09aa\u09be\u0993\u09a8\u09be:")} ৳${pendingTuitionThisCycle.toLocaleString()}`
              : `${monthPaidList.length} ${u("\u099f\u09bf \u09aa\u09c7\u09ae\u09c7\u09a8\u09cd\u099f \u09b8\u09bf\u0999\u09cd\u0995 \u09b9\u09df\u09c7\u099b\u09c7")}`}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
            <span>{u("\u09ae\u09cb\u099f \u0996\u09b0\u099a")}</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            ৳{totalExpense.toLocaleString()}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {monthExpenseList.length} {u("\u09ac\u09be\u09b0 \u0996\u09b0\u099a \u098f\u09a8\u09cd\u099f\u09cd\u09b0\u09bf")}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
            <span>{u("\u09b8\u099e\u09cd\u099a\u09df \u09ad\u09b2\u09cd\u099f (20% Rule)")}</span>
            <PiggyBank className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
            ৳{autoVaultTarget.toLocaleString()}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {u("\u0996\u09b0\u099a\u09af\u09cb\u0997\u09cd\u09af:")} ৳{spendableAfterVault.toLocaleString()}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
            <span>{u("\u09ab\u09be\u0987\u09a8\u09cd\u09af\u09be\u09a8\u09cd\u09b8\u09bf\u09df\u09be\u09b2 \u09b8\u09cd\u0995\u09cb\u09b0")}</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[var(--accent)] mt-1">
            {healthScore}/100
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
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
            <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent)]" />
              <span>{u("\u0997\u09a4 \u09ec \u09ae\u09be\u09b8\u09c7\u09b0 \u0986\u09df-\u09ac\u09cd\u09af\u09df \u0993 \u09b8\u099e\u09cd\u099a\u09df \u0997\u09cd\u09b0\u09be\u09ab")}</span>
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {u("\u09af\u09c7\u0995\u09cb\u09a8\u09cb \u09ae\u09be\u09b8\u09c7\u09b0 \u09ac\u09be\u09b0\u09c7 \u0995\u09cd\u09b2\u09bf\u0995 \u0995\u09b0\u09b2\u09c7 \u0993\u0987 \u09ae\u09be\u09b8\u09c7\u09b0 \u09ac\u09bf\u09b8\u09cd\u09a4\u09be\u09b0\u09bf\u09a4 \u09b9\u09bf\u09b8\u09cd\u099f\u09cd\u09b0\u09bf \u09a6\u09c7\u0996\u09ac\u09c7\u09a8")}
            </p>
          </div>

          {comparisonWithPrev && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                comparisonWithPrev.improved
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30"
              }`}
            >
              {comparisonWithPrev.improved ? (
                <>
                  <TrendingUp className="w-4 h-4" />
                  <span>
                    {u("\u0987\u09ae\u09aa\u09cd\u09b0\u09c1\u09ad\u09ae\u09c7\u09a8\u09cd\u099f:")} +৳{Math.abs(comparisonWithPrev.savingsDiff).toLocaleString()} ({comparisonWithPrev.prevLabel} {u("\u09a5\u09c7\u0995\u09c7 \u09ad\u09be\u09b2\u09cb")})
                  </span>
                </>
              ) : (
                <>
                  <TrendingDown className="w-4 h-4" />
                  <span>
                    {u("\u09a1\u09bf\u0995\u09cd\u09b0\u09bf\u09ae\u09c7\u09a8\u09cd\u099f:")} -৳{Math.abs(comparisonWithPrev.savingsDiff).toLocaleString()} ({comparisonWithPrev.prevLabel} {u("\u09a5\u09c7\u0995\u09c7 \u0995\u09ae\u09c7\u099b\u09c7")})
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Visual Dual-Bar Chart */}
        <div className="grid grid-cols-6 gap-2 sm:gap-4 pt-3 items-end h-44 px-1">
          {sixMonthChart.rows.map((r) => {
            const incH = Math.max(6, Math.round((r.income / sixMonthChart.maxVal) * 112));
            const expH = Math.max(6, Math.round((r.expense / sixMonthChart.maxVal) * 112));
            const isActive = r.monthKey === selectedMonth;
            return (
              <button
                key={r.monthKey}
                type="button"
                onClick={() => setSelectedMonth(r.monthKey)}
                className={`group flex flex-col items-center justify-end h-full p-1.5 rounded-2xl border transition-all cursor-pointer ${
                  isActive
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]"
                    : "border-transparent hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <div className="text-[10px] font-extrabold text-[var(--text-muted)] mb-1">
                  {r.income > 0 ? `${r.savingsRate}%` : "—"}
                </div>
                <div className="flex items-end justify-center gap-1 sm:gap-1.5 w-full h-28">
                  <div
                    style={{ height: `${incH}px` }}
                    title={`${u("\u0986\u09df:")} ৳${r.income}`}
                    className="w-2.5 sm:w-4 rounded-t-md bg-emerald-500 transition-all duration-300"
                  />
                  <div
                    style={{ height: `${expH}px` }}
                    title={`${u("\u0996\u09b0\u099a:")} ৳${r.expense}`}
                    className="w-2.5 sm:w-4 rounded-t-md bg-rose-500 transition-all duration-300"
                  />
                </div>
                <span
                  className={`mt-1.5 text-[11px] font-extrabold ${
                    isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                  }`}
                >
                  {r.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-card)] text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> {u("\u0986\u09df (Income)")}
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> {u("\u0996\u09b0\u099a (Expense)")}
            </span>
          </div>
          <span>{u("\u0989\u09aa\u09b0\u09c7\u09b0 % = \u09b8\u099e\u09cd\u099a\u09df \u09b9\u09be\u09b0 (Savings Rate)")}</span>
        </div>
      </div>

      {/* 3. Quick Expense Entry + Life Energy Cost Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleAddExpense}
          className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3"
        >
          <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
            <Plus className="w-4 h-4 text-[var(--accent)]" />
            <span>{u("\u09a8\u09a4\u09c1\u09a8 \u0996\u09b0\u099a \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8")}</span>
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
                {u("\u099f\u09be\u0995\u09be\u09b0 \u09aa\u09b0\u09bf\u09ae\u09be\u09a3 (\u09f3)")}
              </label>
              <input
                type="number"
                min="1"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 rounded-xl text-sm font-extrabold bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
                {u("\u09a4\u09be\u09b0\u09bf\u0996")}
              </label>
              <input
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-extrabold bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
              {u("\u0996\u09b0\u099a\u09c7\u09b0 \u0996\u09be\u09a4 (Category)")}
            </label>
            <PremiumSelect
              value={categoryId}
              options={EXPENSE_CATEGORIES.map((c) => ({
                value: c.id,
                label: `${c.label} (${c.bucket === "NEEDS" ? "Needs" : c.bucket === "WANTS" ? "Wants" : "Savings"})`,
              }))}
              onChange={(val) => setCategoryId(String(val))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
              {u("\u099b\u09cb\u099f \u09a8\u09cb\u099f (\u0990\u099a\u09cd\u099b\u09bf\u0995)")}
            </label>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={u("\u09af\u09c7\u09ae\u09a8: \u09ac\u09bf\u0995\u09c7\u09b2\u09c7 \u09a8\u09be\u09b8\u09cd\u09a4\u09be, \u09b0\u09bf\u0995\u09b6\u09be \u09ad\u09be\u09dc\u09be...")}
              className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Life Energy Cost Trigger (Your Money or Your Life) */}
          {parsedInputAmt > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {u("Life Energy:")} ৳{parsedInputAmt} {u("\u0989\u09aa\u09be\u09b0\u09cd\u099c\u09a8 \u0995\u09b0\u09a4\u09c7 \u0986\u09aa\u09a8\u09be\u0995\u09c7 \u09aa\u09cd\u09b0\u09be\u09df")} <strong>{classesNeededForInput} {u("\u099f\u09bf \u099f\u09bf\u0989\u09b6\u09a8 \u0995\u09cd\u09b2\u09be\u09b8")}</strong> {u("\u0995\u09b0\u09be\u09a4\u09c7 \u09b9\u09ac\u09c7!")}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingExp}
            className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs sm:text-sm font-extrabold hover:opacity-90 cursor-pointer shadow-xs"
          >
            {savingExp ? u("\u09b8\u09c7\u09ad \u09b9\u099a\u09cd\u099b\u09c7...") : u("\u0996\u09b0\u099a \u09b9\u09bf\u09b8\u09be\u09ac\u09c7 \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8")}
          </button>
        </form>

        {/* 4. 50-30-20 Digital Envelopes & Leakage Detector */}
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
              <span>{u("\u09eb\u09e6-\u09e9\u09e6-\u09e8\u09e6 \u09a1\u09bf\u099c\u09bf\u099f\u09be\u09b2 \u0996\u09be\u09ae (Budget Envelopes)")}</span>
            </h3>
            <span className="text-[11px] font-bold text-[var(--text-muted)]">
              {u("\u09ad\u09bf\u09a4\u09cd\u09a4\u09bf:")} ৳{baseIncomeForBudget.toLocaleString()}
            </span>
          </div>

          <div className="space-y-3">
            {/* Needs 50% */}
            <div className="p-3 rounded-xl bg-[var(--bg-subtle)] space-y-1.5">
              <div className="flex justify-between text-xs font-extrabold">
                <span>{u("\u09e7. \u09aa\u09cd\u09b0\u09df\u09cb\u099c\u09a8\u09c0\u09df \u0996\u09b0\u099a (Needs - \u09eb\u09e6%)")}</span>
                <span className={bucketTotals.needs > needsLimit && needsLimit > 0 ? "text-rose-600" : ""}>
                  ৳{bucketTotals.needs.toLocaleString()} / ৳{needsLimit.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  style={{
                    width: `${needsLimit > 0 ? Math.min(100, Math.round((bucketTotals.needs / needsLimit) * 100)) : 0}%`,
                  }}
                  className="h-full bg-sky-500 rounded-full transition-all duration-300"
                />
              </div>
            </div>

            {/* Wants 30% (Latte Factor Trap) */}
            <div className="p-3 rounded-xl bg-[var(--bg-subtle)] space-y-1.5">
              <div className="flex justify-between text-xs font-extrabold">
                <span className="flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  {u("\u09e8. \u09ac\u09cd\u09af\u0995\u09cd\u09a4\u09bf\u0997\u09a4 / \u09b2\u09be\u0987\u09ab\u09b8\u09cd\u099f\u09be\u0987\u09b2 (Wants - \u09e9\u09e6%)")}
                </span>
                <span className={bucketTotals.wants > wantsLimit && wantsLimit > 0 ? "text-rose-600" : ""}>
                  ৳{bucketTotals.wants.toLocaleString()} / ৳{wantsLimit.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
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
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1 pt-0.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {u("\u09b8\u09a4\u09b0\u09cd\u0995\u09a4\u09be: \u09ac\u09be\u09dc\u09a4\u09bf \u0996\u09b0\u099a \u09b8\u09c0\u09ae\u09be\u09b0 \u099a\u09c7\u09df\u09c7")} ৳{(bucketTotals.wants - wantsLimit).toLocaleString()} {u("\u09ac\u09c7\u09b6\u09bf \u09b9\u09df\u09c7 \u0997\u09c7\u099b\u09c7!")}
                  </span>
                </p>
              )}
            </div>

            {/* Savings 20% */}
            <div className="p-3 rounded-xl bg-[var(--bg-subtle)] space-y-1.5">
              <div className="flex justify-between text-xs font-extrabold">
                <span>{u("\u09e9. \u09a8\u09bf\u099f \u09b8\u099e\u09cd\u099a\u09df \u099f\u09be\u09b0\u09cd\u0997\u09c7\u099f (Savings - \u09e8\u09e6%)")}</span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  ৳{Math.max(0, netBalance).toLocaleString()} / ৳{savingsTarget.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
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

          {/* Top Leakage Categories */}
          {categoryBreakdown.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-card)] space-y-2">
              <div className="text-xs font-extrabold text-[var(--text-muted)]">
                {u("\u0995\u09cb\u09a8 \u0996\u09be\u09a4\u09c7 \u09b8\u09ac\u099a\u09c7\u09df\u09c7 \u09ac\u09c7\u09b6\u09bf \u099f\u09be\u0995\u09be \u0997\u09c7\u099b\u09c7 (Leakage Breakdown):")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categoryBreakdown.slice(0, 4).map((c) => {
                  const pct = totalExpense > 0 ? Math.round((c.amount / totalExpense) * 100) : 0;
                  return (
                    <span
                      key={c.label}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[11px] font-bold"
                    >
                      <span>{c.label}:</span>
                      <span className="font-extrabold text-[var(--accent)]">
                        ৳{c.amount.toLocaleString()} ({pct}%)
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. 24-Hour Impulse Rule Wishlist (The Psychology of Money) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>{u("\u09e8\u09ea-\u0998\u09a3\u09cd\u099f\u09be\u09b0 \u0987\u09ae\u09cd\u09aa\u09be\u09b2\u09b8 \u0995\u09a8\u09cd\u099f\u09cd\u09b0\u09cb\u09b2 (Impulse Buying Shield)")}</span>
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              {u("\u09b9\u09a0\u09be\u09ce \u0995\u09bf\u099b\u09c1 \u0995\u09bf\u09a8\u09a4\u09c7 \u0987\u099a\u09cd\u099b\u09c7 \u09b9\u09b2\u09c7 \u098f\u0996\u09be\u09a8\u09c7 \u09b0\u09be\u0996\u09c1\u09a8 • \u09b8\u09be\u09b6\u09cd\u09b0\u09df \u09b9\u09df\u09c7\u099b\u09c7:")}{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">৳{impulseSavedTotal.toLocaleString()}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowWishForm((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold cursor-pointer"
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
              className="flex-1 min-w-[11rem] px-3 py-2 rounded-xl text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
            />
            <input
              type="number"
              required
              min="1"
              value={wishAmount}
              onChange={(e) => setWishAmount(e.target.value)}
              placeholder={u("\u09a6\u09be\u09ae (\u09f3)")}
              className="w-28 px-3 py-2 rounded-xl text-xs font-extrabold bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold cursor-pointer"
            >
              {u("\u09e8\u09ea \u0998\u09a3\u09cd\u099f\u09be \u0985\u09aa\u09c7\u0995\u09cd\u09b7\u09be")}
            </button>
          </form>
        )}

        {wishlist.filter((w) => w.status === "WAITING").length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {wishlist
              .filter((w) => w.status === "WAITING")
              .map((w) => (
                <div
                  key={w.id}
                  className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-extrabold">{w.title}</div>
                    <div className="text-[11px] font-bold text-[var(--text-muted)]">
                      ৳{w.amount.toLocaleString()} • {Math.max(1, Math.ceil(w.amount / avgClassRate))} {u("\u099f\u09bf \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b8\u09ae\u09be\u09a8")}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      title={u("\u0995\u09bf\u09a8\u09ac\u09cb \u09a8\u09be (\u099f\u09be\u0995\u09be \u09ac\u09be\u0981\u099a\u09b2\u09cb)")}
                      onClick={async () => {
                        const next = await updateWishlistStatus(teacherId, w.id, "SKIPPED");
                        setWishlist(next);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      {u("\u09ac\u09be\u09a6 \u09a6\u09bf\u09b2\u09be\u09ae")}
                    </button>
                    <button
                      type="button"
                      title={u("\u0995\u09bf\u09a8\u09c7\u099b\u09bf")}
                      onClick={async () => {
                        const next = await updateWishlistStatus(teacherId, w.id, "BOUGHT");
                        setWishlist(next);
                      }}
                      className="p-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--text-muted)] cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* 6. Selected Month History Ledger (Synced Income + Expenses List) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-8">
        {/* Auto-Synced Tuition Income History */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
          <h3 className="text-sm font-extrabold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {formatMonthBn(selectedMonth)} — {u("\u0985\u099f\u09cb-\u09b8\u09bf\u0999\u09cd\u0995 \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df")} ({monthPaidList.length})
            </span>
          </h3>
          {monthPaidList.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              {u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u098f\u0996\u09a8\u09cb \u0995\u09cb\u09a8\u09cb \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 PAID \u09b9\u09df\u09a8\u09bf\u0964")}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-card)] max-h-64 overflow-y-auto no-scrollbar">
              {monthPaidList.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-extrabold">{p.studentName}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {new Date(p.paidAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </div>
                  </div>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    +৳{p.amount.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Expense History List */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
          <h3 className="text-sm font-extrabold flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <History className="w-4 h-4" />
            <span>
              {formatMonthBn(selectedMonth)} — {u("\u0996\u09b0\u099a\u09c7\u09b0 \u09b9\u09bf\u09b8\u09cd\u099f\u09cd\u09b0\u09bf")} ({monthExpenseList.length})
            </span>
          </h3>
          {monthExpenseList.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              {u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u098f\u0996\u09a8\u09cb \u0995\u09cb\u09a8\u09cb \u0996\u09b0\u099a \u09b2\u09c7\u0996\u09be \u09b9\u09df\u09a8\u09bf\u0964")}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-card)] max-h-64 overflow-y-auto no-scrollbar">
              {monthExpenseList.map((e) => {
                const catLabel =
                  EXPENSE_CATEGORIES.find((c) => c.id === e.category)?.label || e.category;
                return (
                  <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{catLabel}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {e.expense_date}
                        {e.note ? ` • ${e.note}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-extrabold text-rose-600 dark:text-rose-400">
                        -৳{e.amount.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await deleteWalletExpense(teacherId, e.id);
                          setExpenses(next);
                        }}
                        className="p-1 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}