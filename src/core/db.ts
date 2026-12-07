export interface StudentCycle {
  id: string;
  name: string;
  classLevel: string;
  batchName?: string;
  guardianPhone: string;
  monthlyFee: number;
  targetDays: number;
  completedDays: number;
  todayStatus: "PENDING" | "PRESENT" | "ABSENT";
  absentReason?: string;
  classDates?: { date: string; status: "PRESENT" | "ABSENT"; reason?: string }[];
}

export function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
