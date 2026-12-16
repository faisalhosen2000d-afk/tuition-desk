import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Wallet,
  TrendingUp,
  TrendingDown,
  Vault,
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
  Volume2,
  VolumeX,
  ChevronRight,
  ChevronLeft,
  Compass,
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
const BULLET = u("\u2022");
const EMDASH = u("\u2014");

interface WalletPageProps {
  teacherId: string;
  students: StudentCycle[];
  onBack: () => void;
}

interface DemoTourStep {
  id: string;
  targetId: string;
  badge: string;
  title: string;
  desc: string;
  voiceText: string;
  voiceTextEn?: string;
}

const DEMO_TOUR_STEPS: DemoTourStep[] = [
  {
    id: "step-expense",
    targetId: "wallet-tour-expense",
    badge: u("\u09a7\u09be\u09aa \u09e7 / \u09ea"),
    title: u("\u09aa\u09cd\u09b0\u09a5\u09ae\u09c7 \u098f\u0995\u099f\u09bf \u0996\u09b0\u099a \u09af\u09cb\u0997 \u0995\u09b0\u09c7 \u09a6\u09c7\u0996\u09c1\u09a8"),
    desc: u("\u09ac\u09be\u09ae \u09a6\u09bf\u0995\u09c7\u09b0 \u098f\u0987 \u09ab\u09b0\u09cd\u09ae\u09c7 \u099f\u09be\u0995\u09be\u09b0 \u09aa\u09b0\u09bf\u09ae\u09be\u09a3 (\u09af\u09c7\u09ae\u09a8: \u09e8\u09eb\u09e6) \u0993 \u0996\u09be\u09a4 \u09b2\u09bf\u0996\u09c7 '\u0996\u09b0\u099a \u09b9\u09bf\u09b8\u09be\u09ac\u09c7 \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8' \u09ac\u09be\u099f\u09a8\u09c7 \u099a\u09be\u09aa\u09c1\u09a8\u0964 \u09b8\u09be\u09a5\u09c7 \u09b8\u09be\u09a5\u09c7\u0987 \u09a6\u09c7\u0996\u09ac\u09c7\u09a8 \u0995\u09df\u099f\u09bf \u099f\u09bf\u0989\u09b6\u09a8 \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b6\u09cd\u09b0\u09ae \u0996\u09b0\u099a \u09b9\u099a\u09cd\u099b\u09c7!"),
    voiceText: u("\u09a7\u09be\u09aa \u098f\u0995\u0964 \u09aa\u09cd\u09b0\u09a5\u09ae\u09c7 \u098f\u0987 \u09ab\u09b0\u09cd\u09ae\u09c7 \u09af\u09c7\u0995\u09cb\u09a8\u09cb \u098f\u0995\u099f\u09bf \u0996\u09b0\u099a\u09c7\u09b0 \u099f\u09be\u0995\u09be \u09b2\u09bf\u0996\u09c1\u09a8 \u098f\u09ac\u0982 \u0996\u09b0\u099a \u09b9\u09bf\u09b8\u09be\u09ac\u09c7 \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8 \u09ac\u09be\u099f\u09a8\u09c7 \u099a\u09be\u09aa\u09c1\u09a8\u0964"), voiceTextEn: "Step 1. Enter an expense amount in the form on the left and click Add Expense to see how many tuition classes it costs.",
  },
  {
    id: "step-envelopes",
    targetId: "wallet-tour-envelopes",
    badge: u("\u09a7\u09be\u09aa \u09e8 / \u09ea"),
    title: u("\u09eb\u09e6-\u09e9\u09e6-\u09e8\u09e6 \u09a1\u09bf\u099c\u09bf\u099f\u09be\u09b2 \u0996\u09be\u09ae \u0993 \u09b2\u09bf\u0995\u09c7\u099c \u09a1\u09bf\u099f\u09c7\u0995\u09cd\u099f\u09b0"),
    desc: u("\u0996\u09b0\u099a \u09af\u09cb\u0997 \u0995\u09b0\u09be\u09b0 \u09aa\u09b0 \u09a1\u09be\u09a8 \u09a6\u09bf\u0995\u09c7\u09b0 \u098f\u0987 \u0996\u09be\u09ae\u0997\u09c1\u09b2\u09cb \u0985\u099f\u09cb\u09ae\u09c7\u099f\u09bf\u0995 \u0986\u09aa\u09a1\u09c7\u099f \u09b9\u09df\u0964 \u09ac\u09cd\u09af\u0995\u09cd\u09a4\u09bf\u0997\u09a4 \u0996\u09b0\u099a (Wants) \u09e9\u09e6% \u099b\u09be\u09dc\u09bf\u09df\u09c7 \u0997\u09c7\u09b2\u09c7 \u09b8\u09bf\u09b8\u09cd\u099f\u09c7\u09ae \u09b2\u09be\u09b2 \u09b8\u09a4\u09b0\u09cd\u0995\u09a4\u09be \u09a6\u09c7\u09ac\u09c7\u0964"),
    voiceText: u("\u09a7\u09be\u09aa \u09a6\u09c1\u0987\u0964 \u0996\u09b0\u099a \u09af\u09cb\u0997 \u0995\u09b0\u09be\u09b0 \u09aa\u09b0 \u09a1\u09be\u09a8 \u09a6\u09bf\u0995\u09c7\u09b0 \u09aa\u099e\u09cd\u099a\u09be\u09b6 \u09a4\u09cd\u09b0\u09bf\u09b6 \u09ac\u09bf\u09b6 \u09a1\u09bf\u099c\u09bf\u099f\u09be\u09b2 \u0996\u09be\u09ae\u0997\u09c1\u09b2\u09cb \u09b8\u09cd\u09ac\u09df\u0982\u0995\u09cd\u09b0\u09bf\u09df\u09ad\u09be\u09ac\u09c7 \u0986\u09aa\u09a1\u09c7\u099f \u09b9\u09df\u0964"), voiceTextEn: "Step 2. The 50 30 20 digital budget envelopes update automatically and alert you if personal spending exceeds 30 percent.",
  },
  {
    id: "step-impulse",
    targetId: "wallet-tour-impulse",
    badge: u("\u09a7\u09be\u09aa \u09e9 / \u09ea"),
    title: u("\u09e8\u09ea-\u0998\u09a3\u09cd\u099f\u09be\u09b0 \u0987\u09ae\u09cd\u09aa\u09be\u09b2\u09b8 \u0995\u09a8\u09cd\u099f\u09cd\u09b0\u09cb\u09b2 \u099f\u09c7\u09b8\u09cd\u099f \u0995\u09b0\u09c1\u09a8"),
    desc: u("\u09b9\u09a0\u09be\u09ce \u0995\u09bf\u099b\u09c1 \u0995\u09bf\u09a8\u09a4\u09c7 \u0987\u099a\u09cd\u099b\u09c7 \u09b9\u09b2\u09c7 \u098f\u0987 \u09b2\u09bf\u09b8\u09cd\u099f\u09c7 \u09b0\u09be\u0996\u09c1\u09a8\u0964 \u09a8\u09bf\u099a\u09c7\u09b0 '\u0993\u09df\u09cd\u09af\u09be\u09b0\u09b2\u09c7\u09b8 \u09b9\u09c7\u09a1\u09ab\u09cb\u09a8' \u0986\u0987\u099f\u09c7\u09ae\u099f\u09bf\u09a4\u09c7 '\u09ac\u09be\u09a6 \u09a6\u09bf\u09b2\u09be\u09ae' \u099a\u09be\u09aa\u09b2\u09c7\u0987 \u09a6\u09c7\u0996\u09ac\u09c7\u09a8 \u0986\u09aa\u09a8\u09be\u09b0 \u09a8\u09bf\u099f \u09b8\u09be\u09b6\u09cd\u09b0\u09df \u09ac\u09c7\u09dc\u09c7 \u0997\u09c7\u099b\u09c7!"),
    voiceText: u("\u09a7\u09be\u09aa \u09a4\u09bf\u09a8\u0964 \u09b9\u09a0\u09be\u09ce \u0995\u09c7\u09a8\u09be\u0995\u09be\u099f\u09be \u09a5\u09c7\u0995\u09c7 \u09ac\u09be\u0981\u099a\u09a4\u09c7 \u098f\u0987 \u09b2\u09bf\u09b8\u09cd\u099f\u09c7 \u09a5\u09be\u0995\u09be \u0986\u0987\u099f\u09c7\u09ae\u099f\u09bf\u09a4\u09c7 \u09ac\u09be\u09a6 \u09a6\u09bf\u09b2\u09be\u09ae \u09ac\u09be\u099f\u09a8\u09c7 \u099a\u09be\u09aa\u09c1\u09a8\u0964"), voiceTextEn: "Step 3. Test the 24 hour impulse shield by clicking Skip on the wireless headphone item to increase your net savings.",
  },
  {
    id: "step-receipt",
    targetId: "wallet-tour-receipt",
    badge: u("\u09a7\u09be\u09aa \u09ea / \u09ea"),
    title: u("\u09ae\u09be\u09b8\u09bf\u0995 \u09b0\u09bf\u09b8\u09bf\u099f \u09aa\u09cd\u09b0\u09bf\u09ad\u09bf\u0989 \u0993 PDF \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1"),
    desc: u("\u09b8\u09ac\u09b6\u09c7\u09b7\u09c7 '\u09ae\u09be\u09b8\u09bf\u0995 \u09b0\u09bf\u09b8\u09bf\u099f / PDF' \u09ac\u09be\u099f\u09a8\u09c7 \u0995\u09cd\u09b2\u09bf\u0995 \u0995\u09b0\u09c7 \u09aa\u09c1\u09b0\u09cb \u09ae\u09be\u09b8\u09c7\u09b0 \u0986\u09df-\u09ac\u09cd\u09af\u09df\u09c7\u09b0 \u09b9\u09bf\u09b8\u09be\u09ac \u098f\u0995 \u09a8\u099c\u09b0\u09c7 \u09a6\u09c7\u0996\u09c1\u09a8 \u098f\u09ac\u0982 \u09aa\u09b0\u09bf\u099a\u09cd\u099b\u09a8\u09cd\u09a8 PDF \u09aa\u09cd\u09b0\u09bf\u09a8\u09cd\u099f \u09a8\u09bf\u09a8\u0964"),
    voiceText: u("\u09a7\u09be\u09aa \u099a\u09be\u09b0\u0964 \u09b8\u09ac\u09b6\u09c7\u09b7\u09c7 \u09ae\u09be\u09b8\u09bf\u0995 \u09b0\u09bf\u09b8\u09bf\u099f \u09aa\u09bf\u09a1\u09bf\u098f\u09ab \u09ac\u09be\u099f\u09a8\u09c7 \u0995\u09cd\u09b2\u09bf\u0995 \u0995\u09b0\u09c7 \u09aa\u09c1\u09b0\u09cb \u09ae\u09be\u09b8\u09c7\u09b0 \u09b9\u09bf\u09b8\u09be\u09ac \u09a6\u09c7\u0996\u09c1\u09a8 \u098f\u09ac\u0982 \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 \u0995\u09b0\u09c1\u09a8\u0964"), voiceTextEn: "Step 4. Finally, click Monthly Receipt PDF at the top right to preview and download a clean one page PDF statement.",
  },
];

export function WalletPage({ teacherId, students, onBack }: WalletPageProps) {
  const currentMonthKey = getTodayStr().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [realExpenses, setRealExpenses] = useState<WalletExpense[]>(() => getCachedExpenses(teacherId));
  const [realWishlist, setRealWishlist] = useState<WalletWishlistItem[]>(() => getCachedWishlist(teacherId));
  const [realPaidRecords, setRealPaidRecords] = useState<PaidTuitionRecord[]>(() =>
    buildMergedPaidRecords(students, getCachedPaidRecords(teacherId))
  );

  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoExpenses, setDemoExpenses] = useState<WalletExpense[]>([]);
  const [demoWishlist, setDemoWishlist] = useState<WalletWishlistItem[]>([]);
  const [demoPaidRecords, setDemoPaidRecords] = useState<PaidTuitionRecord[]>([]);

  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStepIdx, setTourStepIdx] = useState<number>(0);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  const [showReceiptPreview, setShowReceiptPreview] = useState<boolean>(false);

  const [amountInput, setAmountInput] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>(EXPENSE_CATEGORIES[0].id);
  const [noteInput, setNoteInput] = useState<string>("");
  const [dateInput, setDateInput] = useState<string>(getTodayStr());
  const [savingExp, setSavingExp] = useState<boolean>(false);

  const [wishTitle, setWishTitle] = useState<string>("");
  const [wishAmount, setWishAmount] = useState<string>("");
  const [showWishForm, setShowWishForm] = useState<boolean>(false);

  const prevStepRef = useRef<number>(-1);

  useEffect(() => {
    let active = true;
    syncWalletData(teacherId, students).then((res) => {
      if (!active) return;
      setRealExpenses(res.expenses);
      setRealWishlist(res.wishlist);
      setRealPaidRecords(res.paidRecords);
    });
    return () => {
      active = false;
    };
  }, [teacherId, students]);

  useEffect(() => {
    if (!showReceiptPreview) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [showReceiptPreview]);

      const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakSessionRef = useRef<number>(0);

  const stopVoice = () => {
    speakSessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.removeAttribute("src");
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    utterRef.current = null;
    setIsSpeaking(false);
  };

  const fallbackSpeech = (bnText: string, sessionId: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      if (speakSessionRef.current === sessionId) setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const utter = new SpeechSynthesisUtterance(bnText);
    utterRef.current = utter;
    const voices = window.speechSynthesis.getVoices();
    const bnVoice = voices.find((v) => v.lang.toLowerCase().includes("bn"));
    if (bnVoice) {
      utter.voice = bnVoice;
      utter.lang = bnVoice.lang;
    } else {
      utter.lang = "bn-BD";
    }
    utter.onstart = () => {
      if (speakSessionRef.current === sessionId) setIsSpeaking(true);
    };
    utter.onend = () => {
      utterRef.current = null;
      if (speakSessionRef.current === sessionId) setIsSpeaking(false);
    };
    utter.onerror = () => {
      utterRef.current = null;
      if (speakSessionRef.current === sessionId) setIsSpeaking(false);
    };
    window.speechSynthesis.speak(utter);
  };

  const speakTourStep = (bnText: string, stepIndex?: number) => {
    stopVoice();
    const sessionId = speakSessionRef.current;
    const idx = typeof stepIndex === "number" ? stepIndex : tourStepIdx;
    const isMobileView = typeof window !== "undefined" && window.innerWidth < 1024;
    const useMobileAudio = isMobileView && (idx === 0 || idx === 1);
    const audioSrc = useMobileAudio
      ? `/audio/wallet-step-${idx + 1}-mobile.mp3`
      : `/audio/wallet-step-${idx + 1}.mp3`;

    try {
      const audio = new Audio(audioSrc);
      audio.preload = "auto";
      audioRef.current = audio;
      setIsSpeaking(true);

      audio.onplay = () => {
        if (speakSessionRef.current === sessionId) setIsSpeaking(true);
      };
      audio.onended = () => {
        audioRef.current = null;
        if (speakSessionRef.current === sessionId) setIsSpeaking(false);
      };
      audio.onerror = () => {
        audioRef.current = null;
        if (speakSessionRef.current === sessionId) {
          fallbackSpeech(bnText, sessionId);
        }
      };

      const p = audio.play();
      if (p !== undefined) {
        p.catch(() => {
          audioRef.current = null;
          if (speakSessionRef.current === sessionId) {
            fallbackSpeech(bnText, sessionId);
          }
        });
      }
    } catch {
      fallbackSpeech(bnText, sessionId);
    }
  };
  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, []);

  useEffect(() => {
    if (!isDemoMode || !tourActive) {
      stopVoice();
      prevStepRef.current = -1;
      return;
    }
    const step = DEMO_TOUR_STEPS[tourStepIdx];
    if (!step) return;

    const el = document.getElementById(step.targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    if (voiceEnabled && prevStepRef.current !== tourStepIdx) {
      prevStepRef.current = tourStepIdx;
      speakTourStep(step.voiceText, tourStepIdx);
    }
  }, [isDemoMode, tourActive, tourStepIdx, voiceEnabled]);

  const handleToggleDemo = () => {
    if (!isDemoMode) {
      const demo = buildDemoSandboxData(teacherId);
      setDemoExpenses(demo.expenses);
      setDemoWishlist(demo.wishlist);
      setDemoPaidRecords(demo.paidRecords);
      setSelectedMonth(currentMonthKey);
      setIsDemoMode(true);
      setTourStepIdx(0);
      setTourActive(true);
    } else {
      stopVoice();
      setTourActive(false);
      setTourStepIdx(0);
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
    return Math.max(10, Math.min(100, Math.round(50 + savingsRatio * 100)));
  }, [collectedIncome, totalExpense, netBalance]);

  const impulseSavedTotal = useMemo(
    () => wishlist.filter((w) => w.status === "SKIPPED").reduce((s, w) => s + w.amount, 0),
    [wishlist]
  );

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountInput);
    if (!amt || amt <= 0) return;
    const catObj = EXPENSE_CATEGORIES.find((c) => c.id === categoryId) || EXPENSE_CATEGORIES[0];
    const expDate = dateInput || getTodayStr();

    if (isDemoMode) {
      const demoItem: WalletExpense = {
        id: `demo_exp_${Date.now()}`,
        teacher_id: teacherId,
        amount: amt,
        category: catObj.id,
        bucket: catObj.bucket,
        note: noteInput.trim(),
        expense_date: expDate,
        month_key: getMonthKeyFromDate(expDate),
        created_at: new Date().toISOString(),
      };
      setDemoExpenses((prev) => [demoItem, ...prev]);
      setSelectedMonth(demoItem.month_key);
      setAmountInput("");
      setNoteInput("");
      if (tourActive && tourStepIdx === 0) {
        setTourStepIdx(1);
      }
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

  const handleDownloadPdfReceipt = async () => {
    const monthTitle = formatMonthBn(selectedMonth);
    const takaChar = u("\u09f3");
    const isAndroidDevice = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

    if (isAndroidDevice) {
      const W = 1240;
      const totalRows = Math.max(1, categoryBreakdown.length) + Math.max(1, monthPaidList.length) + Math.max(1, monthExpenseList.length);
      const H = Math.max(1754, 920 + totalRows * 52);
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // Header Banner
      ctx.fillStyle = "#064e3b";
      ctx.fillRect(48, 48, W - 96, 155);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 38px 'Noto Sans Bengali', sans-serif";
      ctx.fillText(`TuitionDesk — ${u("\u09ae\u09be\u09b8\u09bf\u0995 \u0986\u09df-\u09ac\u09cd\u09af\u09df \u09b8\u09cd\u099f\u09c7\u099f\u09ae\u09c7\u09a8\u09cd\u099f")}${isDemoMode ? " (DEMO)" : ""}`, 82, 114);
      ctx.fillStyle = "#a7f3d0";
      ctx.font = "25px 'Noto Sans Bengali', sans-serif";
      ctx.fillText(`${u("\u09b9\u09bf\u09b8\u09be\u09ac\u09c7\u09b0 \u09ae\u09be\u09b8:")} ${monthTitle}  •  ${u("\u09b8\u099e\u09cd\u099a\u09df \u09ad\u09b2\u09cd\u099f (20%):")} ${takaChar}${autoVaultTarget.toLocaleString()}`, 82, 165);

      // Health Score Badge
      ctx.fillStyle = "#10b981";
      ctx.fillRect(W - 305, 74, 220, 100);
      ctx.fillStyle = "#ffffff";
      ctx.font = "20px sans-serif";
      ctx.fillText("Financial Health", W - 282, 110);
      ctx.font = "bold 36px sans-serif";
      ctx.fillText(`${healthScore} / 100`, W - 282, 154);

      // 3 Summary Cards
      const cards = [
        { lbl: u("\u09ae\u09cb\u099f \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df"), val: `${takaChar}${collectedIncome.toLocaleString()}`, bg: "#ecfdf5", fg: "#059669" },
        { lbl: u("\u09ae\u09cb\u099f \u09ac\u09cd\u09af\u09df"), val: `${takaChar}${totalExpense.toLocaleString()}`, bg: "#fff1f2", fg: "#e11d48" },
        { lbl: u("\u09a8\u09bf\u099f \u09b8\u099e\u09cd\u099a\u09df"), val: `${takaChar}${netBalance.toLocaleString()}`, bg: "#eef2ff", fg: "#4f46e5" },
      ];
      cards.forEach((c, idx) => {
        const cx = 48 + idx * 388;
        ctx.fillStyle = c.bg;
        ctx.fillRect(cx, 234, 368, 145);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, 234, 368, 145);
        ctx.fillStyle = "#334155";
        ctx.font = "bold 22px 'Noto Sans Bengali', sans-serif";
        ctx.fillText(c.lbl, cx + 24, 284);
        ctx.fillStyle = c.fg;
        ctx.font = "bold 40px 'Noto Sans Bengali', sans-serif";
        ctx.fillText(c.val, cx + 24, 344);
      });

      let y = 440;
      const drawSection = (title: string) => {
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 27px 'Noto Sans Bengali', sans-serif";
        ctx.fillText(title, 48, y);
        y += 18;
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(48, y, W - 96, 3);
        y += 42;
      };

      // 1. Category Breakdown
      drawSection(`1. ${u("\u0996\u09be\u09a4\u0993\u09df\u09be\u09b0\u09bf \u09ac\u09cd\u09af\u09df\u09c7\u09b0 \u09b8\u09be\u09b0\u09b8\u0982\u0995\u09cd\u09b7\u09c7\u09aa")}`);
      if (categoryBreakdown.length === 0) {
        ctx.fillStyle = "#64748b";
        ctx.font = "23px 'Noto Sans Bengali', sans-serif";
        ctx.fillText(u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u0995\u09cb\u09a8\u09cb \u09ac\u09cd\u09af\u09df \u09a8\u09c7\u0987"), 58, y);
        y += 46;
      } else {
        for (const c of categoryBreakdown) {
          const pct = totalExpense > 0 ? Math.round((c.amount / totalExpense) * 100) : 0;
          ctx.fillStyle = "#1e293b";
          ctx.font = "23px 'Noto Sans Bengali', sans-serif";
          ctx.fillText(`${c.label} (${c.bucket}) — ${c.count} ${u("\u09ac\u09be\u09b0")} (${pct}%)`, 58, y);
          ctx.fillStyle = "#be123c";
          ctx.font = "bold 24px 'Noto Sans Bengali', sans-serif";
          ctx.fillText(`${takaChar}${c.amount.toLocaleString()}`, W - 240, y);
          y += 46;
        }
      }

      // 2. Paid Tuition Income
      y += 24;
      drawSection(`2. ${u("\u09aa\u09b0\u09bf\u09b6\u09cb\u09a7\u09bf\u09a4 \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df\u09c7\u09b0 \u09a4\u09be\u09b2\u09bf\u0995\u09be")} (${monthPaidList.length})`);
      if (monthPaidList.length === 0) {
        ctx.fillStyle = "#64748b";
        ctx.font = "23px 'Noto Sans Bengali', sans-serif";
        ctx.fillText(u("\u0995\u09cb\u09a8\u09cb \u09aa\u09c7\u0987\u09a1 \u09b0\u09c7\u0995\u09b0\u09cd\u09a1 \u09a8\u09c7\u0987"), 58, y);
        y += 46;
      } else {
        for (const p of monthPaidList) {
          ctx.fillStyle = "#1e293b";
          ctx.font = "23px 'Noto Sans Bengali', sans-serif";
          ctx.fillText(`${p.studentName} (${new Date(p.paidAt).toLocaleDateString("en-GB")})`, 58, y);
          ctx.fillStyle = "#059669";
          ctx.font = "bold 24px 'Noto Sans Bengali', sans-serif";
          ctx.fillText(`+${takaChar}${p.amount.toLocaleString()}`, W - 240, y);
          y += 46;
        }
      }

      // 3. Expense Details
      y += 24;
      drawSection(`3. ${u("\u09a6\u09c8\u09a8\u09bf\u0995 \u0996\u09b0\u099a\u09c7\u09b0 \u09ac\u09bf\u09b8\u09cd\u09a4\u09be\u09b0\u09bf\u09a4 \u09ac\u09bf\u09ac\u09b0\u09a3")} (${monthExpenseList.length})`);
      if (monthExpenseList.length === 0) {
        ctx.fillStyle = "#64748b";
        ctx.font = "23px 'Noto Sans Bengali', sans-serif";
        ctx.fillText(u("\u0995\u09cb\u09a8\u09cb \u0996\u09b0\u099a \u098f\u09a8\u09cd\u099f\u09cd\u09b0\u09bf \u09a8\u09c7\u0987"), 58, y);
      } else {
        for (const e of monthExpenseList) {
          const lbl = EXPENSE_CATEGORIES.find((c) => c.id === e.category)?.label || e.category;
          ctx.fillStyle = "#334155";
          ctx.font = "22px 'Noto Sans Bengali', sans-serif";
          ctx.fillText(`${e.expense_date} | ${lbl}${e.note ? ` - ${e.note}` : ""}`, 58, y);
          ctx.fillStyle = "#e11d48";
          ctx.font = "bold 23px 'Noto Sans Bengali', sans-serif";
          ctx.fillText(`-${takaChar}${e.amount.toLocaleString()}`, W - 240, y);
          y += 46;
        }
      }

      ctx.fillStyle = "#64748b";
      ctx.font = "20px sans-serif";
      ctx.fillText(`TuitionDesk Smart Wallet & Savings System • Printed on: ${new Date().toLocaleDateString("en-GB")}`, 48, H - 44);

      // Build A4 PDF Binary from JPEG Canvas
      const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.92);
      const binStr = atob(jpegDataUrl.split(",")[1]);
      const imgBytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) imgBytes[i] = binStr.charCodeAt(i);

      const pageW = 595, pageH = 842, margin = 24;
      const drawW = pageW - margin * 2;
      const drawH = Math.min(pageH - margin * 2, (H / W) * drawW);
      const drawY = pageH - margin - drawH;

      const enc = new TextEncoder();
      const chunks: Uint8Array[] = [];
      const offsets: number[] = [0];
      let totalLen = 0;
      const pushStr = (s: string) => { const b = enc.encode(s); chunks.push(b); totalLen += b.length; };
      const pushBytes = (b: Uint8Array) => { chunks.push(b); totalLen += b.length; };

      pushStr("%PDF-1.4\n");
      offsets.push(totalLen); pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
      offsets.push(totalLen); pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
      offsets.push(totalLen); pushStr(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
      offsets.push(totalLen); pushStr(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
      pushBytes(imgBytes);
      pushStr("\nendstream\nendobj\n");
      const contentStream = `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${margin} ${drawY.toFixed(2)} cm /Im0 Do Q\n`;
      offsets.push(totalLen); pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
      const xrefStart = totalLen;
      pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
      for (let i = 1; i < offsets.length; i++) pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
      pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

      const pdfBlob = new Blob(chunks as BlobPart[], { type: "application/pdf" });
      const fileName = `TuitionDesk_Wallet_${selectedMonth}.pdf`;

      const reader = new FileReader();
      reader.onloadend = async () => {
        const dataUrl = reader.result as string;
        const nativeBridge = (
          window as unknown as {
            AndroidNative?: {
              saveAndOpenPdf?: (base64Data: string, fileName: string) => void;
              saveLocalFile?: (base64Data: string, fileName: string, mimeType: string) => void;
            };
          }
        ).AndroidNative;

        if (nativeBridge?.saveAndOpenPdf) {
          nativeBridge.saveAndOpenPdf(dataUrl, fileName);
          return;
        }
        if (nativeBridge?.saveLocalFile) {
          nativeBridge.saveLocalFile(dataUrl, fileName, "application/pdf");
          alert(`Saved in Downloads/TuitionDesk_Send/${fileName}`);
          return;
        }

        const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });
        if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
          try {
            await navigator.share({ title: fileName, files: [pdfFile] });
            return;
          } catch {}
        }
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      };
      reader.readAsDataURL(pdfBlob);
      return;
    }
    const catRows = categoryBreakdown
      .map((c) => {
        const pct = totalExpense > 0 ? Math.round((c.amount / totalExpense) * 100) : 0;
        const badgeBg = c.bucket === "NEEDS" ? "#e0f2fe;color:#0369a1" : c.bucket === "WANTS" ? "#fef3c7;color:#b45309" : "#d1fae5;color:#047857";
        return `<tr>
          <td><strong>${c.label}</strong> <span class="badge" style="background:${badgeBg}">${c.bucket}</span></td>
          <td style="text-align:center;">
            <div style="font-weight:700;margin-bottom:3px">${c.count} ${u("\u09ac\u09be\u09b0")} (${pct}%)</div>
            <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
          </td>
          <td style="text-align:right;font-weight:800;color:#be123c;">${takaChar}${c.amount.toLocaleString()}</td>
        </tr>`;
      })
      .join("");
    const expRows = monthExpenseList
      .map((e) => {
        const lbl = EXPENSE_CATEGORIES.find((c) => c.id === e.category)?.label || e.category;
        return `<tr><td><span class="date-pill">${e.expense_date}</span></td><td><strong>${lbl}</strong>${e.note ? ` &mdash; <span style="color:#64748b">${e.note}</span>` : ""}</td><td style="text-align:right;color:#e11d48;font-weight:800;">-${takaChar}${e.amount.toLocaleString()}</td></tr>`;
      })
      .join("");
    const incRows = monthPaidList
      .map(
        (p) =>
          `<tr><td><strong>${p.studentName}</strong></td><td><span class="date-pill">${new Date(p.paidAt).toLocaleDateString("en-GB")}</span></td><td style="text-align:right;color:#059669;font-weight:800;">+${takaChar}${p.amount.toLocaleString()}</td></tr>`
      )
      .join("");

    const receiptHtml = `<!doctype html><html><head><meta charset="utf-8"><title>TuitionDesk Receipt - ${monthTitle}</title>
      <style>
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        html, body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; }
        body {
          font-family: 'Noto Sans Bengali', 'Hind Siliguri', system-ui, sans-serif;
          padding: 12mm 13mm;
          font-size: 11px;
          line-height: 1.4;
        }
        .banner {
          background: linear-gradient(135deg, #064e3b 0%, #0f172a 100%);
          color: #ffffff;
          border-radius: 14px;
          padding: 14px 18px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 14px;
        }
        .banner-title { font-size: 17px; font-weight: 800; margin: 0 0 3px 0; }
        .banner-sub { font-size: 11px; color: #d1fae5; }
        .score-pill { background: rgba(16,185,129,0.2); border: 1px solid rgba(16,185,129,0.5); padding: 7px 12px; border-radius: 10px; text-align: right; }
        .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
        .card { border-radius: 12px; padding: 10px 12px; border: 1px solid #e2e8f0; }
        .card-inc { background: #ecfdf5; border-color: #a7f3d0; }
        .card-exp { background: #fff1f2; border-color: #fecdd3; }
        .card-sav { background: #eef2ff; border-color: #c7d2fe; }
        .card-lbl { font-size: 10px; font-weight: 700; margin-bottom: 3px; }
        .card-val { font-size: 16px; font-weight: 800; }
        .sec-title { font-size: 12px; font-weight: 800; margin: 12px 0 6px 0; display: flex; align-items: center; gap: 6px; }
        .sec-num { display: inline-flex; width: 18px; height: 18px; border-radius: 50%; background: #0f172a; color: #fff; align-items: center; justify-content: center; font-size: 10px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
        th { background: #f8fafc; text-align: left; padding: 6px 8px; font-size: 10px; color: #475569; border-bottom: 1px solid #cbd5e1; }
        td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; font-size: 10.5px; }
        .badge { display: inline-block; padding: 1px 6px; border-radius: 6px; font-size: 9px; font-weight: 800; margin-left: 4px; }
        .bar-bg { width: 100%; height: 4px; background: #e2e8f0; border-radius: 4px; overflow: hidden; }
        .bar-fill { height: 100%; background: #e11d48; }
        .date-pill { background: #f1f5f9; padding: 2px 6px; border-radius: 6px; font-size: 9.5px; font-weight: 700; }
        .footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b; }
      </style></head><body>
      <div class="banner">
        <div>
          <h2 class="banner-title">TuitionDesk &mdash; ${u("\u09ae\u09be\u09b8\u09bf\u0995 \u0986\u09df-\u09ac\u09cd\u09af\u09df \u09b8\u09cd\u099f\u09c7\u099f\u09ae\u09c7\u09a8\u09cd\u099f")}${isDemoMode ? " (DEMO)" : ""}</h2>
          <div class="banner-sub">${u("\u09b9\u09bf\u09b8\u09be\u09ac\u09c7\u09b0 \u09ae\u09be\u09b8:")} <strong>${monthTitle}</strong> &bull; ${u("\u09b8\u099e\u09cd\u099a\u09df \u09ad\u09b2\u09cd\u099f (20%):")} <strong>${takaChar}${autoVaultTarget.toLocaleString()}</strong></div>
        </div>
        <div class="score-pill">
          <div style="font-size:9.5px;color:#a7f3d0">Financial Health</div>
          <div style="font-size:15px;font-weight:800">${healthScore}/100</div>
        </div>
      </div>

      <div class="cards">
        <div class="card card-inc">
          <div class="card-lbl" style="color:#047857">${u("\u09ae\u09cb\u099f \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df")}</div>
          <div class="card-val" style="color:#059669">${takaChar}${collectedIncome.toLocaleString()}</div>
        </div>
        <div class="card card-exp">
          <div class="card-lbl" style="color:#be123c">${u("\u09ae\u09cb\u099f \u09ac\u09cd\u09af\u09df")}</div>
          <div class="card-val" style="color:#e11d48">${takaChar}${totalExpense.toLocaleString()}</div>
        </div>
        <div class="card card-sav">
          <div class="card-lbl" style="color:#4338ca">${u("\u09a8\u09bf\u099f \u09b8\u099e\u09cd\u099a\u09df")} (Net Savings)</div>
          <div class="card-val" style="color:#4f46e5">${takaChar}${netBalance.toLocaleString()}</div>
        </div>
      </div>

      <div class="sec-title"><span class="sec-num">1</span> <span>${u("\u0996\u09be\u09a4\u0993\u09df\u09be\u09b0\u09bf \u09ac\u09cd\u09af\u09df\u09c7\u09b0 \u09b8\u09be\u09b0\u09b8\u0982\u0995\u09cd\u09b7\u09c7\u09aa")} (Category Breakdown)</span></div>
      <table><thead><tr><th>${u("\u0996\u09be\u09a4\u09c7\u09b0 \u09a8\u09be\u09ae")}</th><th style="text-align:center">${u("\u09b8\u0982\u0996\u09cd\u09af\u09be \u0993 \u09b9\u09be\u09b0")}</th><th style="text-align:right">${u("\u09ae\u09cb\u099f \u09ac\u09cd\u09af\u09df")}</th></tr></thead><tbody>${catRows || `<tr><td colspan="3" style="text-align:center;color:#64748b">${u("\u098f\u0987 \u09ae\u09be\u09b8\u09c7 \u0995\u09cb\u09a8\u09cb \u09ac\u09cd\u09af\u09df \u09a8\u09c7\u0987")}</td></tr>`}</tbody></table>

      <div class="sec-title"><span class="sec-num">2</span> <span>${u("\u09aa\u09b0\u09bf\u09b6\u09cb\u09a7\u09bf\u09a4 \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df\u09c7\u09b0 \u09a4\u09be\u09b2\u09bf\u0995\u09be")} (${monthPaidList.length})</span></div>
      <table><thead><tr><th>${u("\u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0")}</th><th>${u("\u09aa\u09c7\u0987\u09a1 \u09a4\u09be\u09b0\u09bf\u0996")}</th><th style="text-align:right">${u("\u09aa\u09b0\u09bf\u09ae\u09be\u09a3")}</th></tr></thead><tbody>${incRows || `<tr><td colspan="3" style="text-align:center;color:#64748b">${u("\u0995\u09cb\u09a8\u09cb \u09aa\u09c7\u0987\u09a1 \u09b0\u09c7\u0995\u09b0\u09cd\u09a1 \u09a8\u09c7\u0987")}</td></tr>`}</tbody></table>

      <div class="sec-title"><span class="sec-num">3</span> <span>${u("\u09a6\u09c8\u09a8\u09bf\u0995 \u0996\u09b0\u099a\u09c7\u09b0 \u09ac\u09bf\u09b8\u09cd\u09a4\u09be\u09b0\u09bf\u09a4 \u09ac\u09bf\u09ac\u09b0\u09a3")} (${monthExpenseList.length})</span></div>
      <table><thead><tr><th>${u("\u09a4\u09be\u09b0\u09bf\u0996")}</th><th>${u("\u0996\u09be\u09a4 \u0993 \u09ac\u09bf\u09ac\u09b0\u09a3")}</th><th style="text-align:right">${u("\u09aa\u09b0\u09bf\u09ae\u09be\u09a3")}</th></tr></thead><tbody>${expRows || `<tr><td colspan="3" style="text-align:center;color:#64748b">${u("\u0995\u09cb\u09a8\u09cb \u0996\u09b0\u099a \u098f\u09a8\u09cd\u099f\u09cd\u09b0\u09bf \u09a8\u09c7\u0987")}</td></tr>`}</tbody></table>

      <div class="footer">
        <span>TuitionDesk Smart Wallet &amp; Savings System</span>
        <span>Printed on: ${new Date().toLocaleDateString("en-GB")}</span>
      </div>
      </body></html>`;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(receiptHtml);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1500);
      }, 250);
    }
  };

  const parsedInputAmt = Number(amountInput) || 0;
  const classesNeededForInput =
    parsedInputAmt > 0 ? Math.max(1, Math.ceil(parsedInputAmt / avgClassRate)) : 0;
  const taka = u("\u09f3");
  const currentTourStep = isDemoMode && tourActive ? DEMO_TOUR_STEPS[tourStepIdx] : null;
  const portalRoot = typeof document !== "undefined" ? document.documentElement : null;

  const isHighlighted = (targetId: string) =>
    Boolean(currentTourStep && currentTourStep.targetId === targetId);

  return (
    <div
      style={{ fontFamily: BENGALI_FONT }}
      className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 leading-relaxed text-[var(--text-main)]"
    >
      {isDemoMode && (
        <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
            <strong>{u("\u099f\u09c7\u09b8\u09cd\u099f \u09a1\u09c7\u09ae\u09cb \u09ae\u09cb\u09a1 \u099a\u09be\u09b2\u09c1 \u0986\u099b\u09c7:")}</strong>{" "}
            {u("\u098f\u0996\u09be\u09a8\u09c7 \u09a8\u09ae\u09c1\u09a8\u09be \u0986\u09df-\u09ac\u09cd\u09af\u09df \u09a6\u09bf\u09df\u09c7 \u09aa\u09c1\u09b0\u09cb \u09b8\u09bf\u09b8\u09cd\u099f\u09c7\u09ae \u09af\u09be\u099a\u09be\u0987 \u0995\u09b0\u09c1\u09a8 (\u0986\u09aa\u09a8\u09be\u09b0 \u0986\u09b8\u09b2 \u09a1\u09c7\u099f\u09be \u09e7\u09e6\u09e6% \u09b8\u09c1\u09b0\u0995\u09cd\u09b7\u09bf\u09a4)\u0964")}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!tourActive && (
              <button
                type="button"
                onClick={() => {
                  setTourStepIdx(0);
                  setTourActive(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold cursor-pointer shadow-2xs"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{u("\u0997\u09be\u0987\u09a1 \u099a\u09be\u09b2\u09c1 \u0995\u09b0\u09c1\u09a8")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>{u("\u09a1\u09c7\u09ae\u09cb \u09ac\u09a8\u09cd\u09a7 \u0995\u09b0\u09c1\u09a8")}</span>
            </button>
          </div>
        </div>
      )}

      <div className="w-full flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3.5 border-b border-[var(--border-card)]">
        {/* Row 1 (Mobile): Back left + Month Select right | Desktop: Back + Title */}
        <div className="flex items-center justify-between lg:justify-start gap-2.5 w-full lg:w-auto min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="shrink-0 h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] text-xs font-extrabold cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>{u("\u09a1\u09cd\u09af\u09be\u09b6\u09ac\u09cb\u09b0\u09cd\u09a1")}</span>
          </button>

          {/* Mobile Month Dropdown */}
          <div className="lg:hidden shrink-0 max-w-[185px]">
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

          {/* Desktop Title & Subtitle */}
          <div className="hidden lg:block min-w-0">
            <h1 className="text-xl font-extrabold flex items-center gap-2 tracking-tight">
              <Wallet className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <span>{u("\u09b8\u09cd\u09ae\u09be\u09b0\u09cd\u099f \u0993\u09df\u09be\u09b2\u09c7\u099f \u0993 \u09b8\u099e\u09cd\u099a\u09df")}</span>
            </h1>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {u("\u09b8\u09be\u0987\u0995\u09c7\u09b2 \u09b6\u09c1\u09b0\u09c1\u09b0 \u09ae\u09be\u09b8 \u0985\u09a8\u09c1\u09af\u09be\u09df\u09c0 \u0986\u09df-\u09b8\u09bf\u0999\u09cd\u0995")} {BULLET} {u("\u09ec\u099f\u09bf \u0985\u09b0\u09cd\u09a5\u09a8\u09c8\u09a4\u09bf\u0995 \u09a8\u09c0\u09a4\u09bf")}
            </p>
          </div>
        </div>

        {/* Row 2 (Mobile Only): Full width Title & Subtitle without truncation */}
        <div className="block lg:hidden w-full min-w-0">
          <h1 className="text-base font-extrabold flex items-center gap-2 tracking-tight">
            <Wallet className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>{u("\u09b8\u09cd\u09ae\u09be\u09b0\u09cd\u099f \u0993\u09df\u09be\u09b2\u09c7\u099f \u0993 \u09b8\u099e\u09cd\u099a\u09df")}</span>
          </h1>
          <p className="text-[11px] font-medium text-[var(--text-muted)] leading-relaxed mt-0.5">
            {u("\u09b8\u09be\u0987\u0995\u09c7\u09b2 \u09b6\u09c1\u09b0\u09c1\u09b0 \u09ae\u09be\u09b8 \u0985\u09a8\u09c1\u09af\u09be\u09df\u09c0 \u0986\u09df-\u09b8\u09bf\u0999\u09cd\u0995")} {BULLET} {u("\u09ec\u099f\u09bf \u0985\u09b0\u09cd\u09a5\u09a8\u09c8\u09a4\u09bf\u0995 \u09a8\u09c0\u09a4\u09bf")}
          </p>
        </div>

        {/* Row 3 (Mobile): 50/50 Balanced Action Buttons | Desktop: Inline Bar */}
        <div className="grid grid-cols-2 lg:flex lg:items-center gap-2 w-full lg:w-auto shrink-0">
          <button
            type="button"
            onClick={handleToggleDemo}
            className={`w-full lg:w-auto justify-center h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-extrabold cursor-pointer whitespace-nowrap ${
              isDemoMode
                ? "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300"
                : "bg-[var(--bg-card)] border-[var(--border-card)] hover:border-[var(--accent)] text-[var(--text-main)]"
            }`}
          >
            {isDemoMode ? (
              <StopCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <PlayCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span>{isDemoMode ? u("\u09a1\u09c7\u09ae\u09cb \u09ac\u09a8\u09cd\u09a7") : u("\u099f\u09c7\u09b8\u09cd\u099f \u09a1\u09c7\u09ae\u09cb")}</span>
          </button>

          <button
            id="wallet-tour-receipt"
            type="button"
            onClick={() => setShowReceiptPreview(true)}
            className={`w-full lg:w-auto justify-center h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold hover:opacity-90 cursor-pointer shadow-2xs whitespace-nowrap ${
              isHighlighted("wallet-tour-receipt") ? "ring-4 ring-amber-400/80" : ""
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{u("\u09ae\u09be\u09b8\u09bf\u0995 \u09b0\u09bf\u09b8\u09bf\u099f / PDF")}</span>
          </button>

          <div className="hidden lg:block">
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
            <Vault className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
            {taka}{autoVaultTarget.toLocaleString()}
          </div>
          <div className="text-[11px] font-semibold text-indigo-600/85 dark:text-indigo-300/85">
            Pay Yourself First {BULLET} {u("\u0996\u09b0\u099a\u09af\u09cb\u0997\u09cd\u09af:")} {taka}{spendableAfterVault.toLocaleString()}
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
                    {r.income > 0 ? `${r.savingsRate}%` : EMDASH}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          id="wallet-tour-expense"
          onSubmit={handleAddExpense}
          className={`lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border shadow-2xs space-y-3.5 transition-all ${
            isHighlighted("wallet-tour-expense")
              ? "border-amber-500 ring-4 ring-amber-500/25"
              : "border-[var(--border-card)]"
          }`}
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
                  {u("\u0997\u09dc \u09aa\u09cd\u09b0\u09a4\u09bf \u0995\u09cd\u09b2\u09be\u09b8 \u0986\u09df:")} {taka}{avgClassRate} {EMDASH} {u("\u099f\u09be\u0995\u09be \u09b2\u09bf\u0996\u09b2\u09c7\u0987 \u09a6\u09c7\u0996\u09ac\u09c7\u09a8 \u0995\u09df\u099f\u09bf \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b6\u09cd\u09b0\u09ae \u0996\u09b0\u099a \u09b9\u099a\u09cd\u099b\u09c7\u0964")}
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

        <div
          id="wallet-tour-envelopes"
          className={`lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border shadow-2xs space-y-3.5 transition-all ${
            isHighlighted("wallet-tour-envelopes")
              ? "border-amber-500 ring-4 ring-amber-500/25"
              : "border-[var(--border-card)]"
          }`}
        >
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
                Latte Factor {EMDASH} {u("\u0995\u09cb\u09a8 \u0996\u09be\u09a4\u09c7 \u09b8\u09ac\u099a\u09c7\u09df\u09c7 \u09ac\u09c7\u09b6\u09bf \u099f\u09be\u0995\u09be \u0997\u09c7\u099b\u09c7:")}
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

      <div
        id="wallet-tour-impulse"
        className={`p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border shadow-2xs space-y-3 transition-all ${
          isHighlighted("wallet-tour-impulse")
            ? "border-amber-500 ring-4 ring-amber-500/25"
            : "border-[var(--border-card)]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>{u("\u09e8\u09ea-\u0998\u09a3\u09cd\u099f\u09be\u09b0 \u0987\u09ae\u09cd\u09aa\u09be\u09b2\u09b8 \u0995\u09a8\u09cd\u099f\u09cd\u09b0\u09cb\u09b2 (The Psychology of Money)")}</span>
            </h3>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {u("\u09b9\u09a0\u09be\u09ce \u0995\u09bf\u099b\u09c1 \u0995\u09bf\u09a8\u09a4\u09c7 \u0987\u099a\u09cd\u099b\u09c7 \u09b9\u09b2\u09c7 \u098f\u0996\u09be\u09a8\u09c7 \u09b0\u09be\u0996\u09c1\u09a8")} {BULLET} {u("\u09b8\u09be\u09b6\u09cd\u09b0\u09df \u09b9\u09df\u09c7\u099b\u09c7:")}{" "}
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
                      {taka}{w.amount.toLocaleString()} {BULLET} {Math.max(1, Math.ceil(w.amount / avgClassRate))} {u("\u099f\u09bf \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09b8\u09ae\u09be\u09a8")}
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
                          if (tourActive && tourStepIdx === 2) {
                            setTourStepIdx(3);
                          }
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs space-y-3">
          <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {formatMonthBn(selectedMonth)} {EMDASH} {u("\u0985\u099f\u09cb-\u09b8\u09bf\u0999\u09cd\u0995 \u099f\u09bf\u0989\u09b6\u09a8 \u0986\u09df")} ({monthPaidList.length})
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
              <History className="w-4 h-4 shrink-0" />
              <span>
                {formatMonthBn(selectedMonth)} {EMDASH} {u("\u0996\u09b0\u099a\u09c7\u09b0 \u09b9\u09bf\u09b8\u09cd\u099f\u09cd\u09b0\u09bf")} ({monthExpenseList.length})
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setShowReceiptPreview(true)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white text-xs font-extrabold transition-colors cursor-pointer shadow-2xs"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{u("\u09aa\u09cd\u09b0\u09bf\u09ad\u09bf\u0989 / PDF")}</span>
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
                        {e.note ? ` ${BULLET} ${e.note}` : ""}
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
            <span className="font-extrabold">6. Health Score &amp; Trend:</span>{" "}
            <span className="text-[var(--text-muted)]">{u("\u0986\u0997\u09c7\u09b0 \u09ae\u09be\u09b8\u09c7\u09b0 \u09b8\u09be\u09a5\u09c7 \u09a4\u09c1\u09b2\u09a8\u09be\u09ae\u09c2\u09b2\u0995 \u0997\u09cd\u09b0\u09be\u09ab")}</span>
          </div>
        </div>
      </div>

      {currentTourStep &&
        portalRoot &&
        createPortal(
          <div
            style={{
              position: "fixed",
              left: 0,
              right: 0,
              bottom: "16px",
              zIndex: 2147483640,
              padding: "0 16px",
              display: "flex",
              justifyContent: "center",
              pointerEvents: "none",
              fontFamily: BENGALI_FONT,
            }}
          >
            <div
              style={{ pointerEvents: "auto" }}
              className="w-full max-w-xl rounded-2xl bg-[var(--bg-card)] border-2 border-amber-500 shadow-2xl p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold">
                    {currentTourStep.badge}
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-[var(--text-main)]">
                    {currentTourStep.title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    title={voiceEnabled ? u("\u09ad\u09df\u09c7\u09b8 \u09ac\u09a8\u09cd\u09a7 \u0995\u09b0\u09c1\u09a8") : u("\u09ad\u09df\u09c7\u09b8 \u099a\u09be\u09b2\u09c1 \u0995\u09b0\u09c1\u09a8")}
                    onClick={() => {
                      if (voiceEnabled) {
                        stopVoice();
                        setVoiceEnabled(false);
                      } else {
                        setVoiceEnabled(true);
                        speakTourStep(currentTourStep.voiceText, tourStepIdx);
                      }
                    }}
                    className={`p-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                      voiceEnabled
                        ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                        : "bg-[var(--bg-subtle)] border-[var(--border-card)] text-[var(--text-muted)]"
                    }`}
                  >
                    {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopVoice();
                      setTourActive(false);
                    }}
                    className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs font-medium text-[var(--text-muted)] leading-relaxed">
                {typeof window !== "undefined" && window.innerWidth < 1024 ? currentTourStep.desc.replace("বাম দিকের", "উপরের").replace("ডান দিকের", "নিচের") : currentTourStep.desc}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => speakTourStep(currentTourStep.voiceText, tourStepIdx)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-xs font-extrabold cursor-pointer"
                >
                  <Volume2 className={`w-3.5 h-3.5 text-amber-500 ${isSpeaking ? "animate-pulse" : ""}`} />
                  <span>{isSpeaking ? u("\u09b6\u09cb\u09a8\u09be\u099a\u09cd\u099b\u09c7...") : u("\u09ad\u09df\u09c7\u09b8 \u09b6\u09c1\u09a8\u09c1\u09a8")}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={tourStepIdx === 0}
                    onClick={() => setTourStepIdx((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-xs font-extrabold disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{u("\u0986\u0997\u09c7\u09b0 \u09a7\u09be\u09aa")}</span>
                  </button>
                  {tourStepIdx < DEMO_TOUR_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setTourStepIdx((i) => Math.min(DEMO_TOUR_STEPS.length - 1, i + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold cursor-pointer"
                    >
                      <span>{u("\u09aa\u09b0\u09ac\u09b0\u09cd\u09a4\u09c0 \u09a7\u09be\u09aa")}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        stopVoice();
                        setTourActive(false);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <span>{u("\u0997\u09be\u0987\u09a1 \u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8")}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          portalRoot
        )}

      {showReceiptPreview &&
        portalRoot &&
        createPortal(
          <div
            onClick={() => setShowReceiptPreview(false)}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 2147483645,
              backgroundColor: "rgba(15, 23, 42, 0.72)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
              fontFamily: BENGALI_FONT,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: "672px",
                maxHeight: "88vh",
                display: "flex",
                flexDirection: "column",
              }}
              className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-card)] shrink-0">
                <div>
                  <h2 className="text-lg font-extrabold flex items-center gap-2 text-[var(--text-main)]">
                    <FileText className="w-5 h-5 text-[var(--accent)]" />
                    <span>
                      {formatMonthBn(selectedMonth)} {EMDASH} {u("\u09ae\u09be\u09b8\u09bf\u0995 \u0986\u09df-\u09ac\u09cd\u09af\u09df \u09b0\u09bf\u09b8\u09bf\u099f \u09aa\u09cd\u09b0\u09bf\u09ad\u09bf\u0989")}
                    </span>
                  </h2>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    {u("\u09ab\u09be\u0987\u09a8\u09cd\u09af\u09be\u09a8\u09cd\u09b8\u09bf\u09df\u09be\u09b2 \u09b8\u09cd\u0995\u09cb\u09b0:")} <strong>{healthScore}/100</strong> {BULLET}{" "}
                    {isDemoMode ? u("\u09a1\u09c7\u09ae\u09cb \u09b8\u09cd\u099f\u09c7\u099f\u09ae\u09c7\u09a8\u09cd\u099f") : u("\u0985\u09ab\u09bf\u09b6\u09bf\u09df\u09be\u09b2 \u09b8\u09cd\u099f\u09c7\u099f\u09ae\u09c7\u09a8\u09cd\u099f")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReceiptPreview(false)}
                  className="p-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-rose-500/15 hover:text-rose-500 text-[var(--text-main)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-5 flex-1">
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

                <div className="space-y-2 text-[var(--text-main)]">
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
                              <span className="text-[var(--text-muted)]">({c.bucket} {BULLET} {c.count} {u("\u09ac\u09be\u09b0")})</span>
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

                <div className="space-y-2 text-[var(--text-main)]">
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
                                {e.expense_date}{e.note ? ` ${BULLET} ${e.note}` : ""}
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
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[var(--border-card)] shrink-0 bg-[var(--bg-card)]">
                <button
                  type="button"
                  onClick={() => setShowReceiptPreview(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-main)] text-xs font-extrabold cursor-pointer"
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
          </div>,
          portalRoot
        )}
    </div>
  );
}