import { supabase } from "./supabase";
import { StudentCycle, getTodayStr } from "./db";

export type ExpenseBucket = "NEEDS" | "WANTS" | "SAVINGS";

export interface WalletExpense {
  id: string;
  teacher_id: string;
  amount: number;
  category: string;
  bucket: ExpenseBucket;
  note?: string;
  expense_date: string;
  month_key: string;
  created_at: string;
}

export interface WalletWishlistItem {
  id: string;
  teacher_id: string;
  title: string;
  amount: number;
  status: "WAITING" | "BOUGHT" | "SKIPPED";
  created_at: string;
}

export interface PaidTuitionRecord {
  id: string;
  studentName: string;
  amount: number;
  paidAt: string;
  monthKey: string;
}

export interface ExpenseCategoryDef {
  id: string;
  label: string;
  bucket: ExpenseBucket;
}

export const EXPENSE_CATEGORIES: ExpenseCategoryDef[] = [
  { id: "food_grocery", label: "বাজার ও দৈনন্দিন খাবার", bucket: "NEEDS" },
  { id: "rent_bills", label: "বাসা/মেস ও ইউটিলিটি বিল", bucket: "NEEDS" },
  { id: "transport", label: "যাতায়াত / ভাড়া / তেল", bucket: "NEEDS" },
  { id: "mobile_net", label: "মোবাইল রিচার্জ ও ইন্টারনেট", bucket: "NEEDS" },
  { id: "health_edu", label: "চিকিৎসা ও পড়াশোনা/বই", bucket: "NEEDS" },
  { id: "snacks_cafe", label: "বাইরের নাস্তা / চা-কফি", bucket: "WANTS" },
  { id: "shopping", label: "কেনাকাটা ও পোশাক", bucket: "WANTS" },
  { id: "hangout_fun", label: "আড্ডা / বিনোদন / গ্যাজেট", bucket: "WANTS" },
  { id: "impulse_other", label: "অন্যান্য ব্যক্তিগত খরচ", bucket: "WANTS" },
  { id: "savings_vault", label: "সঞ্চয় ভল্ট / জরুরি ফান্ড", bucket: "SAVINGS" },
];

export function getMonthKeyFromDate(dateOrIso?: string): string {
  if (!dateOrIso) return getTodayStr().slice(0, 7);
  const clean = dateOrIso.trim();
  if (/^\d{4}-\d{2}/.test(clean)) return clean.slice(0, 7);
  try {
    const d = new Date(clean);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      return `${y}-${m}`;
    }
  } catch {}
  return getTodayStr().slice(0, 7);
}

// সাইকেল শুরুর ১ম ক্লাসের তারিখ থাকলে সেই মাস, নইলে পেইড করার তারিখ অনুযায়ী মাস নির্ধারণ
function resolveCycleStartMonthKey(
  classDates: { date: string }[] | undefined,
  fallbackPaidIso: string
): string {
  if (Array.isArray(classDates) && classDates.length > 0) {
    const sorted = [...classDates]
      .map((d) => (d?.date || "").trim())
      .filter((dt) => /^\d{4}-\d{2}-\d{2}/.test(dt))
      .sort((a, b) => a.localeCompare(b));
    if (sorted.length > 0) {
      return sorted[0].slice(0, 7);
    }
  }
  return getMonthKeyFromDate(fallbackPaidIso);
}

export function formatMonthBn(monthKey: string): string {
  const monthsBn = [
    "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
    "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
  ];
  const [y, m] = monthKey.split("-");
  const idx = Number(m) - 1;
  if (idx >= 0 && idx < 12) return `${monthsBn[idx]} ${y}`;
  return monthKey;
}

export function getRecentMonthKeys(count = 6): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    keys.push(`${y}-${m}`);
  }
  return keys;
}

// নতুন ব্যবহারকারী ও সিস্টেম বোঝার জন্য নিরাপদ স্যান্ডবক্স টেস্ট ডেমো ডেটা
export function buildDemoSandboxData(teacherId: string): {
  expenses: WalletExpense[];
  wishlist: WalletWishlistItem[];
  paidRecords: PaidTuitionRecord[];
} {
  const keys = getRecentMonthKeys(6);
  const sampleIncomes = [12000, 14500, 13000, 15500, 16000, 18000];
  const paidRecords: PaidTuitionRecord[] = [];
  const expenses: WalletExpense[] = [];

  keys.forEach((mKey, idx) => {
    const totalInc = sampleIncomes[idx] || 15000;
    const part1 = Math.round(totalInc * 0.45);
    const part2 = Math.round(totalInc * 0.35);
    const part3 = totalInc - part1 - part2;

    paidRecords.push(
      {
        id: `demo_inc_${mKey}_1`,
        studentName: "তাজুল ইসলাম (SSC)",
        amount: part1,
        paidAt: `${mKey}-08T10:30:00.000Z`,
        monthKey: mKey,
      },
      {
        id: `demo_inc_${mKey}_2`,
        studentName: "সাদিয়া আক্তার (HSC)",
        amount: part2,
        paidAt: `${mKey}-14T16:00:00.000Z`,
        monthKey: mKey,
      },
      {
        id: `demo_inc_${mKey}_3`,
        studentName: "রাফি আহমেদ (Class 9)",
        amount: part3,
        paidAt: `${mKey}-22T18:15:00.000Z`,
        monthKey: mKey,
      }
    );

    const needsAmt = Math.round(totalInc * (idx === 2 ? 0.52 : 0.42));
    const wantsAmt = Math.round(totalInc * (idx === 2 ? 0.36 : 0.22));
    const snackAmt = Math.round(wantsAmt * 0.55);
    const shopAmt = wantsAmt - snackAmt;

    expenses.push(
      {
        id: `demo_exp_${mKey}_1`,
        teacher_id: teacherId,
        amount: needsAmt,
        category: "rent_bills",
        bucket: "NEEDS",
        note: "মেস ভাড়া, বাজার ও যাতায়াত (Demo)",
        expense_date: `${mKey}-05`,
        month_key: mKey,
        created_at: `${mKey}-05T12:00:00.000Z`,
      },
      {
        id: `demo_exp_${mKey}_2`,
        teacher_id: teacherId,
        amount: snackAmt,
        category: "snacks_cafe",
        bucket: "WANTS",
        note: "বিকেলের চা-নাস্তা ও আড্ডা (Demo)",
        expense_date: `${mKey}-12`,
        month_key: mKey,
        created_at: `${mKey}-12T17:30:00.000Z`,
      },
      {
        id: `demo_exp_${mKey}_3`,
        teacher_id: teacherId,
        amount: shopAmt,
        category: "shopping",
        bucket: "WANTS",
        note: "ব্যক্তিগত কেনাকাটা (Demo)",
        expense_date: `${mKey}-19`,
        month_key: mKey,
        created_at: `${mKey}-19T19:00:00.000Z`,
      }
    );
  });

  const currKey = keys[keys.length - 1];
  const wishlist: WalletWishlistItem[] = [
    {
      id: "demo_wish_1",
      teacher_id: teacherId,
      title: "ওয়্যারলেস হেডফোন (Demo)",
      amount: 2400,
      status: "WAITING",
      created_at: `${currKey}-10T14:00:00.000Z`,
    },
    {
      id: "demo_wish_2",
      teacher_id: teacherId,
      title: "স্মার্ট ওয়াচ (Demo)",
      amount: 3500,
      status: "SKIPPED",
      created_at: `${currKey}-04T11:00:00.000Z`,
    },
  ];

  return {
    expenses: expenses.sort((a, b) => b.expense_date.localeCompare(a.expense_date)),
    wishlist,
    paidRecords: paidRecords.sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
  };
}

const EXP_CACHE = "td_wallet_expenses_v1";
const WISH_CACHE = "td_wallet_wishlist_v1";
const PAID_CACHE = "td_wallet_paid_v1";

export function getCachedExpenses(teacherId: string): WalletExpense[] {
  try {
    const raw = localStorage.getItem(`${EXP_CACHE}_${teacherId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setCachedExpenses(teacherId: string, list: WalletExpense[]) {
  try {
    localStorage.setItem(`${EXP_CACHE}_${teacherId}`, JSON.stringify(list));
  } catch {}
}

export function getCachedWishlist(teacherId: string): WalletWishlistItem[] {
  try {
    const raw = localStorage.getItem(`${WISH_CACHE}_${teacherId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setCachedWishlist(teacherId: string, list: WalletWishlistItem[]) {
  try {
    localStorage.setItem(`${WISH_CACHE}_${teacherId}`, JSON.stringify(list));
  } catch {}
}

export function getCachedPaidRecords(teacherId: string): PaidTuitionRecord[] {
  try {
    const raw = localStorage.getItem(`${PAID_CACHE}_${teacherId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function buildMergedPaidRecords(
  students: StudentCycle[],
  archivedPaid: PaidTuitionRecord[]
): PaidTuitionRecord[] {
  const map = new Map<string, PaidTuitionRecord>();
  for (const r of archivedPaid) {
    map.set(r.id, r);
  }
  for (const s of students) {
    if (s.paymentStatus === "PAID") {
      const paidIso = s.paidAt || new Date().toISOString();
      const mKey = resolveCycleStartMonthKey(s.classDates, paidIso);
      const id = `active_${s.id}_c${s.currentCycle || 1}`;
      map.set(id, {
        id,
        studentName: `${s.name} • Cycle #${s.currentCycle || 1}`,
        amount: Number(s.monthlyFee || 0),
        paidAt: paidIso,
        monthKey: mKey,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

export async function syncWalletData(
  teacherId: string,
  students: StudentCycle[]
): Promise<{
  expenses: WalletExpense[];
  wishlist: WalletWishlistItem[];
  paidRecords: PaidTuitionRecord[];
}> {
  let expenses = getCachedExpenses(teacherId);
  let wishlist = getCachedWishlist(teacherId);
  let archivedPaid = getCachedPaidRecords(teacherId);

  try {
    const [expRes, wishRes, recRes] = await Promise.all([
      supabase
        .from("wallet_expenses")
        .select("*")
        .eq("teacher_id", teacherId)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("wallet_wishlist")
        .select("*")
        .eq("teacher_id", teacherId)
        .order("created_at", { ascending: false }),
      supabase
        .from("cycle_receipts")
        .select("id, student_id, cycle_number, monthly_fee, paid_at, created_at, class_dates")
        .eq("teacher_id", teacherId)
        .eq("payment_status", "PAID"),
    ]);

    if (!expRes.error && expRes.data) {
      expenses = expRes.data.map((r: any) => ({
        ...r,
        amount: Number(r.amount || 0),
      }));
      setCachedExpenses(teacherId, expenses);
    }

    if (!wishRes.error && wishRes.data) {
      wishlist = wishRes.data.map((w: any) => ({
        ...w,
        amount: Number(w.amount || 0),
      }));
      setCachedWishlist(teacherId, wishlist);
    }

    if (!recRes.error && recRes.data) {
      const nameById = new Map(students.map((s) => [s.id, s.name]));
      archivedPaid = recRes.data.map((r: any) => {
        const dt = r.paid_at || r.created_at || new Date().toISOString();
        return {
          id: `arch_${r.id}`,
          studentName: `${nameById.get(r.student_id) || "শিক্ষার্থী (আর্কাইভ)"} • Cycle #${Number(r.cycle_number || 1)}`,
          amount: Number(r.monthly_fee || 0),
          paidAt: dt,
          monthKey: resolveCycleStartMonthKey(r.class_dates, dt),
        };
      });
      try {
        localStorage.setItem(`${PAID_CACHE}_${teacherId}`, JSON.stringify(archivedPaid));
      } catch {}
    }
  } catch {}

  return {
    expenses,
    wishlist,
    paidRecords: buildMergedPaidRecords(students, archivedPaid),
  };
}

export async function addWalletExpense(
  teacherId: string,
  input: {
    amount: number;
    category: string;
    bucket: ExpenseBucket;
    note?: string;
    expenseDate: string;
  }
): Promise<WalletExpense[]> {
  const newItem: WalletExpense = {
    id: crypto.randomUUID(),
    teacher_id: teacherId,
    amount: Number(input.amount),
    category: input.category,
    bucket: input.bucket,
    note: input.note?.trim() || "",
    expense_date: input.expenseDate,
    month_key: getMonthKeyFromDate(input.expenseDate),
    created_at: new Date().toISOString(),
  };

  const nextLocal = [newItem, ...getCachedExpenses(teacherId)];
  setCachedExpenses(teacherId, nextLocal);

  try {
    const { data, error } = await supabase
      .from("wallet_expenses")
      .insert({
        id: newItem.id,
        teacher_id: teacherId,
        amount: newItem.amount,
        category: newItem.category,
        bucket: newItem.bucket,
        note: newItem.note || null,
        expense_date: newItem.expense_date,
        month_key: newItem.month_key,
      })
      .select("*")
      .single();
    if (!error && data) {
      const synced = nextLocal.map((x) =>
        x.id === newItem.id ? { ...data, amount: Number(data.amount) } : x
      );
      setCachedExpenses(teacherId, synced);
      return synced;
    }
  } catch {}
  return nextLocal;
}

export async function deleteWalletExpense(
  teacherId: string,
  expenseId: string
): Promise<WalletExpense[]> {
  const nextLocal = getCachedExpenses(teacherId).filter((e) => e.id !== expenseId);
  setCachedExpenses(teacherId, nextLocal);
  try {
    await supabase
      .from("wallet_expenses")
      .delete()
      .eq("id", expenseId)
      .eq("teacher_id", teacherId);
  } catch {}
  return nextLocal;
}

export async function addWishlistItem(
  teacherId: string,
  title: string,
  amount: number
): Promise<WalletWishlistItem[]> {
  const item: WalletWishlistItem = {
    id: crypto.randomUUID(),
    teacher_id: teacherId,
    title: title.trim(),
    amount: Number(amount),
    status: "WAITING",
    created_at: new Date().toISOString(),
  };
  const nextLocal = [item, ...getCachedWishlist(teacherId)];
  setCachedWishlist(teacherId, nextLocal);
  try {
    await supabase.from("wallet_wishlist").insert({
      id: item.id,
      teacher_id: teacherId,
      title: item.title,
      amount: item.amount,
      status: "WAITING",
    });
  } catch {}
  return nextLocal;
}

export async function updateWishlistStatus(
  teacherId: string,
  id: string,
  status: "BOUGHT" | "SKIPPED"
): Promise<WalletWishlistItem[]> {
  const nextLocal = getCachedWishlist(teacherId).map((w) =>
    w.id === id ? { ...w, status } : w
  );
  setCachedWishlist(teacherId, nextLocal);
  try {
    await supabase
      .from("wallet_wishlist")
      .update({ status })
      .eq("id", id)
      .eq("teacher_id", teacherId);
  } catch {}
  return nextLocal;
}