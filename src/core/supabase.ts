import { createClient } from "@supabase/supabase-js";
import { StudentCycle, CycleHistoryRecord, TeacherProfile, getTodayStr } from "./db";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { flowType: "implicit", detectSessionInUrl: false },
});

const CACHE_KEY = "tuitiondesk_students_cache";
const QUEUE_KEY = "tuitiondesk_sync_queue";
const HISTORY_CACHE_KEY = "tuitiondesk_cycle_history";
const BATCHES_CACHE_KEY = "tuitiondesk_batches_cache";

export interface SavedBatch {
  name: string;
  classLevel: string;
  targetDays: number;
}

type SyncOp =
  | { type: "ADD_STUDENT"; tempId: string; ts: number; payload: { name: string; classLevel: string; batchName?: string; guardianPhone: string; monthlyFee: number; targetDays: number } }
  | { type: "EDIT_STUDENT"; studentId: string; payload: { name: string; classLevel: string; batchName?: string; guardianPhone: string; monthlyFee: number; targetDays: number } }
  | { type: "ATTENDANCE"; studentId: string; date: string; status: "PRESENT" | "ABSENT"; reason?: string; nextDays: number; cycleNumber: number }
  | { type: "CLEAR_ATTENDANCE"; studentId: string; date: string; nextDays: number; cycleNumber: number }
  | { type: "MARK_PAID"; studentId: string; paidAt: string }
  | { type: "RESET_CYCLE"; studentId: string; archive: Omit<CycleHistoryRecord, "id" | "createdAt">; nextCycle: number }
    | { type: "DELETE_STUDENT"; studentId: string }
  | { type: "UPSERT_BATCH"; name: string; classLevel: string; targetDays: number }
  | { type: "RENAME_BATCH"; oldName: string; newName: string; classLevel: string; targetDays: number }
  | { type: "DELETE_BATCH"; name: string };

export function getCachedStudents(teacherId: string): StudentCycle[] {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}_${teacherId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setCachedStudents(teacherId: string, list: StudentCycle[]) {
  try {
    localStorage.setItem(`${CACHE_KEY}_${teacherId}`, JSON.stringify(list));
  } catch {}
}

function getQueue(teacherId: string): SyncOp[] {
  try {
    const raw = localStorage.getItem(`${QUEUE_KEY}_${teacherId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setQueue(teacherId: string, ops: SyncOp[]) {
  try {
    localStorage.setItem(`${QUEUE_KEY}_${teacherId}`, JSON.stringify(ops));
  } catch {}
}

export function getPendingSyncCount(teacherId: string): number {
  return getQueue(teacherId).length;
}

export function getLocalCycleHistory(studentId: string): CycleHistoryRecord[] {
  try {
    const raw = localStorage.getItem(`${HISTORY_CACHE_KEY}_${studentId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalCycleHistory(studentId: string, list: CycleHistoryRecord[]) {
  try {
    localStorage.setItem(`${HISTORY_CACHE_KEY}_${studentId}`, JSON.stringify(list));
  } catch {}
}

export function getCachedBatches(teacherId: string): SavedBatch[] {
  try {
    const raw = localStorage.getItem(`${BATCHES_CACHE_KEY}_${teacherId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setCachedBatches(teacherId: string, list: SavedBatch[]) {
  try {
    localStorage.setItem(`${BATCHES_CACHE_KEY}_${teacherId}`, JSON.stringify(list));
  } catch {}
}

function upsertLocalBatch(teacherId: string, batch: SavedBatch) {
  const cleanName = batch.name.trim();
  if (!cleanName) return;
  const list = getCachedBatches(teacherId);
  const idx = list.findIndex((b) => b.name === cleanName);
  const entry: SavedBatch = {
    name: cleanName,
    classLevel: batch.classLevel.trim(),
    targetDays: batch.targetDays || 16,
  };
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  setCachedBatches(teacherId, list);
}

export async function fetchStudentCycleHistory(teacherId: string, studentId: string): Promise<CycleHistoryRecord[]> {
  const local = getLocalCycleHistory(studentId);
  try {
    const { data, error } = await supabase
      .from("cycle_receipts")
      .select("*")
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId)
      .order("cycle_number", { ascending: false });

    if (error || !data) return local;

    const mapped: CycleHistoryRecord[] = data.map((r: any) => ({
      id: r.id,
      cycleNumber: Number(r.cycle_number),
      monthlyFee: Number(r.monthly_fee),
      targetDays: Number(r.target_days),
      completedDays: Number(r.completed_days),
      ratePerDay: Number(r.rate_per_day),
      paymentStatus: r.payment_status === "PAID" ? "PAID" : "PENDING",
      paidAt: r.paid_at || undefined,
      classDates: Array.isArray(r.class_dates) ? r.class_dates : [],
      createdAt: r.created_at,
    }));

    const cloudMap = new Map<number, CycleHistoryRecord>();
    for (const l of local) {
      cloudMap.set(l.cycleNumber, l);
    }
    for (const m of mapped) {
      const existing = cloudMap.get(m.cycleNumber);
      if (existing && existing.paymentStatus === "PAID" && m.paymentStatus !== "PAID") {
        cloudMap.set(m.cycleNumber, { ...m, paymentStatus: "PAID", paidAt: existing.paidAt || m.paidAt });
      } else {
        cloudMap.set(m.cycleNumber, m);
      }
    }
    const merged = Array.from(cloudMap.values()).sort((a, b) => b.cycleNumber - a.cycleNumber);
    saveLocalCycleHistory(studentId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function flushSyncQueue(teacherId: string): Promise<boolean> {
  const queue = getQueue(teacherId);
  if (queue.length === 0) return true;

  const remaining: SyncOp[] = [];
  const idMap = new Map<string, string>();
  const batchDeleteIds: string[] = [];
  let allSynced = true;

  for (const rawOp of queue) {
    const op: SyncOp =
      "studentId" in rawOp && idMap.has(rawOp.studentId)
        ? { ...rawOp, studentId: idMap.get(rawOp.studentId)! }
        : rawOp;

        if (op.type === "DELETE_STUDENT") {
      batchDeleteIds.push(op.studentId);
      continue;
    }
    if (op.type === "UPSERT_BATCH") {
      try {
        const { error } = await supabase.from("batches").upsert(
          {
            teacher_id: teacherId,
            name: op.name,
            class_level: op.classLevel,
            target_days: op.targetDays,
          },
          { onConflict: "teacher_id,name" }
        );
        if (error) throw error;
      } catch {
        console.warn("Dropped stuck sync op:", op.type);
        
      }
      continue;
    }
    if (op.type === "RENAME_BATCH") {
      try {
        if (op.oldName !== op.newName) {
          await supabase.from("batches").delete().eq("teacher_id", teacherId).eq("name", op.oldName);
        }
        const { error } = await supabase.from("batches").upsert(
          {
            teacher_id: teacherId,
            name: op.newName,
            class_level: op.classLevel,
            target_days: op.targetDays,
          },
          { onConflict: "teacher_id,name" }
        );
        if (error) throw error;
      } catch {
        console.warn("Dropped stuck sync op:", op.type);
        
      }
      continue;
    }
    if (op.type === "DELETE_BATCH") {
      try {
        const { error } = await supabase
          .from("batches")
          .delete()
          .eq("teacher_id", teacherId)
          .eq("name", op.name);
        if (error) throw error;
      } catch {
        console.warn("Dropped stuck sync op:", op.type);
        
      }
      continue;
    }

    try {
      if (op.type === "ADD_STUDENT") {
        const { data: inserted, error } = await supabase
          .from("students")
          .insert({
            teacher_id: teacherId,
            name: op.payload.name,
            class_level: op.payload.classLevel,
            batch_name: op.payload.batchName || "",
            guardian_phone: op.payload.guardianPhone,
            monthly_fee: op.payload.monthlyFee,
            target_days: op.payload.targetDays,
            completed_days: 0,
            current_cycle: 1,
            payment_status: "PENDING",
          })
          .select("id")
          .single();
        if (error) throw error;
        if (inserted?.id) {
          idMap.set(op.tempId, inserted.id);
        }
      } else if (op.type === "EDIT_STUDENT") {
        const { error } = await supabase
          .from("students")
          .update({
            name: op.payload.name,
            class_level: op.payload.classLevel,
            batch_name: op.payload.batchName || "",
            guardian_phone: op.payload.guardianPhone,
            monthly_fee: op.payload.monthlyFee,
            target_days: op.payload.targetDays,
          })
          .eq("id", op.studentId)
          .eq("teacher_id", teacherId);
        if (error) throw error;
      } else if (op.type === "ATTENDANCE") {
        const { error: logErr } = await supabase.from("attendance_logs").upsert(
          {
            teacher_id: teacherId,
            student_id: op.studentId,
            date: op.date,
            status: op.status,
            reason: op.reason || null,
            cycle_number: op.cycleNumber,
          },
          { onConflict: "student_id,date" }
        );
        if (logErr) {
          if (logErr.code === "23503") continue;
          throw logErr;
        }

        const { error: upErr } = await supabase
          .from("students")
          .update({ completed_days: op.nextDays })
          .eq("id", op.studentId)
          .eq("teacher_id", teacherId);
        if (upErr) throw upErr;
      } else if (op.type === "CLEAR_ATTENDANCE") {
        await supabase
          .from("attendance_logs")
          .delete()
          .eq("student_id", op.studentId)
          .eq("teacher_id", teacherId)
          .eq("date", op.date);
        const { error } = await supabase
          .from("students")
          .update({ completed_days: op.nextDays })
          .eq("id", op.studentId)
          .eq("teacher_id", teacherId);
        if (error) throw error;
      } else if (op.type === "MARK_PAID") {
        const { error } = await supabase
          .from("students")
          .update({ payment_status: "PAID", paid_at: op.paidAt })
          .eq("id", op.studentId)
          .eq("teacher_id", teacherId);
        if (error) throw error;
      } else if (op.type === "RESET_CYCLE") {
        // Ã Â¦â€ Ã Â¦â€”Ã Â§â€¡Ã Â¦Â° Ã Â¦Â®Ã Â¦Â¾Ã Â¦Â¸Ã Â§â€¡Ã Â¦Â° Ã Â¦Â°Ã Â¦Â¿Ã Â¦Â¸Ã Â¦Â¿Ã Â¦Å¸ Ã Â¦â€œ Ã Â¦Â¤Ã Â¦Â¾Ã Â¦Â°Ã Â¦Â¿Ã Â¦â€“Ã Â¦â€”Ã Â§ÂÃ Â¦Â²Ã Â§â€¹ Ã Â¦Â¸Ã Â§ÂÃ Â¦Â¥Ã Â¦Â¾Ã Â§Å¸Ã Â§â‚¬Ã Â¦Â­Ã Â¦Â¾Ã Â¦Â¬Ã Â§â€¡ cycle_receipts Ã Â¦Å¸Ã Â§â€¡Ã Â¦Â¬Ã Â¦Â¿Ã Â¦Â²Ã Â§â€¡ Ã Â¦Â¸Ã Â§â€¡Ã Â¦Â­ Ã Â¦â€¢Ã Â¦Â°Ã Â¦Â¾ (Ã Â¦Â¡Ã Â¦Â¿Ã Â¦Â²Ã Â¦Â¿Ã Â¦Å¸ Ã Â¦Â¨Ã Â§Å¸)
        const { error: archErr } = await supabase.from("cycle_receipts").insert({
          teacher_id: teacherId,
          student_id: op.studentId,
          cycle_number: op.archive.cycleNumber,
          monthly_fee: op.archive.monthlyFee,
          target_days: op.archive.targetDays,
          completed_days: op.archive.completedDays,
          rate_per_day: op.archive.ratePerDay,
          payment_status: op.archive.paymentStatus,
          paid_at: op.archive.paidAt || null,
          class_dates: op.archive.classDates,
        });
        if (archErr) throw archErr;

        const { error } = await supabase
          .from("students")
          .update({
            completed_days: 0,
            current_cycle: op.nextCycle,
            payment_status: "PENDING",
            paid_at: null,
          })
          .eq("id", op.studentId)
          .eq("teacher_id", teacherId);
        if (error) throw error;
      }
    } catch (err: any) {
      const msg = String(err?.message || err?.code || "");
      if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) {
        console.warn("Dropped stuck sync op:", op.type);
      }
    }
  }

  if (batchDeleteIds.length > 0) {
    try {
      await supabase
        .from("attendance_logs")
        .delete()
        .in("student_id", batchDeleteIds)
        .eq("teacher_id", teacherId);
      const { error } = await supabase
        .from("students")
        .delete()
        .in("id", batchDeleteIds)
        .eq("teacher_id", teacherId);
      if (error) throw error;
    } catch {
      for (const id of batchDeleteIds) {
        remaining.push({ type: "DELETE_STUDENT", studentId: id });
      }
      allSynced = false;
    }
  }

  const latestQ = getQueue(teacherId);
  const processedSet = new Set(queue.map((o) => JSON.stringify(o)));
  const newlyAdded = latestQ.filter((o) => !processedSet.has(JSON.stringify(o)));
  setQueue(teacherId, [...remaining, ...newlyAdded]);

  return allSynced;
}

export async function fetchCloudStudents(teacherId: string): Promise<{ students: StudentCycle[]; online: boolean }> {
  try {
    const flushed = await flushSyncQueue(teacherId);
    const today = getTodayStr();
    const { data: students, error: sErr } = await supabase
      .from("students")
      .select("*")
      .eq("teacher_id", teacherId)
      .order("created_at", { ascending: true });

    if (sErr || !students) throw sErr;

    const { data: allLogs } = await supabase
      .from("attendance_logs")
      .select("student_id, date, status, reason, cycle_number")
      .eq("teacher_id", teacherId)
      .order("date", { ascending: true });

    const studentCycleMap = new Map<string, number>();
    for (const s of students) {
      studentCycleMap.set(s.id, Number(s.current_cycle || 1));
    }

    const todayMap = new Map<string, any>();
    const historyMap = new Map<string, { date: string; status: "PRESENT" | "ABSENT"; reason?: string }[]>();

    for (const l of allLogs || []) {
      const activeCycle = studentCycleMap.get(l.student_id) || 1;
      const logCycle = Number(l.cycle_number || 1);
      if (logCycle !== activeCycle) continue;
      if (l.date === today) todayMap.set(l.student_id, l);
      const arr = historyMap.get(l.student_id) || [];
      arr.push({ date: l.date, status: l.status, reason: l.reason || undefined });
      historyMap.set(l.student_id, arr);
    }

    const pendingDeletes = new Set(
      getQueue(teacherId)
        .filter((op): op is Extract<SyncOp, { type: "DELETE_STUDENT" }> => op.type === "DELETE_STUDENT")
        .map((op) => op.studentId)
    );

    const mapped: StudentCycle[] = students
      .filter((s: any) => !pendingDeletes.has(s.id))
      .map((s: any) => {
        const log = todayMap.get(s.id);
        return {
          id: s.id,
          name: s.name,
          classLevel: s.class_level,
          batchName: s.batch_name || "",
          guardianPhone: s.guardian_phone || "",
          monthlyFee: Number(s.monthly_fee),
          targetDays: Number(s.target_days),
          completedDays: Number(s.completed_days),
          currentCycle: Number(s.current_cycle || 1),
          paymentStatus: s.payment_status === "PAID" ? "PAID" : "PENDING",
          paidAt: s.paid_at || undefined,
          todayStatus: log ? log.status : "PENDING",
          absentReason: log ? log.reason : undefined,
          classDates: historyMap.get(s.id) || [],
        };
      });

        setCachedStudents(teacherId, mapped);

    try {
      const { data: cloudBatches, error: bErr } = await supabase
        .from("batches")
        .select("name, class_level, target_days")
        .eq("teacher_id", teacherId)
        .order("created_at", { ascending: true });

      if (!bErr && cloudBatches) {
        const pendingBatchDeletes = new Set(
          getQueue(teacherId)
            .filter((op): op is Extract<SyncOp, { type: "DELETE_BATCH" }> => op.type === "DELETE_BATCH")
            .map((op) => op.name)
        );
        const mergedMap = new Map<string, SavedBatch>();
        for (const cb of cloudBatches) {
          const n = (cb.name || "").trim();
          if (!n || pendingBatchDeletes.has(n)) continue;
          mergedMap.set(n, {
            name: n,
            classLevel: cb.class_level || "",
            targetDays: Number(cb.target_days || 16),
          });
        }
        for (const s of mapped) {
          const n = (s.batchName || "").trim();
          if (!n || pendingBatchDeletes.has(n) || mergedMap.has(n)) continue;
          mergedMap.set(n, {
            name: n,
            classLevel: s.classLevel || "",
            targetDays: s.targetDays || 16,
          });
        }
        setCachedBatches(teacherId, Array.from(mergedMap.values()));
      }
    } catch {}

    return { students: mapped, online: flushed };
  } catch {
    return { students: getCachedStudents(teacherId), online: false };
  }
}

export function queueAddStudent(
  teacherId: string,
  data: {
    name: string;
    classLevel: string;
    batchName?: string;
    guardianPhone: string;
    monthlyFee: number;
    targetDays: number;
  }
): StudentCycle[] {
  const now = Date.now();
  const q = getQueue(teacherId);
  const isDup = q.some(
    (op) =>
      op.type === "ADD_STUDENT" &&
      op.payload.name.trim() === data.name.trim() &&
      op.payload.classLevel.trim() === data.classLevel.trim() &&
      (op.payload.batchName || "").trim() === (data.batchName || "").trim() &&
      now - op.ts < 3000
  );
  if (isDup) return getCachedStudents(teacherId);

  const tempId = crypto.randomUUID();
  const cached = getCachedStudents(teacherId);
  cached.push({
    id: tempId,
    name: data.name.trim(),
    classLevel: data.classLevel.trim(),
    batchName: (data.batchName || "").trim(),
    guardianPhone: data.guardianPhone.trim(),
    monthlyFee: data.monthlyFee,
    targetDays: data.targetDays,
    completedDays: 0,
    currentCycle: 1,
    paymentStatus: "PENDING",
    todayStatus: "PENDING",
    classDates: [],
  });
  setCachedStudents(teacherId, cached);

    q.push({ type: "ADD_STUDENT", tempId, ts: now, payload: data });
  const bName = (data.batchName || "").trim();
  if (bName) {
    upsertLocalBatch(teacherId, { name: bName, classLevel: data.classLevel, targetDays: data.targetDays });
    q.push({ type: "UPSERT_BATCH", name: bName, classLevel: data.classLevel.trim(), targetDays: data.targetDays || 16 });
  }
  setQueue(teacherId, q);
  return cached;
}

export function queueAddBatchStudents(
  teacherId: string,
  batchName: string,
  classLevel: string,
  targetDays: number,
  members: { name: string; guardianPhone: string; monthlyFee: number }[]
): StudentCycle[] {
  let latest = getCachedStudents(teacherId);
  for (const m of members) {
    if (!m.name.trim()) continue;
    latest = queueAddStudent(teacherId, {
      name: m.name.trim(),
      classLevel: classLevel.trim(),
      batchName: batchName.trim(),
      guardianPhone: m.guardianPhone.trim(),
      monthlyFee: Number(m.monthlyFee) || 0,
      targetDays,
    });
  }
  return latest;
}

export function queueEditStudent(
  teacherId: string,
  studentId: string,
  data: {
    name: string;
    classLevel: string;
    batchName?: string;
    guardianPhone: string;
    monthlyFee: number;
    targetDays: number;
  }
): StudentCycle[] {
  const cached = getCachedStudents(teacherId).map((s) =>
    s.id === studentId
      ? {
          ...s,
          name: data.name.trim(),
          classLevel: data.classLevel.trim(),
          batchName: data.batchName !== undefined ? data.batchName.trim() : s.batchName,
          guardianPhone: data.guardianPhone.trim(),
          monthlyFee: data.monthlyFee,
          targetDays: data.targetDays,
        }
      : s
  );
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId);
  const unsyncedAdd = q.find(
    (op): op is Extract<SyncOp, { type: "ADD_STUDENT" }> => op.type === "ADD_STUDENT" && op.tempId === studentId
  );
  if (unsyncedAdd) {
    unsyncedAdd.payload = { ...data };
    setQueue(teacherId, q);
  } else {
    const filtered = q.filter((op) => !(op.type === "EDIT_STUDENT" && op.studentId === studentId));
    filtered.push({ type: "EDIT_STUDENT", studentId, payload: data });
    setQueue(teacherId, filtered);
  }
  return cached;
}

export function queueAttendance(
  teacherId: string,
  student: StudentCycle,
  newStatus: "PRESENT" | "ABSENT",
  reason?: string,
  customDate?: string,
  customTime?: string
): StudentCycle[] {
  const today = getTodayStr();
  const logDate = (customDate && customDate.trim()) ? customDate.trim() : today;
  const isTodayLog = logDate === today;
  const logTime = newStatus === "PRESENT" ? (customTime && customTime.trim() ? customTime.trim() : undefined) : undefined;
  const cycleNumber = student.currentCycle || 1;

  const existingEntry = (student.classDates || []).find((d) => d.date === logDate);
  const prevEntryStatus = existingEntry?.status || (isTodayLog ? student.todayStatus : "PENDING");

  let nextDays = student.completedDays;
  if (prevEntryStatus !== "PRESENT" && newStatus === "PRESENT") {
    nextDays += 1;
  } else if (prevEntryStatus === "PRESENT" && newStatus !== "PRESENT") {
    nextDays = Math.max(0, nextDays - 1);
  }

  const cached = getCachedStudents(teacherId).map((s) => {
    if (s.id !== student.id) return s;
    const prevDates = (s.classDates || []).filter((d) => d.date !== logDate);
    prevDates.push({ date: logDate, time: logTime, status: newStatus, reason });
    return {
      ...s,
      todayStatus: isTodayLog ? newStatus : s.todayStatus,
      absentReason: isTodayLog ? reason : s.absentReason,
      completedDays: nextDays,
      classDates: prevDates,
    };
  });
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId).filter(
    (op) => !(op.type === "ATTENDANCE" && op.studentId === student.id && op.date === logDate)
  );
  q.push({
    type: "ATTENDANCE",
    studentId: student.id,
    date: logDate,
    status: newStatus,
    reason: logTime ? (reason ? `${reason} (${logTime})` : logTime) : reason,
    nextDays,
    cycleNumber,
  });
  setQueue(teacherId, q);
  return cached;
}

const PROFILE_KEY = "tuitiondesk_teacher_profile";

export function getTeacherProfile(teacherId: string, _fallbackEmail?: string): TeacherProfile {
  try {
    const raw = localStorage.getItem(`${PROFILE_KEY}_${teacherId}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  const defaultName = "\u09b6\u09bf\u0995\u09cd\u09b7\u0995 / \u099f\u09bf\u0989\u099f\u09b0";
  return {
    name: defaultName,
    designation: "Private Tutor",
    phone: "",
    address: "",
    paymentNote: "",
  };
}

export function saveTeacherProfile(teacherId: string, profile: TeacherProfile): TeacherProfile {
  try {
    localStorage.setItem(`${PROFILE_KEY}_${teacherId}`, JSON.stringify(profile));
  } catch {}
  return profile;
}

export async function markCycleHistoryPaid(
  teacherId: string,
  studentId: string,
  recordId: string,
  cycleNumber: number
): Promise<CycleHistoryRecord[]> {
  const paidAt = new Date().toISOString();
  const nextLocal = getLocalCycleHistory(studentId).map((h) =>
    h.id === recordId || h.cycleNumber === cycleNumber
      ? { ...h, paymentStatus: "PAID" as const, paidAt }
      : h
  );
  saveLocalCycleHistory(studentId, nextLocal);
  try {
    await supabase
      .from("cycle_receipts")
      .update({ payment_status: "PAID", paid_at: paidAt })
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId)
      .eq("cycle_number", cycleNumber);
  } catch {}
  return nextLocal;
}

export async function fetchAllPendingDues(
  teacherId: string
): Promise<Record<string, { count: number; amount: number }>> {
  const dueMap: Record<string, { count: number; amount: number }> = {};
  try {
    const { data, error } = await supabase
      .from("cycle_receipts")
      .select("student_id, monthly_fee")
      .eq("teacher_id", teacherId)
      .eq("payment_status", "PENDING");
    if (!error && data) {
      for (const row of data) {
        const sid = row.student_id;
        if (!dueMap[sid]) dueMap[sid] = { count: 0, amount: 0 };
        dueMap[sid].count += 1;
        dueMap[sid].amount += Number(row.monthly_fee || 0);
      }
    }
  } catch {}
  return dueMap;
}

export async function deleteCycleHistoryRecord(
  teacherId: string,
  studentId: string,
  recordId: string,
  cycleNumber: number
): Promise<CycleHistoryRecord[]> {
  // Ã Â¦â€¢Ã Â¦Â¿Ã Â¦â€°Ã Â¦Â¤Ã Â§â€¡ Ã Â¦Â¥Ã Â¦Â¾Ã Â¦â€¢Ã Â¦Â¾ Ã Â¦ÂÃ Â¦â€¢Ã Â¦â€¡ Ã Â¦Â¸Ã Â¦Â¾Ã Â¦â€¡Ã Â¦â€¢Ã Â§â€¡Ã Â¦Â²Ã Â§â€¡Ã Â¦Â° Ã Â¦ÂªÃ Â§â€¡Ã Â¦Â¨Ã Â§ÂÃ Â¦Â¡Ã Â¦Â¿Ã Â¦â€š Ã Â¦â€ Ã Â¦Â°Ã Â§ÂÃ Â¦â€¢Ã Â¦Â¾Ã Â¦â€¡Ã Â¦Â­ Ã Â¦â€¦Ã Â¦ÂªÃ Â¦Â¾Ã Â¦Â°Ã Â§â€¡Ã Â¦Â¶Ã Â¦Â¨ Ã Â¦Â¥Ã Â¦Â¾Ã Â¦â€¢Ã Â¦Â²Ã Â§â€¡ Ã Â¦Â¤Ã Â¦Â¾ Ã Â¦Â¬Ã Â¦Â¾Ã Â¦Â¤Ã Â¦Â¿Ã Â¦Â² Ã Â¦â€¢Ã Â¦Â°Ã Â¦Â¾
  const q = getQueue(teacherId).filter(
    (item) => !(item.type === "RESET_CYCLE" && item.studentId === studentId && item.archive.cycleNumber === cycleNumber)
  );
  setQueue(teacherId, q);

  const nextLocal = getLocalCycleHistory(studentId).filter(
    (h) => h.id !== recordId && h.cycleNumber !== cycleNumber
  );
  saveLocalCycleHistory(studentId, nextLocal);

  try {
    await supabase
      .from("cycle_receipts")
      .delete()
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId)
      .eq("cycle_number", cycleNumber);
  } catch {}
  return nextLocal;
}

export function queueMarkPaid(teacherId: string, studentId: string): StudentCycle[] {
  const paidAt = new Date().toISOString();
  const cached = getCachedStudents(teacherId).map((s) =>
    s.id === studentId ? { ...s, paymentStatus: "PAID" as const, paidAt } : s
  );
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId).filter(
    (op) => !(op.type === "MARK_PAID" && op.studentId === studentId)
  );
  q.push({ type: "MARK_PAID", studentId, paidAt });
  setQueue(teacherId, q);
  return cached;
}

export function queueUndoPaid(teacherId: string, studentId: string): StudentCycle[] {
  const cached = getCachedStudents(teacherId).map((s) =>
    s.id === studentId ? { ...s, paymentStatus: "PENDING" as const, paidAt: undefined } : s
  );
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId).filter(
    (op) => !(op.type === "MARK_PAID" && op.studentId === studentId)
  );
  setQueue(teacherId, q);
  void supabase
    .from("students")
    .update({ payment_status: "PENDING", paid_at: null })
    .eq("id", studentId)
    .eq("teacher_id", teacherId);
  return cached;
}

export function queueResetCycle(teacherId: string, studentId: string): StudentCycle[] {
  const all = getCachedStudents(teacherId);
  const target = all.find((s) => s.id === studentId);
  const currentCycle = target?.currentCycle || 1;
  const nextCycle = currentCycle + 1;
  const ratePerDay =
    target && target.targetDays > 0
      ? Math.round((target.monthlyFee / target.targetDays) * 100) / 100
      : 0;

  const archiveEntry: CycleHistoryRecord = {
    id: crypto.randomUUID(),
    cycleNumber: currentCycle,
    monthlyFee: target?.monthlyFee || 0,
    targetDays: target?.targetDays || 0,
    completedDays: target?.completedDays || 0,
    ratePerDay,
    paymentStatus: target?.paymentStatus || "PENDING",
    paidAt: target?.paidAt,
    classDates: target?.classDates || [],
    createdAt: new Date().toISOString(),
  };

  const prevHistory = getLocalCycleHistory(studentId).filter((h) => h.cycleNumber !== currentCycle);
  saveLocalCycleHistory(studentId, [archiveEntry, ...prevHistory]);

  const cached = all.map((s) =>
    s.id === studentId
      ? {
          ...s,
          completedDays: 0,
          currentCycle: nextCycle,
          paymentStatus: "PENDING" as const,
          paidAt: undefined,
          todayStatus: "PENDING" as const,
          absentReason: undefined,
          classDates: [],
        }
      : s
  );
  setCachedStudents(teacherId, cached);

  // Ã Â¦â€œÃ Â¦â€¡ Ã Â¦Â¶Ã Â¦Â¿Ã Â¦â€¢Ã Â§ÂÃ Â¦Â·Ã Â¦Â¾Ã Â¦Â°Ã Â§ÂÃ Â¦Â¥Ã Â§â‚¬Ã Â¦Â° Ã Â¦â€ Ã Â¦â€”Ã Â§â€¡Ã Â¦Â° Ã Â¦ÂªÃ Â§â€¡Ã Â¦Â¨Ã Â§ÂÃ Â¦Â¡Ã Â¦Â¿Ã Â¦â€š Ã Â¦â€¦Ã Â¦ÂªÃ Â¦Â¾Ã Â¦Â°Ã Â§â€¡Ã Â¦Â¶Ã Â¦Â¨ Ã Â¦Â¸Ã Â¦Â°Ã Â¦Â¿Ã Â§Å¸Ã Â§â€¡ Ã Â¦Â¨Ã Â¦Â¤Ã Â§ÂÃ Â¦Â¨ Ã Â¦Â°Ã Â¦Â¿Ã Â¦Â¸Ã Â§â€¡Ã Â¦Å¸ Ã Â¦â€¦Ã Â¦ÂªÃ Â¦Â¾Ã Â¦Â°Ã Â§â€¡Ã Â¦Â¶Ã Â¦Â¨ Ã Â¦Â¯Ã Â§â€¹Ã Â¦â€” Ã Â¦â€¢Ã Â¦Â°Ã Â¦Â¾
  const q = getQueue(teacherId).filter(
    (op) => !("studentId" in op && op.studentId === studentId && (op.type === "ATTENDANCE" || op.type === "CLEAR_ATTENDANCE" || op.type === "MARK_PAID"))
  );
  q.push({
    type: "RESET_CYCLE",
    studentId,
    archive: {
      cycleNumber: archiveEntry.cycleNumber,
      monthlyFee: archiveEntry.monthlyFee,
      targetDays: archiveEntry.targetDays,
      completedDays: archiveEntry.completedDays,
      ratePerDay: archiveEntry.ratePerDay,
      paymentStatus: archiveEntry.paymentStatus,
      paidAt: archiveEntry.paidAt,
      classDates: archiveEntry.classDates,
    },
    nextCycle,
  });
    setQueue(teacherId, q);
  void (async () => {
    try {
      await supabase
        .from("students")
        .update({
          completed_days: 0,
          current_cycle: nextCycle,
          payment_status: "PENDING",
          paid_at: null,
        })
        .eq("id", studentId)
        .eq("teacher_id", teacherId);
    } catch {}
    await flushSyncQueue(teacherId);
  })();
  return cached;
}

export function queueDeleteStudent(teacherId: string, studentId: string): StudentCycle[] {
  const cached = getCachedStudents(teacherId).filter((s) => s.id !== studentId);
  setCachedStudents(teacherId, cached);

  const existingQ = getQueue(teacherId);
  const wasUnsyncedTemp = existingQ.some((op) => op.type === "ADD_STUDENT" && op.tempId === studentId);
  const cleanedQ = existingQ.filter((op) => {
    if (op.type === "ADD_STUDENT" && op.tempId === studentId) return false;
    if ("studentId" in op && op.studentId === studentId) return false;
    return true;
  });

  if (!wasUnsyncedTemp) {
    cleanedQ.push({ type: "DELETE_STUDENT", studentId });
  }
  setQueue(teacherId, cleanedQ);
  return cached;
}

export function queueBulkDeleteStudents(teacherId: string, studentIds: string[]): StudentCycle[] {
  const idSet = new Set(studentIds);
  const cached = getCachedStudents(teacherId).filter((s) => !idSet.has(s.id));
  setCachedStudents(teacherId, cached);

  const existingQ = getQueue(teacherId);
  const unsyncedTempIds = new Set(
    existingQ
      .filter((op): op is Extract<SyncOp, { type: "ADD_STUDENT" }> => op.type === "ADD_STUDENT" && idSet.has(op.tempId))
      .map((op) => op.tempId)
  );

  const cleanedQ = existingQ.filter((op) => {
    if (op.type === "ADD_STUDENT" && idSet.has(op.tempId)) return false;
    if ("studentId" in op && idSet.has(op.studentId)) return false;
    return true;
  });

  for (const id of studentIds) {
    if (!unsyncedTempIds.has(id)) {
      cleanedQ.push({ type: "DELETE_STUDENT", studentId: id });
    }
  }
  setQueue(teacherId, cleanedQ);
  return cached;
}

export function queueDeleteAttendanceEntry(
  teacherId: string,
  student: StudentCycle,
  targetDate: string
): StudentCycle[] {
  const today = getTodayStr();
  const isTodayLog = targetDate === today;
  const existingEntry = (student.classDates || []).find((d) => d.date === targetDate);
  const wasPresent = existingEntry ? existingEntry.status === "PRESENT" : (isTodayLog && student.todayStatus === "PRESENT");
  const nextDays = wasPresent ? Math.max(0, student.completedDays - 1) : student.completedDays;
  const cycleNumber = student.currentCycle || 1;

  const cached = getCachedStudents(teacherId).map((s) => {
    if (s.id !== student.id) return s;
    return {
      ...s,
      todayStatus: isTodayLog ? ("PENDING" as const) : s.todayStatus,
      absentReason: isTodayLog ? undefined : s.absentReason,
      completedDays: nextDays,
      classDates: (s.classDates || []).filter((d) => d.date !== targetDate),
    };
  });
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId).filter(
    (op) => !((op.type === "ATTENDANCE" || op.type === "CLEAR_ATTENDANCE") && op.studentId === student.id && op.date === targetDate)
  );
  q.push({ type: "CLEAR_ATTENDANCE", studentId: student.id, date: targetDate, nextDays, cycleNumber });
  setQueue(teacherId, q);
  return cached;
}

export function queueEditAttendanceEntry(
  teacherId: string,
  student: StudentCycle,
  oldDate: string,
  newDate: string,
  newTime?: string
): StudentCycle[] {
  const cleanNewDate = newDate.trim() || oldDate;
  const cleanNewTime = newTime && newTime.trim() ? newTime.trim() : undefined;
  const existingEntry = (student.classDates || []).find((d) => d.date === oldDate);
  const status = existingEntry?.status || "PRESENT";
  const reason = existingEntry?.reason;

  let latest = getCachedStudents(teacherId);
  if (cleanNewDate !== oldDate) {
    latest = queueDeleteAttendanceEntry(teacherId, student, oldDate);
    const updatedStudent = latest.find((s) => s.id === student.id) || student;
    latest = queueAttendance(teacherId, updatedStudent, status, reason, cleanNewDate, cleanNewTime);
  } else {
    latest = queueAttendance(teacherId, student, status, reason, cleanNewDate, cleanNewTime);
  }
  return latest;
}

export function queueClearTodayAttendance(teacherId: string, student: StudentCycle): StudentCycle[] {
  const today = getTodayStr();
  const nextDays = student.todayStatus === "PRESENT" ? Math.max(0, student.completedDays - 1) : student.completedDays;
  const cycleNumber = student.currentCycle || 1;

  const cached = getCachedStudents(teacherId).map((s) => {
    if (s.id !== student.id) return s;
    return {
      ...s,
      todayStatus: "PENDING" as const,
      absentReason: undefined,
      completedDays: nextDays,
      classDates: (s.classDates || []).filter((d) => d.date !== today),
    };
  });
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId).filter(
    (op) => !((op.type === "ATTENDANCE" || op.type === "CLEAR_ATTENDANCE") && op.studentId === student.id && op.date === today)
  );
  q.push({ type: "CLEAR_ATTENDANCE", studentId: student.id, date: today, nextDays, cycleNumber });
  setQueue(teacherId, q);
  return cached;
}

export function queueUpdateBatch(
  teacherId: string,
  oldBatchName: string,
  newBatchName: string,
  classLevel: string,
  targetDays: number
): StudentCycle[] {
  const cleanNewName = newBatchName.trim() || oldBatchName;
  const cached = getCachedStudents(teacherId);
  const targetMembers = cached.filter((s) => (s.batchName || "").trim() === oldBatchName);

  const updated = cached.map((s) => {
    if ((s.batchName || "").trim() !== oldBatchName) return s;
    return {
      ...s,
      batchName: cleanNewName,
      classLevel: classLevel.trim() || s.classLevel,
      targetDays: targetDays || s.targetDays,
    };
  });
  setCachedStudents(teacherId, updated);

  const q = getQueue(teacherId);
  for (const m of targetMembers) {
        q.push({
      type: "EDIT_STUDENT",
      studentId: m.id,
      payload: {
        name: m.name,
        classLevel: classLevel.trim() || m.classLevel,
        batchName: cleanNewName,
        guardianPhone: m.guardianPhone,
        monthlyFee: m.monthlyFee,
        targetDays: targetDays || m.targetDays,
      },
    });
  }
  const nextBatches = getCachedBatches(teacherId).filter((b) => b.name !== oldBatchName && b.name !== cleanNewName);
  nextBatches.push({
    name: cleanNewName,
    classLevel: classLevel.trim(),
    targetDays: targetDays || 16,
  });
  setCachedBatches(teacherId, nextBatches);
  q.push({
    type: "RENAME_BATCH",
    oldName: oldBatchName,
    newName: cleanNewName,
    classLevel: classLevel.trim(),
    targetDays: targetDays || 16,
  });
  setQueue(teacherId, q);
  return updated;
}

export function queueDeleteBatch(teacherId: string, batchName: string, memberIds: string[]): StudentCycle[] {
  const cleanName = batchName.trim();
  const updatedStudents = memberIds.length > 0 ? queueBulkDeleteStudents(teacherId, memberIds) : getCachedStudents(teacherId);
  const nextBatches = getCachedBatches(teacherId).filter((b) => b.name !== cleanName);
  setCachedBatches(teacherId, nextBatches);

  const q = getQueue(teacherId).filter(
    (op) =>
      !(op.type === "UPSERT_BATCH" && op.name === cleanName) &&
      !(op.type === "RENAME_BATCH" && op.newName === cleanName)
  );
  q.push({ type: "DELETE_BATCH", name: cleanName });
  setQueue(teacherId, q);
  return updatedStudents;
}




