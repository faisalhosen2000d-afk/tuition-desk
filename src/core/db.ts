export type PaymentProvider = "bKash" | "Nagad" | "Rocket" | "Upay";

export interface PaymentAccount {
  method: PaymentProvider;
  number: string;
}

export interface TeacherProfile {
  name: string;
  designation: string;
  phone: string;
  address: string;
  paymentAccounts?: PaymentAccount[];
  paymentMethod?: string;
  paymentNote?: string;
}

export interface ClassLogEntry {
  date: string;
  time?: string;
  status: "PRESENT" | "ABSENT";
  reason?: string;
}

export interface CycleHistoryRecord {
  id: string;
  cycleNumber: number;
  startDate?: string;
  endDate?: string;
  monthlyFee: number;
  targetDays: number;
  completedDays: number;
  ratePerDay: number;
  paymentStatus: "PENDING" | "PAID";
  paidAt?: string;
  classDates: ClassLogEntry[];
  createdAt: string;
}

export interface StudentCycle {
  id: string;
  name: string;
  classLevel: string;
  batchName?: string;
  guardianPhone: string;
  monthlyFee: number;
  targetDays: number;
  completedDays: number;
  currentCycle: number;
  paymentStatus: "PENDING" | "PAID";
  paidAt?: string;
  todayStatus: "PENDING" | "PRESENT" | "ABSENT";
  absentReason?: string;
  classDates?: ClassLogEntry[];
}

export function getTeacherPaymentAccounts(profile: TeacherProfile): PaymentAccount[] {
  if (Array.isArray(profile.paymentAccounts) && profile.paymentAccounts.length > 0) {
    return profile.paymentAccounts.filter((a) => a.number && a.number.trim());
  }
  if (profile.paymentNote && profile.paymentNote.trim()) {
    const m = (profile.paymentMethod || "bKash") as PaymentProvider;
    const valid: PaymentProvider = ["bKash", "Nagad", "Rocket", "Upay"].includes(m)
      ? m
      : "bKash";
    return [{ method: valid, number: profile.paymentNote.trim() }];
  }
  return [];
}

export function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getCurrentTime12h(): string {
  const d = new Date();
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

const BN_DAYS = [
  "\u09b0\u09ac\u09bf\u09ac\u09be\u09b0",
  "\u09b8\u09cb\u09ae\u09ac\u09be\u09b0",
  "\u09ae\u0999\u09cd\u0997\u09b2\u09ac\u09be\u09b0",
  "\u09ac\u09c1\u09a7\u09ac\u09be\u09b0",
  "\u09ac\u09c3\u09b9\u09b8\u09cd\u09aa\u09a4\u09bf\u09ac\u09be\u09b0",
  "\u09b6\u09c1\u0995\u09cd\u09b0\u09ac\u09be\u09b0",
  "\u09b6\u09a8\u09bf\u09ac\u09be\u09b0",
];

const EN_SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function getWeekdayLabels(isoDate: string): { bn: string; enShort: string } {
  try {
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const idx = dt.getDay();
    return { bn: BN_DAYS[idx] || "", enShort: EN_SHORT_DAYS[idx] || "" };
  } catch {
    return { bn: "", enShort: "" };
  }
}
