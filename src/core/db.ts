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
  classDates: { date: string; status: "PRESENT" | "ABSENT"; reason?: string }[];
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
  classDates?: { date: string; status: "PRESENT" | "ABSENT"; reason?: string }[];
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