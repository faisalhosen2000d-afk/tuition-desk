export interface DayOption {
  day: number; // 0=Sun .. 6=Sat
  short: string;
}

export const DAY_OPTIONS: DayOption[] = [
  { day: 6, short: "\u09b6\u09a8\u09bf" },
  { day: 0, short: "\u09b0\u09ac\u09bf" },
  { day: 1, short: "\u09b8\u09cb\u09ae" },
  { day: 2, short: "\u09ae\u0999\u09cd\u0997\u09b2" },
  { day: 3, short: "\u09ac\u09c1\u09a7" },
  { day: 4, short: "\u09ac\u09c3\u09b9\u0983" },
  { day: 5, short: "\u09b6\u09c1\u0995\u09cd\u09b0" },
];

const SCHEDULE_KEY = "td_weekly_schedule";

export function getScheduleKey(teacherId: string): string {
  return `${SCHEDULE_KEY}_${teacherId}`;
}

export function getScheduleMap(teacherId: string): Record<string, number[]> {
  try {
    const raw = localStorage.getItem(getScheduleKey(teacherId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveScheduleMap(teacherId: string, map: Record<string, number[]>) {
  try {
    localStorage.setItem(getScheduleKey(teacherId), JSON.stringify(map));
  } catch {}
}

export function setStudentDays(teacherId: string, studentId: string, days: number[]) {
  const map = getScheduleMap(teacherId);
  const clean = Array.from(new Set(days)).filter((d) => d >= 0 && d <= 6);
  if (clean.length > 0) {
    map[`student:${studentId}`] = clean;
  } else {
    delete map[`student:${studentId}`];
  }
  saveScheduleMap(teacherId, map);
  return map;
}

export function setBatchDays(teacherId: string, batchName: string, days: number[]) {
  const name = batchName.trim();
  if (!name) return getScheduleMap(teacherId);
  const map = getScheduleMap(teacherId);
  const clean = Array.from(new Set(days)).filter((d) => d >= 0 && d <= 6);
  if (clean.length > 0) {
    map[`batch:${name}`] = clean;
  } else {
    delete map[`batch:${name}`];
  }
  saveScheduleMap(teacherId, map);
  return map;
}

export function renameBatchSchedule(teacherId: string, oldName: string, newName: string, days?: number[]) {
  const map = getScheduleMap(teacherId);
  const prev = map[`batch:${oldName.trim()}`] || [];
  if (oldName.trim() !== newName.trim()) {
    delete map[`batch:${oldName.trim()}`];
  }
  const finalDays = days !== undefined ? days : prev;
  if (finalDays.length > 0 && newName.trim()) {
    map[`batch:${newName.trim()}`] = Array.from(new Set(finalDays));
  } else if (newName.trim()) {
    delete map[`batch:${newName.trim()}`];
  }
  saveScheduleMap(teacherId, map);
  return map;
}

export function getEffectiveDays(
  map: Record<string, number[]>,
  student: { id: string; batchName?: string }
): number[] {
  const b = (student.batchName || "").trim();
  if (b && Array.isArray(map[`batch:${b}`]) && map[`batch:${b}`].length > 0) {
    return map[`batch:${b}`];
  }
  return map[`student:${student.id}`] || [];
}

export function isScheduledToday(days: number[]): boolean {
  if (!Array.isArray(days) || days.length === 0) return false;
  return days.includes(new Date().getDay());
}