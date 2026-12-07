import { createClient } from "@supabase/supabase-js";
import { StudentCycle, getTodayStr } from "./db";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { flowType: "implicit", detectSessionInUrl: false },
});

const CACHE_KEY = "tuitiondesk_students_cache";
const QUEUE_KEY = "tuitiondesk_sync_queue";

type SyncOp =
  | { type: "ADD_STUDENT"; tempId: string; ts: number; payload: { name: string; classLevel: string; batchName?: string; guardianPhone: string; monthlyFee: number; targetDays: number } }
  | { type: "EDIT_STUDENT"; studentId: string; payload: { name: string; classLevel: string; batchName?: string; guardianPhone: string; monthlyFee: number; targetDays: number } }
  | { type: "ATTENDANCE"; studentId: string; date: string; status: "PRESENT" | "ABSENT"; reason?: string; nextDays: number }
  | { type: "CLEAR_ATTENDANCE"; studentId: string; date: string; nextDays: number }
  | { type: "RESET_CYCLE"; studentId: string }
  | { type: "DELETE_STUDENT"; studentId: string };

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
      } else if (op.type === "RESET_CYCLE") {
        await supabase
          .from("attendance_logs")
          .delete()
          .eq("student_id", op.studentId)
          .eq("teacher_id", teacherId);
        const { error } = await supabase
          .from("students")
          .update({ completed_days: 0 })
          .eq("id", op.studentId)
          .eq("teacher_id", teacherId);
        if (error) throw error;
      }
    } catch {
      remaining.push(op);
      allSynced = false;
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
      .select("student_id, date, status, reason")
      .eq("teacher_id", teacherId)
      .order("date", { ascending: true });

    const todayMap = new Map<string, any>();
    const historyMap = new Map<string, { date: string; status: "PRESENT" | "ABSENT"; reason?: string }[]>();

    for (const l of allLogs || []) {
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
          todayStatus: log ? log.status : "PENDING",
          absentReason: log ? log.reason : undefined,
          classDates: historyMap.get(s.id) || [],
        };
      });

    setCachedStudents(teacherId, mapped);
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
    todayStatus: "PENDING",
    classDates: [],
  });
  setCachedStudents(teacherId, cached);

  q.push({ type: "ADD_STUDENT", tempId, ts: now, payload: data });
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
  reason?: string
): StudentCycle[] {
  const today = getTodayStr();
  const prevStatus = student.todayStatus;

  let nextDays = student.completedDays;
  if (prevStatus !== "PRESENT" && newStatus === "PRESENT") {
    nextDays += 1;
  } else if (prevStatus === "PRESENT" && newStatus !== "PRESENT") {
    nextDays = Math.max(0, nextDays - 1);
  }

  const cached = getCachedStudents(teacherId).map((s) => {
    if (s.id !== student.id) return s;
    const prevDates = (s.classDates || []).filter((d) => d.date !== today);
    prevDates.push({ date: today, status: newStatus, reason });
    return {
      ...s,
      todayStatus: newStatus,
      absentReason: reason,
      completedDays: nextDays,
      classDates: prevDates,
    };
  });
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId).filter(
    (op) => !(op.type === "ATTENDANCE" && op.studentId === student.id && op.date === today)
  );
  q.push({
    type: "ATTENDANCE",
    studentId: student.id,
    date: today,
    status: newStatus,
    reason,
    nextDays,
  });
  setQueue(teacherId, q);
  return cached;
}

export function queueResetCycle(teacherId: string, studentId: string): StudentCycle[] {
  const cached = getCachedStudents(teacherId).map((s) =>
    s.id === studentId ? { ...s, completedDays: 0, todayStatus: "PENDING" as const, classDates: [] } : s
  );
  setCachedStudents(teacherId, cached);

  const q = getQueue(teacherId);
  q.push({ type: "RESET_CYCLE", studentId });
  setQueue(teacherId, q);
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

export function queueClearTodayAttendance(teacherId: string, student: StudentCycle): StudentCycle[] {
  const today = getTodayStr();
  const nextDays = student.todayStatus === "PRESENT" ? Math.max(0, student.completedDays - 1) : student.completedDays;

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
  q.push({ type: "CLEAR_ATTENDANCE", studentId: student.id, date: today, nextDays });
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
  setQueue(teacherId, q);
  return updated;
}