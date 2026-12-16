import { WalletPage } from "./modules/wallet/WalletPage";
import { PremiumSelect } from "./components/PremiumSelect";
import { openUrl } from "@tauri-apps/plugin-opener";
import "./App.css";
import appLogo from "../src-tauri/icons/icon.png";
import { useEffect, useState, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import {
  Plus, Check, X, MessageCircle, Sun, Moon, Calendar,
  Sparkles, Receipt,
  DownloadCloud, Trash2, Pencil, BookOpen, RefreshCw, CheckSquare, Square, WifiOff, CloudCheck,
  Users, User, ChevronDown, ChevronUp, UserPlus, RotateCcw, Clock, Award, AlarmClock, BellRing, Settings, Search, Wallet, ArrowRight, Undo2
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
export interface AlarmPopupPayload {
  title: string;
  time_label: string;
  total_count: number;
  present_names: string[];
  absent_names: string[];
  pending_names: string[];
  summary_text: string;
  is_test: boolean;
}
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { Session } from "@supabase/supabase-js";
import { StudentCycle, TeacherProfile, getTodayStr, getWeekdayLabels } from "./core/db";
import {
  supabase,
  getCachedStudents,
  getCachedBatches,
  SavedBatch,
  fetchCloudStudents,
  flushSyncQueue,
  getPendingSyncCount,
  queueAddStudent,
  queueAddBatchStudents,
  queueEditStudent, queueUpdateBatch,
  queueAttendance, queueClearTodayAttendance,
  queueDeleteAttendanceEntry,
  queueEditAttendanceEntry,
  queueMarkPaid,
  queueUndoPaid,
  queueResetCycle,
  queueDeleteStudent,
  queueDeleteBatch,
  queueBulkDeleteStudents,
  getTeacherProfile,
  saveTeacherProfile,
  fetchAllPendingDues,
} from "./core/supabase";
import { checkForAppUpdateDetailed, getCurrentAppVersion, UpdateInfo } from "./core/updater";
const ReceiptModal = lazy(() => import("./modules/receipts/ReceiptModal").then((m) => ({ default: m.ReceiptModal })));
import type { SettingsTab } from "./modules/settings/SettingsModal";
const SettingsModal = lazy(() => import("./modules/settings/SettingsModal").then((m) => ({ default: m.SettingsModal })));
import { AuthScreen } from "./modules/auth/AuthScreen";
const SendHomeworkModal = lazy(() => import("./modules/homework/SendHomeworkModal").then((m) => ({ default: m.SendHomeworkModal })));
import { DAY_OPTIONS, getScheduleMap, setStudentDays, setBatchDays, renameBatchSchedule, getEffectiveDays, isScheduledToday } from "./core/schedule";

const formatBnReadableDate = (iso: string) => {
  const bnDigits = ["\u09e6", "\u09e7", "\u09e8", "\u09e9", "\u09ea", "\u09eb", "\u09ec", "\u09ed", "\u09ee", "\u09ef"];
  const bnMonths = ["\u099c\u09be\u09a8\u09c1", "\u09ab\u09c7\u09ac", "\u09ae\u09be\u09b0\u09cd\u099a", "\u098f\u09aa\u09cd\u09b0\u09bf\u09b2", "\u09ae\u09c7", "\u099c\u09c1\u09a8", "\u099c\u09c1\u09b2\u09be\u0987", "\u0986\u0997\u09b8\u09cd\u099f", "\u09b8\u09c7\u09aa\u09cd\u099f\u09c7", "\u0985\u0995\u09cd\u099f\u09cb", "\u09a8\u09ad\u09c7", "\u09a1\u09bf\u09b8\u09c7"];
  const toBnNum = (v: number | string) => String(v).replace(/\d/g, (d) => bnDigits[Number(d)]);
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return iso;
  const [y, m, d] = parts;
  return `${toBnNum(d)} ${bnMonths[m - 1] || ""} ${toBnNum(y)}`;
};

const ABSENT_REASONS = [
  "\u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 \u0985\u09b8\u09c1\u09b8\u09cd\u09a5 / \u09ac\u09cd\u09af\u09b8\u09cd\u09a4",
  "\u0986\u09ae\u09bf \u09ac\u09cd\u09af\u09b8\u09cd\u09a4 \u099b\u09bf\u09b2\u09be\u09ae",
  "\u09b8\u09b0\u0995\u09be\u09b0\u09bf / \u09aa\u09be\u09b0\u09bf\u09ac\u09be\u09b0\u09bf\u0995 \u099b\u09c1\u099f\u09bf",
];

const u = (s: string) => JSON.parse(`"${s}"`);



export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [minSplashDone, setMinSplashDone] = useState(false);
  const [students, setStudents] = useState<StudentCycle[]>([]);
  const [savedBatches, setSavedBatches] = useState<SavedBatch[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [pendingSync, setPendingSync] = useState<number>(0);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addToBatchPreset, setAddToBatchPreset] = useState<{ batchName: string; classLevel: string; targetDays: number } | null>(null);
  const [expandedBatches, setExpandedBatches] = useState<Record<string, boolean>>({});
  const [absentModalId, setAbsentModalId] = useState<string | null>(null);
  const [classLogModal, setClassLogModal] = useState<{
    mode: "single" | "batch";
    student?: StudentCycle;
    batchName?: string;
    members?: StudentCycle[];
  } | null>(null);
  const [customReason, setCustomReason] = useState("");
  const [receiptStudent, setReceiptStudent] = useState<StudentCycle | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile>({ name: "Teacher", designation: "Private Tutor", phone: "", address: "", paymentNote: "" });
  const [pendingDues, setPendingDues] = useState<Record<string, { count: number; amount: number }>>({});
  const [scheduleMap, setScheduleMap] = useState<Record<string, number[]>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "today" | "pending" | "due">("all");
  const [undoToast, setUndoToast] = useState<{ label: string; targets: StudentCycle[] } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [batchWaQueue, setBatchWaQueue] = useState<{
    batchName: string;
    members: StudentCycle[];
    index: number;
  } | null>(null);

  const triggerUndoToast = useCallback((label: string, targets: StudentCycle[]) => {
    if (targets.length === 0) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ label, targets });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 5200);
  }, []);
  const [showWalletPage, setShowWalletPage] = useState(false);
  const [homeworkStudent, setHomeworkStudent] = useState<StudentCycle | null>(null);
  const [editStudent, setEditStudent] = useState<StudentCycle | null>(null);
  const [editBatchTarget, setEditBatchTarget] = useState<{ batchName: string; classLevel: string; targetDays: number } | null>(null);
  const [bulkDeleteScope, setBulkDeleteScope] = useState<"global" | string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: "single"; student: StudentCycle }
    | { mode: "bulk"; ids: string[] }
    | { mode: "batch"; batchName: string; ids: string[] }
    | null
  >(null);

  useEffect(() => {
    if (!deleteTarget) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && !el.closest("[data-delete-popover]")) {
        setDeleteTarget(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [deleteTarget]);

  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);

  const [appVersion, setAppVersion] = useState("0.1.2");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusMsg, setUpdateStatusMsg] = useState<string | null>(null);
  const [updateErrorMsg, setUpdateErrorMsg] = useState<string | null>(null);

  const [alarmTime, setAlarmTime] = useState(() => localStorage.getItem("td_alarm_time") || "21:00");
  const [alarmEnabled, setAlarmEnabled] = useState(() => localStorage.getItem("td_alarm_enabled") !== "false");
  const [alarmRepeatMin, setAlarmRepeatMin] = useState(() => {
    const saved = Number(localStorage.getItem("td_alarm_repeat_min") || "5");
    return [1, 5, 10, 15].includes(saved) ? saved : 5;
  });
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [alarmBannerText, setAlarmBannerText] = useState<string | null>(null);
  const [openSettingsModal, setOpenSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("profile");
  const openSettingsAt = (tab: SettingsTab) => { setSettingsTab(tab); setOpenSettingsModal(true); };
  const [bgTrayPermitted, setBgTrayPermitted] = useState(true);
  useEffect(() => {
    invoke<{ bg_tray_enabled: boolean }>("get_system_settings").then((res) => { if (res) setBgTrayPermitted(res.bg_tray_enabled); }).catch(() => {});
  }, []);
  const lastAlarmFireRef = useRef<number>(0);
  const studentsRef = useRef<StudentCycle[]>([]);
  studentsRef.current = students;
  const alarmEnabledRef = useRef(alarmEnabled);
  alarmEnabledRef.current = alarmEnabled;
  const alarmTimeRef = useRef(alarmTime);
  alarmTimeRef.current = alarmTime;
  const alarmRepeatMinRef = useRef(alarmRepeatMin);
  alarmRepeatMinRef.current = alarmRepeatMin;

  const playAlarmChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const notes = [880, 1174.66, 1318.51];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.14);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.14 + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.14);
        osc.stop(ctx.currentTime + i * 0.14 + 0.38);
      });
    } catch {
      // ignore audio context block
    }
  }, []);

  const format12Hour = useCallback((hhmm: string) => {
    const [hRaw, mRaw] = (hhmm || "21:00").split(":").map(Number);
    const h24 = Number.isNaN(hRaw) ? 21 : hRaw;
    const min = Number.isNaN(mRaw) ? 0 : mRaw;
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return {
      h12,
      min,
      period,
      label: `${String(h12).padStart(2, "0")}:${String(min).padStart(2, "0")} ${period}`,
    };
  }, []);

  const buildAlarmPayload = useCallback(
    (isTest: boolean): AlarmPopupPayload => {
      const all = studentsRef.current;
      const present = all.filter((s) => s.todayStatus === "PRESENT").map((s) => s.name);
      const absent = all.filter((s) => s.todayStatus === "ABSENT").map((s) => s.name);
      const pending = all.filter((s) => s.todayStatus === "PENDING").map((s) => s.name);
      const timeLabel = format12Hour(alarmTimeRef.current).label;

      let summary = "";
      if (all.length === 0) {
        summary = u("\u0986\u099c\u0995\u09c7 \u0995\u09cb\u09a8\u09cb \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 \u09af\u09cb\u0997 \u0995\u09b0\u09be \u09a8\u09c7\u0987\u0964");
      } else {
        const parts: string[] = [];
        if (pending.length > 0) parts.push(`${u("\u09ac\u09be\u0995\u09bf")} (${pending.length}): ${pending.join(", ")}`);
        if (present.length > 0) parts.push(`${u("\u09aa\u09dc\u09be\u09a8\u09cb \u09b9\u09df\u09c7\u099b\u09c7")} (${present.length}): ${present.join(", ")}`);
        if (absent.length > 0) parts.push(`${u("\u09aa\u09dc\u09be\u09a8\u09cb \u09b9\u09df\u09a8\u09bf")} (${absent.length}): ${absent.join(", ")}`);
        summary = `${u("\u09ae\u09cb\u099f")} ${all.length} ${u("\u099c\u09a8\u09c7\u09b0 \u09ae\u09a7\u09cd\u09af\u09c7")} • ` + parts.join(" | ");
      }

      return {
        title: `TuitionDesk Alarm (${timeLabel})`,
        time_label: timeLabel,
        total_count: all.length,
        present_names: present,
        absent_names: absent,
        pending_names: pending,
        summary_text: summary,
        is_test: isTest,
      };
    },
    [format12Hour]
  );

  const update12HourParts = (h12: number, min: number, period: "AM" | "PM") => {
    let h24 = h12 % 12;
    if (period === "PM") h24 += 12;
    const val = `${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
    setAlarmTime(val);
    alarmTimeRef.current = val;
    setAlarmEnabled(true);
    alarmEnabledRef.current = true;
    localStorage.setItem("td_alarm_time", val);
    localStorage.setItem("td_alarm_enabled", "true");
    localStorage.removeItem(`alarm_dismissed_${new Date().toDateString()}`);
    lastAlarmFireRef.current = 0;
    setAlarmRinging(false);
  };

  const themeTimerRef = useRef<number | null>(null);

  const applyThemeDom = useCallback((nextDark: boolean) => {
    const root = document.documentElement;
    const bg = nextDark ? "#131416" : "#F7F6F2";
    root.classList.toggle("dark", nextDark);
    root.style.colorScheme = nextDark ? "dark" : "light";
    root.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    localStorage.setItem("theme", nextDark ? "dark" : "light");
    localStorage.setItem("td_theme", nextDark ? "dark" : "light");
    (window as unknown as { AndroidTheme?: { setDark?: (d: boolean) => void } }).AndroidTheme?.setDark?.(nextDark);
    setDark(nextDark);
  }, []);

  const handleSmoothThemeToggle = () => {
    const nextDark = !dark;
    if (themeTimerRef.current) {
      window.clearTimeout(themeTimerRef.current);
      themeTimerRef.current = null;
    }
    document.documentElement.classList.remove("theme-switching");

    const docWithTransition = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };

    if (typeof docWithTransition.startViewTransition === "function") {
      docWithTransition.startViewTransition(() => {
        applyThemeDom(nextDark);
      });
    } else {
      applyThemeDom(nextDark);
    }
  };
  const handleManualUpdateCheck = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateStatusMsg(null);
    setUpdateErrorMsg(null);
    const res = await checkForAppUpdateDetailed();
    setAppVersion(res.currentVersion);
    setCheckingUpdate(false);
    if (res.update) {
      setUpdateInfo(res.update);
      setUpdateStatusMsg(`\u09a8\u09a4\u09c1\u09a8 \u09ad\u09be\u09b0\u09cd\u09b8\u09a8 \u0989\u09aa\u09b2\u09ac\u09cd\u09a7: v${res.update.version}`);
    } else if (res.error) {
      setUpdateErrorMsg(res.error);
    } else {
      setUpdateStatusMsg("\u0986\u09aa\u09a8\u09bf \u09b8\u09b0\u09cd\u09ac\u09b6\u09c7\u09b7 \u09ad\u09be\u09b0\u09cd\u09b8\u09a8 (Up to date) \u09ac\u09cd\u09af\u09ac\u09b9\u09be\u09b0 \u0995\u09b0\u099b\u09c7\u09a8\u0964");
    }
  }, []);
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");

  useEffect(() => {
    const bg = dark ? "#131416" : "#F7F6F2";
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    localStorage.setItem("theme", dark ? "dark" : "light");

    let themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement("meta");
      themeMeta.setAttribute("name", "theme-color");
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute("content", bg);
    try {
      (window as any).AndroidTheme?.setDark(dark);
    } catch {}
  }, [dark]);

  useEffect(() => {
    const t = setTimeout(() => setMinSplashDone(true), 1050);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const syncNow = useCallback(async () => {
    if (!session?.user) return;
    const uid = session.user.id;
    setPendingSync(getPendingSyncCount(uid));
    setSyncing(true);
    try {
      await flushSyncQueue(uid);
      const res = await fetchCloudStudents(uid);
      setStudents(res.students);
      setSavedBatches(getCachedBatches(uid));
      setIsOnline(res.online);
      setPendingSync(getPendingSyncCount(uid));
    } finally {
      setSyncing(false);
    }
  }, [session]);

  const loadStudents = useCallback(async () => {
    if (!session?.user) return;
    const uid = session.user.id;
    setTeacherProfile(getTeacherProfile(uid, session.user.email));
    setScheduleMap(getScheduleMap(uid));
    void fetchAllPendingDues(uid).then(setPendingDues);
    setStudents(getCachedStudents(uid));
    setSavedBatches(getCachedBatches(uid));
    setPendingSync(getPendingSyncCount(uid));
    await syncNow();
  }, [session, syncNow]);

  useEffect(() => {
    if (session?.user) {
      loadStudents();
    } else {
      setStudents([]);
      setSavedBatches([]);
    }
  }, [session, loadStudents]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncNow]);

  useEffect(() => {
    getCurrentAppVersion().then(setAppVersion);
    checkForAppUpdateDetailed().then((res) => {
      setAppVersion(res.currentVersion);
      if (res.update) setUpdateInfo(res.update);
    });

    const fireAlarmAlert = async (isTest: boolean) => {
      const payload = buildAlarmPayload(isTest);
      setAlarmBannerText(`${payload.time_label}${isTest ? " (Test)" : ""} — ${payload.summary_text}`);

      try {
        await invoke("trigger_native_alarm", { payload });
      } catch {
        playAlarmChime();
        try {
          let granted = await isPermissionGranted();
          if (!granted) {
            const perm = await requestPermission();
            granted = perm === "granted";
          }
          if (granted) {
            sendNotification({ title: payload.title, body: payload.summary_text });
          }
        } catch {
          // ignore
        }
      }
    };

    const checkReminder = async () => {
      if (!alarmEnabledRef.current) return;
      const currentTarget = alarmTimeRef.current;
      const now = new Date();
      const [targetH, targetM] = currentTarget.split(":").map(Number);
      if (Number.isNaN(targetH) || Number.isNaN(targetM)) return;

      const todayKey = now.toDateString();
      if (localStorage.getItem(`alarm_dismissed_${todayKey}`) === currentTarget) return;

      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = targetH * 60 + targetM;
      const diffMins = nowMinutes - targetMinutes;

      if (diffMins >= 0 && diffMins <= 180) {
        const nowMs = Date.now();
        const repeatMs = alarmRepeatMinRef.current * 60 * 1000;
        if (lastAlarmFireRef.current === 0 || nowMs - lastAlarmFireRef.current >= repeatMs) {
          lastAlarmFireRef.current = nowMs;
          setAlarmRinging(true);
          if (!("__TAURI_INTERNALS__" in window)) { await fireAlarmAlert(false); }
        }
      }
    };

    const unlistenTick = listen("tick-alarm-check", () => {
      void checkReminder();
    });

    const unlistenDismiss = listen("alarm-dismissed", () => {
      setAlarmRinging(false);
      setAlarmBannerText(null);
      localStorage.setItem(`alarm_dismissed_${new Date().toDateString()}`, alarmTimeRef.current);
    });

    const syncAndroidDismissOnFocus = () => {
      const androidAlarm = (window as any).AndroidAlarm;
      if (androidAlarm?.isDismissedToday && androidAlarm.isDismissedToday()) {
        setAlarmRinging(false);
        setAlarmBannerText(null);
        localStorage.setItem(`alarm_dismissed_${new Date().toDateString()}`, alarmTimeRef.current);
      }
    };

    window.addEventListener("focus", syncAndroidDismissOnFocus);
    document.addEventListener("visibilitychange", syncAndroidDismissOnFocus);

    const timer = setInterval(() => {
      void checkReminder();
    }, 2000);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncAndroidDismissOnFocus);
      document.removeEventListener("visibilitychange", syncAndroidDismissOnFocus);
      void unlistenTick.then((fn) => fn());
      void unlistenDismiss.then((fn) => fn());
    };
  }, [buildAlarmPayload, playAlarmChime]);

  const handleUpdateBatch = async (
    oldBatchName: string,
    newBatchName: string,
    classLevel: string,
    targetDays: number,
    classDays?: number[]
  ) => {
    if (!session?.user) return;
    const updated = queueUpdateBatch(session.user.id, oldBatchName, newBatchName, classLevel, targetDays);
    setStudents(updated);
    setSavedBatches(getCachedBatches(session.user.id));
    setScheduleMap(renameBatchSchedule(session.user.id, oldBatchName, newBatchName, classDays));
    setExpandedBatches((prev) => {
      const next = { ...prev };
      if (oldBatchName !== newBatchName.trim()) {
        next[newBatchName.trim()] = next[oldBatchName] ?? true;
        delete next[oldBatchName];
      }
      return next;
    });
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleEditStudent = async (
    studentId: string,
    data: { name: string; classLevel: string; batchName?: string; guardianPhone: string; monthlyFee: number; targetDays: number; classDays?: number[] }
  ) => {
    if (!session?.user) return;
    const updated = queueEditStudent(session.user.id, studentId, data);
    setStudents(updated);
    if (data.classDays !== undefined) {
      setScheduleMap(setStudentDays(session.user.id, studentId, data.classDays));
    }
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleAddStudent = async (data: {
    name: string;
    classLevel: string;
    batchName?: string;
    guardianPhone: string;
    monthlyFee: number;
    targetDays: number;
    classDays?: number[];
  }) => {
    if (!session?.user) return;
    const prevIds = new Set(students.map((x) => x.id));
    const updated = queueAddStudent(session.user.id, data);
    setStudents(updated);
    const created = updated.find((x) => !prevIds.has(x.id));
    if (created && data.classDays && data.classDays.length > 0) {
      setScheduleMap(setStudentDays(session.user.id, created.id, data.classDays));
    }
    setSavedBatches(getCachedBatches(session.user.id));
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleAddBatch = async (
    batchName: string,
    classLevel: string,
    targetDays: number,
    members: { name: string; guardianPhone: string; monthlyFee: number }[],
    classDays?: number[]
  ) => {
    if (!session?.user) return;
    const updated = queueAddBatchStudents(session.user.id, batchName, classLevel, targetDays, members);
    setStudents(updated);
    if (classDays && classDays.length > 0) {
      setScheduleMap(setBatchDays(session.user.id, batchName, classDays));
    }
    setSavedBatches(getCachedBatches(session.user.id));
    setExpandedBatches((prev) => ({ ...prev, [batchName.trim()]: true }));
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

    const handleMarkPresent = async (student: StudentCycle, customDate?: string, customTime?: string) => {
    if (!session?.user) return;
    const targetDate = customDate || getTodayStr();
    if (targetDate === getTodayStr() && student.todayStatus !== "PENDING") return;
    if (absentModalId === student.id) setAbsentModalId(null);
    const updated = queueAttendance(session.user.id, student, "PRESENT", undefined, targetDate, customTime);
    setStudents(updated);
    const updatedItem = updated.find((x) => x.id === student.id);
    if (updatedItem) {
      const timeTag = customTime ? ` (${customTime})` : "";
      triggerUndoToast(`${student.name} — \u09aa\u09dc\u09bf\u09df\u09c7\u099b\u09bf${timeTag}`, [updatedItem]);
    }
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleUnlockToday = async (student: StudentCycle) => {
    if (!session?.user) return;
    const updated = queueClearTodayAttendance(session.user.id, student);
    setStudents(updated);
    setAbsentModalId(null);
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleMarkBatchPresent = async (members: StudentCycle[], customDate?: string, customTime?: string) => {
    setAbsentModalId(null);
    if (!session?.user) return;
    const targetDate = customDate || getTodayStr();
    const isToday = targetDate === getTodayStr();
    const changedIds: string[] = [];
    let latest = students;
    for (const m of members) {
      if (!isToday || m.todayStatus === "PENDING") {
        latest = queueAttendance(session.user.id, m, "PRESENT", undefined, targetDate, customTime);
        changedIds.push(m.id);
      }
    }
    setStudents(latest);
    const updatedTargets = latest.filter((x) => changedIds.includes(x.id));
    if (updatedTargets.length > 0) {
      const timeTag = customTime ? ` (${customTime})` : "";
      triggerUndoToast(
        `${updatedTargets.length} \u099c\u09a8 \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 — \u09aa\u09dc\u09bf\u09df\u09c7\u099b\u09bf${timeTag}`,
        updatedTargets
      );
    }
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleAbsentSubmit = async (studentId: string, reason: string) => {
    if (!session?.user || !reason.trim()) return;
    const target = students.find((s) => s.id === studentId);
    if (!target || target.todayStatus !== "PENDING") return;
    const updated = queueAttendance(session.user.id, target, "ABSENT", reason.trim());
    setStudents(updated);
    const updatedItem = updated.find((x) => x.id === studentId);
    if (updatedItem) {
      triggerUndoToast(`${target.name} — \u09aa\u09dc\u09be\u0987\u09a8\u09bf`, [updatedItem]);
    }
    setAbsentModalId(null);
    setCustomReason("");
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleUndoToastAction = async () => {
    if (!session?.user || !undoToast) return;
    let latest = students;
    for (const t of undoToast.targets) {
      const current = latest.find((x) => x.id === t.id) || t;
      if (current.todayStatus !== "PENDING") {
        latest = queueClearTodayAttendance(session.user.id, current);
      }
    }
    setStudents(latest);
    setUndoToast(null);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };
  const handleMarkPaid = async (studentId: string) => {
    if (!session?.user) return;
    const updated = queueMarkPaid(session.user.id, studentId);
    setStudents(updated);
    setReceiptStudent((prev) => (prev && prev.id === studentId ? updated.find((u) => u.id === studentId) || prev : prev));
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleUndoPaid = async (studentId: string) => {
    if (!session?.user) return;
    const updated = queueUndoPaid(session.user.id, studentId);
    setStudents(updated);
    setReceiptStudent((prev) => (prev && prev.id === studentId ? updated.find((u) => u.id === studentId) || prev : prev));
    setPendingSync(getPendingSyncCount(session.user.id));
  };

  const handleResetCycle = async (studentId: string) => {
    if (!session?.user) return;
    const updated = queueResetCycle(session.user.id, studentId);
    setStudents(updated);
    setReceiptStudent((prev) => (prev && prev.id === studentId ? updated.find((u) => u.id === studentId) || prev : prev));
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const confirmDeleteAction = async () => {
    if (!session?.user || !deleteTarget) return;
    if (deleteTarget.mode === "single") {
      const updated = queueDeleteStudent(session.user.id, deleteTarget.student.id);
      setStudents(updated);
        } else if (deleteTarget.mode === "batch") {
      const updated = queueDeleteBatch(session.user.id, deleteTarget.batchName, deleteTarget.ids);
      setStudents(updated);
      setSavedBatches(getCachedBatches(session.user.id));
    } else {
      const updated = queueBulkDeleteStudents(session.user.id, deleteTarget.ids);
      setStudents(updated);
      setSelectedIds([]);
      setBulkDeleteScope(null);
    }
    setDeleteTarget(null);
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const handleImmediateBulkDelete = async (ids: string[]) => {
    if (!session?.user || ids.length === 0) return;
    const updated = queueBulkDeleteStudents(session.user.id, ids);
    setStudents(updated);
    setSelectedIds([]);
    setBulkDeleteScope(null);
    setDeleteTarget(null);
    setPendingSync(getPendingSyncCount(session.user.id));
    void syncNow();
  };

  const toggleSelectStudent = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };


  useEffect(() => {
    const payload = buildAlarmPayload(false);
    const dismissed =
      localStorage.getItem(`alarm_dismissed_${new Date().toDateString()}`) === alarmTime;
    const androidAlarm = (window as any).AndroidAlarm;
    if (androidAlarm && typeof androidAlarm.syncAlarm === "function") {
      androidAlarm.syncAlarm(
        alarmEnabled,
        alarmTime,
        alarmRepeatMin,
        dismissed,
        payload.title,
        payload.summary_text
      );
    }
    void invoke("sync_alarm_config", {
      enabled: alarmEnabled,
      time: alarmTime,
      repeatMin: alarmRepeatMin,
      dismissed,
      payload,
    }).catch(() => {});
  }, [alarmEnabled, alarmTime, alarmRepeatMin, alarmRinging, students, buildAlarmPayload]);

  useEffect(() => {
    const unlistenRustTrigger = listen("alarm-triggered-from-rust", () => {
      const payload = buildAlarmPayload(false);
      setAlarmRinging(true);
      setAlarmBannerText(`${payload.time_label} — ${payload.summary_text}`);
    });
    return () => {
      void unlistenRustTrigger.then((fn) => fn());
    };
  }, [buildAlarmPayload]);
  const handleTestNotification = async () => {
    const payload = buildAlarmPayload(true);
    setAlarmBannerText(`${payload.time_label} (Test) — ${payload.summary_text}`);
    const androidAlarm = (window as any).AndroidAlarm;
    if (androidAlarm && typeof androidAlarm.triggerNow === "function") {
      androidAlarm.triggerNow(payload.title, payload.summary_text);
      return;
    }
    try {
      await invoke("trigger_native_alarm", { payload });
    } catch {
      playAlarmChime();
    }
  };

  const getWhatsAppUrl = (s: StudentCycle) => {
    const digits = (s.guardianPhone || "").replace(/[^0-9]/g, "");
    const cleanPhone =
      digits.length === 11 && digits.startsWith("01")
        ? `88${digits}`
        : digits.length === 10 && digits.startsWith("1")
        ? `880${digits}`
        : digits;
    const todayIso = getTodayStr();
    const todayLog = (s.classDates || []).find((d) => d.date === todayIso);
    const wdBn = getWeekdayLabels(todayIso).bn;
    const timePart = todayLog?.time ? ` (${wdBn}, ${formatBnReadableDate(todayIso)} | \u09b8\u09ae\u09df: ${todayLog.time})` : ` (${wdBn}, ${formatBnReadableDate(todayIso)})`;
    const statusText =
      s.todayStatus === "PRESENT"
        ? `${u("\u0986\u099c\u0995\u09c7\u09b0 \u0995\u09cd\u09b2\u09be\u09b8 \u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8 \u09b9\u09df\u09c7\u099b\u09c7")}${timePart}\u0964`
        : `${u("\u0986\u099c\u0995\u09c7\u09b0 \u0995\u09cd\u09b2\u09be\u09b8 \u09b9\u09df\u09a8\u09bf (\u0995\u09be\u09b0\u09a3: ")}${s.absentReason || ""}).`;
    const msg = `${u("\u0986\u09b8\u09b8\u09be\u09b2\u09be\u09ae\u09c1 \u0986\u09b2\u09be\u0987\u0995\u09c1\u09ae, ")}${s.name}${u("-\u098f\u09b0 ")}${statusText} ${u("\u099a\u09b2\u09a4\u09bf \u09ae\u09be\u09b8\u09c7 \u09ae\u09cb\u099f ")}${s.completedDays}/${s.targetDays} ${u("\u09a6\u09bf\u09a8 \u0995\u09cd\u09b2\u09be\u09b8 \u09b9\u09df\u09c7\u099b\u09c7\u0964")}`;
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  };
  // Separate single students and batch groups with Search + Status Filtering
  const { singleStudents, batchGroups, todayScheduledCount, dueOrCompleteCount, totalDueAmount } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let scheduledToday = 0;
    let dueCount = 0;
    let dueMoney = 0;

    for (const s of students) {
      const days = getEffectiveDays(scheduleMap, s);
      if (isScheduledToday(days)) scheduledToday++;
      const archivedDue = pendingDues[s.id]?.amount || 0;
      const isCycleDue = s.completedDays >= s.targetDays && s.paymentStatus !== "PAID";
      if (archivedDue > 0 || s.completedDays >= s.targetDays) {
        dueCount++;
      }
      dueMoney += archivedDue + (isCycleDue ? Number(s.monthlyFee) || 0 : 0);
    }

    const matchesStudent = (s: StudentCycle) => {
      if (q) {
        const hay = `${s.name} ${s.classLevel} ${s.batchName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter === "today") {
        return isScheduledToday(getEffectiveDays(scheduleMap, s));
      }
      if (statusFilter === "pending") {
        return s.todayStatus === "PENDING";
      }
      if (statusFilter === "due") {
        return (pendingDues[s.id]?.count || 0) > 0 || s.completedDays >= s.targetDays;
      }
      return true;
    };

    const singles: StudentCycle[] = [];
    const batchMap = new Map<string, StudentCycle[]>();
    const metaMap = new Map<string, SavedBatch>();

    for (const sb of savedBatches) {
      const n = sb.name.trim();
      if (n) {
        metaMap.set(n, sb);
        if (!batchMap.has(n)) batchMap.set(n, []);
      }
    }

    for (const s of students) {
      const b = (s.batchName || "").trim();
      if (!b) {
        if (matchesStudent(s)) singles.push(s);
      } else {
        const list = batchMap.get(b) || [];
        list.push(s);
        batchMap.set(b, list);
      }
    }

    const batches = Array.from(batchMap.entries())
      .map(([batchName, members]) => {
        const meta = metaMap.get(batchName);
        const classLevel = members[0]?.classLevel || meta?.classLevel || "";
        const targetDays = members[0]?.targetDays || meta?.targetDays || 16;
        const batchDays = scheduleMap[`batch:${batchName}`] || [];
        const filteredMembers = members.filter(matchesStudent);
        const batchMatchesQuery = q && `${batchName} ${classLevel}`.toLowerCase().includes(q);
        const isDefaultView = !q && statusFilter === "all";
        const keepBatch =
          isDefaultView ||
          filteredMembers.length > 0 ||
          (batchMatchesQuery && statusFilter === "all") ||
          (!q && statusFilter === "today" && members.length === 0 && isScheduledToday(batchDays));

        return {
          batchName,
          classLevel,
          targetDays,
          batchDays,
          members: batchMatchesQuery && statusFilter === "all" ? members : filteredMembers,
          keepBatch,
        };
      })
      .filter((b) => b.keepBatch);

    return {
      singleStudents: singles,
      batchGroups: batches,
      todayScheduledCount: scheduledToday,
      dueOrCompleteCount: dueCount,
      totalDueAmount: dueMoney,
    };
  }, [students, savedBatches, searchQuery, statusFilter, scheduleMap, pendingDues]);
  if (authLoading || !minSplashDone) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-app)] text-[var(--text-main)] px-6 transition-opacity duration-300">
        <div className="animate-logo-zoom flex flex-col items-center">
          <div className="w-24 h-24 rounded-3xl overflow-hidden shadow-xl ring-4 ring-[var(--accent)]/20 mb-4 bg-white">
            <img src={appLogo} alt="TuitionDesk" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">TuitionDesk</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {u("\\u099f\\u09bf\\u099a\\u09be\\u09b0\\u09cd\\u09b8 \\u099f\\u09bf\\u0989\\u09b6\\u09a8 \\u09ae\\u09cd\\u09af\\u09be\\u09a8\\u09c7\\u099c\\u09be\\u09b0")}
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <AuthScreen dark={dark} onToggleTheme={() => setDark(!dark)} />;
  }

  const pendingCount = students.filter((s) => s.todayStatus === "PENDING").length;

  const renderStudentCard = (s: StudentCycle, compact = false) => {
    const pct = Math.min(100, Math.round((s.completedDays / s.targetDays) * 100));
    const isCycleComplete = s.completedDays >= s.targetDays;

    return (
      <div
        key={s.id}
        className={`animate-card-in card-lift ${compact ? "p-3.5 sm:p-4 rounded-xl bg-[var(--bg-subtle)]" : "p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)]"} border transition-all ${
          isCycleComplete ? "border-amber-500/60" : "border-[var(--border-card)]"
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2.5">
              {(bulkDeleteScope === "global" || (Boolean(s.batchName?.trim()) && bulkDeleteScope === s.batchName?.trim())) && (
                <button
                  type="button"
                  onClick={() => toggleSelectStudent(s.id)}
                  className="text-rose-600 hover:opacity-80"
                >
                  {selectedIds.includes(s.id) ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-[var(--text-muted)]" />}
                </button>
              )}
              <h3 className={`${compact ? "text-base" : "text-lg"} font-semibold`}>{s.name}</h3>
              {pendingDues[s.id]?.count > 0 && (<span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-extrabold">{u("\u09ac\u0995\u09c7\u09df\u09be")} {pendingDues[s.id].count} ({u("\u09f3")}{pendingDues[s.id].amount})</span>)}
              {!compact && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-muted)]">
                  {s.classLevel}
                </span>
              )}
              {isCycleComplete && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-medium">
                  <Sparkles className="w-3 h-3" /> {u("\\u09ae\\u09be\\u09b8 \\u09aa\\u09c2\\u09b0\\u09cd\\u09a3!")}
                </span>
              )}
            </div>

            <div className="mt-2.5">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--text-muted)]">
                  {u("\\u099a\\u09b2\\u09a4\\u09bf \\u09ae\\u09be\\u09b8\\u09c7\\u09b0 \\u0985\\u0997\\u09cd\\u09b0\\u0997\\u09a4\\u09bf")}
                </span>
                <span className="font-semibold">
                  {s.completedDays} / {s.targetDays} {u("\\u09a6\\u09bf\\u09a8")} ({pct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--border-card)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isCycleComplete ? "bg-amber-500" : "bg-[var(--accent)]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2 w-full lg:w-auto shrink-0">
            {/* Row 1: Primary Class Attendance & Update Actions */}
            <div className="flex items-center gap-2">
              <button
                disabled={s.todayStatus !== "PENDING"}
                onClick={() => setClassLogModal({ mode: "single", student: s })}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all duration-150 active:scale-95 ${
                  s.todayStatus === "PRESENT"
                    ? "bg-[var(--accent)] text-white border-[var(--accent)] shadow-xs cursor-not-allowed"
                    : s.todayStatus === "ABSENT"
                    ? "bg-[var(--bg-subtle)] border-[var(--border-card)] opacity-40 cursor-not-allowed"
                    : "bg-[var(--bg-subtle)] border-[var(--border-card)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                }`}
              >
                <Check className="w-4 h-4" strokeWidth={2.6} /> {u("\u09aa\u09dc\u09bf\u09df\u09c7\u099b\u09bf")}
              </button>

              <button
                disabled={s.todayStatus !== "PENDING"}
                onClick={() => {
                  setAbsentModalId(absentModalId === s.id ? null : s.id);
                  setCustomReason("");
                }}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all duration-150 active:scale-95 ${
                  s.todayStatus === "ABSENT"
                    ? "bg-rose-600 text-white border-rose-600 shadow-xs cursor-not-allowed"
                    : s.todayStatus === "PRESENT"
                    ? "bg-[var(--bg-subtle)] border-[var(--border-card)] opacity-40 cursor-not-allowed"
                    : "bg-[var(--bg-subtle)] border-[var(--border-card)] hover:border-rose-500/60 hover:bg-rose-500/10 cursor-pointer"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={2.6} /> {u("\u09aa\u09dc\u09be\u0987\u09a8\u09bf")}
              </button>

              {s.todayStatus !== "PENDING" && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const raw = getWhatsAppUrl(s);
                      const url = raw.includes("https://wa.me/")
                        ? raw.replace("https://wa.me/", "whatsapp://send?phone=").replace("?text=", "&text=")
                        : raw.replace("https://api.whatsapp.com/send?text=", "whatsapp://send?text=");
                      void openUrl(url).catch(() => window.open(raw, "_blank", "noopener,noreferrer"));
                    }}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#25D366] hover:bg-[#20BD5A] text-white shadow-xs transition-all duration-150 active:scale-95 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={2.4} /> {u("\u0986\u09aa\u09a1\u09c7\u099f \u09aa\u09be\u09a0\u09be\u09a8")}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleUnlockToday(s)}
                    title={u("\u0986\u099c\u0995\u09c7\u09b0 \u0985\u09cd\u09af\u09be\u099f\u09c7\u09a8\u09cd\u09a1\u09c7\u09a8\u09cd\u09b8 \u09b8\u0982\u09b6\u09cb\u09a7\u09a8 \u0995\u09b0\u09c1\u09a8")}
                    className="p-2 rounded-xl text-xs font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/20 transition-all duration-150 active:scale-95 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" strokeWidth={2.4} />
                  </button>
                </>
              )}
            </div>

            {/* Row 2: Secondary Tools */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => setHomeworkStudent(s)}
                className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:border-[var(--accent)] transition-all duration-150 active:scale-95 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={2.3} /> {u("\u09aa\u09dc\u09be/\u09ab\u09be\u0987\u09b2")}
              </button>

              <button
                disabled={s.completedDays <= 0}
                onClick={() => setReceiptStudent(s)}
                title={s.completedDays <= 0 ? u("\u0985\u09a8\u09cd\u09a4\u09a4 \u09e7 \u09a6\u09bf\u09a8 \u09aa\u09dc\u09be\u09a8\u09cb \u09b9\u09b2\u09c7 \u09b0\u09bf\u09b8\u09bf\u099f \u0996\u09c1\u09b2\u09ac\u09c7") : ""}
                className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all duration-150 active:scale-95 ${
                  s.completedDays <= 0
                    ? "bg-[var(--bg-subtle)] border-[var(--border-card)] opacity-40 cursor-not-allowed"
                    : "bg-[var(--bg-subtle)] border-[var(--border-card)] hover:border-[var(--accent)] cursor-pointer"
                }`}
              >
                <Receipt className="w-3.5 h-3.5 text-indigo-500" strokeWidth={2.3} /> {u("\u09b0\u09bf\u09b8\u09bf\u099f")}
              </button>

              <button
                onClick={() => setEditStudent(s)}
                title={u("\u09a4\u09a5\u09cd\u09af \u098f\u09a1\u09bf\u099f \u0995\u09b0\u09c1\u09a8")}
                className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:border-[var(--accent)] transition-all duration-150 active:scale-95 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-sky-500" strokeWidth={2.3} /> {u("\u098f\u09a1\u09bf\u099f")}
              </button>

              <div className="relative flex" data-delete-popover>
                <button
                  onClick={() =>
                    setDeleteTarget(
                      deleteTarget?.mode === "single" && deleteTarget.student.id === s.id
                        ? null
                        : { mode: "single", student: s }
                    )
                  }
                  title={u("\u09a1\u09bf\u09b2\u09bf\u099f \u0995\u09b0\u09c1\u09a8")}
                  className="w-full flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 transition-all duration-150 active:scale-95 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={2.3} /> {u("\u09a1\u09bf\u09b2\u09bf\u099f")}
                </button>

                {deleteTarget?.mode === "single" && deleteTarget.student.id === s.id && (
                  <div className="animate-dropdown-pop absolute right-0 bottom-full mb-2 w-60 p-3.5 rounded-xl bg-[var(--bg-card)] text-[var(--text-main)] border border-[var(--border-card)] shadow-xl z-40">
                    <p className="text-xs font-medium leading-snug mb-3">
                      {u("\u09b8\u09cd\u09a5\u09be\u09df\u09c0\u09ad\u09be\u09ac\u09c7 \u09a1\u09bf\u09b2\u09bf\u099f \u0995\u09b0\u09ac\u09c7\u09a8? \u09a1\u09be\\u099f\u09be\u09ac\u09c7\u099c \u09a5\u09c7\u0995\u09c7\u0993 \u09ae\u09c1\u099b\u09c7 \u09af\u09be\u09ac\u09c7\u0964")}
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(null)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] hover:opacity-80 active:scale-95"
                      >
                        {u("\u09ac\u09be\u09a4\u09bf\u09b2")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void confirmDeleteAction()}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 text-white hover:opacity-90 active:scale-95"
                      >
                        {u("\u09b9\u09cd\u09af\u09be\u0981, \u09a1\u09bf\u09b2\u09bf\u099f \u0995\u09b0\u09c1\u09a8")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>        </div>

        {absentModalId === s.id && (
          <div className="animate-dropdown-pop mt-4 pt-4 border-t border-[var(--border-card)] flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-muted)] mr-1">
              {u("\\u0995\\u09be\\u09b0\\u09a3:")}
            </span>
            {ABSENT_REASONS.map((reason) => (
              <button
                key={reason}
                onClick={() => handleAbsentSubmit(s.id, reason)}
                className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:border-[var(--accent)]"
              >
                {reason}
              </button>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAbsentSubmit(s.id, customReason);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={u("\\u0985\\u09a8\\u09cd\\u09af \\u0995\\u09be\\u09b0\\u09a3...")}
                className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg text-xs bg-[var(--accent)] text-white"
              >
                {u("\\u09b8\\u09c7\\u09ad")}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }} className="min-h-screen px-3.5 sm:px-6 sm:py-8 pb-10 max-w-5xl mx-auto overflow-x-hidden">
      {updateInfo && (
        <div className="mb-6 flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl bg-[var(--accent)] text-white shadow-sm">
          <div className="flex items-center gap-3">
            <DownloadCloud className="w-5 h-5 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold">
                {u("\\u09a8\\u09a4\\u09c1\\u09a8 \\u0986\\u09aa\\u09a1\\u09c7\\u099f \\u0989\\u09aa\\u09b2\\u09ac\\u09cd\\u09a7")} (v{updateInfo.version})
              </span>
            </div>
          </div>
          {updateProgress !== null ? (
            <span className="text-xs font-medium bg-white/20 px-3 py-1.5 rounded-xl">
              {u("\\u09a1\\u09be\\u0989\\u09a8\\u09b2\\u09cb\\u09a1 \\u09b9\\u099a\\u09cd\\u099b\\u09c7...")} {updateProgress}%
            </span>
          ) : (
            <button
              onClick={() => updateInfo.installAndRelaunch((pct) => setUpdateProgress(pct))}
              className="px-4 py-1.5 rounded-xl bg-white text-[var(--accent)] text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              {u("\\u098f\\u0996\\u09a8\\u0987 \\u0986\\u09aa\\u09a1\\u09c7\\u099f \\u0995\\u09b0\\u09c1\\u09a8")}
            </button>
          )}
        </div>
      )}

      {showWalletPage && session?.user ? (
        <WalletPage
          teacherId={session.user.id}
          students={students}
          onBack={() => setShowWalletPage(false)}
        />
      ) : (
      <>      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 mb-6 sm:mb-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">TuitionDesk</h1>
            {isOnline && pendingSync === 0 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CloudCheck className="w-3.5 h-3.5" strokeWidth={2.4} /> Cloud Synced
              </span>
            ) : isOnline ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <RefreshCw className="w-3 h-3 animate-spin" /> Syncing ({pendingSync})...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <WifiOff className="w-3.5 h-3.5" strokeWidth={2.4} /> Offline ({pendingSync} pending)
              </span>
            )}
          </div>
          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] mt-0.5 truncate max-w-[90vw] sm:max-w-none">
            <span className="font-semibold text-[var(--text-main)]">{teacherProfile.name}</span> &bull;{" "}
            {new Date().toLocaleDateString("bn-BD", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full sm:w-auto">

          {/* 1. Mini Alarm Status Pill */}
          <button
            type="button"
            onClick={() => openSettingsAt("alarm")}
            title={u("\u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u09b8\u09c7\u099f\u09bf\u0982\u09b8")}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border text-[11px] sm:text-xs whitespace-nowrap font-extrabold transition-all active:scale-95 cursor-pointer ${
              alarmRinging
                ? "border-rose-500 bg-rose-500 text-white animate-pulse"
                : alarmEnabled
                ? "border-[var(--border-card)] bg-[var(--bg-card)] hover:border-[var(--accent)] text-[var(--text-main)]"
                : "border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-75"
            }`}
          >
            <AlarmClock className={`w-3.5 h-3.5 ${alarmRinging ? "text-white" : "text-[var(--accent)]"}`} strokeWidth={2.5} />
            <span>{alarmEnabled ? format12Hour(alarmTime).label : "OFF"}</span>
          </button>

          {/* 2. Smooth Sun/Moon Theme Toggle */}
          <button
            type="button"
            data-theme-toggle onClick={handleSmoothThemeToggle}
            title={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label="Toggle Dark Mode"
            className={`group relative w-[64px] h-[34px] rounded-full p-1 border transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-90 cursor-pointer overflow-hidden shadow-inner ${
              dark
                ? "bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#312E81] border-indigo-500/40"
                : "bg-gradient-to-r from-[#38BDF8] via-[#7DD3FC] to-[#BAE6FD] border-sky-300"
            }`}
          >
            <span
              className={`pointer-events-none absolute right-2 top-2 w-3.5 h-1.5 rounded-full bg-white/90 transition-all duration-500 ${
                dark ? "opacity-0 translate-y-3 scale-50" : "opacity-95 translate-y-0 scale-100"
              }`}
            />
            <span
              className={`pointer-events-none absolute right-3.5 bottom-1.5 w-2.5 h-1 rounded-full bg-white/75 transition-all duration-500 ${
                dark ? "opacity-0 translate-y-3 scale-50" : "opacity-90 translate-y-0 scale-100"
              }`}
            />
            <span
              className={`pointer-events-none absolute left-2.5 top-2 w-1 h-1 rounded-full bg-amber-200 animate-twinkle transition-all duration-500 ${
                dark ? "opacity-100 scale-100" : "opacity-0 -translate-y-2 scale-0"
              }`}
            />
            <span
              className={`pointer-events-none absolute left-5 bottom-2 w-1.5 h-1.5 rounded-full bg-indigo-200 animate-twinkle transition-all duration-500 ${
                dark ? "opacity-90 scale-100" : "opacity-0 -translate-y-2 scale-0"
              }`}
            />
            <span
              className={`pointer-events-none absolute left-3.5 bottom-3 w-0.5 h-0.5 rounded-full bg-white transition-all duration-500 ${
                dark ? "opacity-80 scale-100" : "opacity-0 scale-0"
              }`}
            />
            <span
              className={`relative z-10 flex items-center justify-center w-[24px] h-[24px] rounded-full shadow-md transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                dark
                  ? "translate-x-[30px] bg-gradient-to-br from-slate-100 to-indigo-200 text-indigo-900 shadow-indigo-500/30"
                  : "translate-x-0 bg-gradient-to-br from-amber-300 to-orange-400 text-white shadow-amber-500/40"
              }`}
            >
              <Sun
                className={`w-3.5 h-3.5 transition-all duration-500 ${
                  dark
                    ? "opacity-0 -rotate-90 scale-0 absolute"
                    : "opacity-100 rotate-0 scale-100"
                }`}
                strokeWidth={2.6}
              />
              <Moon
                className={`w-3.5 h-3.5 transition-all duration-500 ${
                  dark
                    ? "opacity-100 rotate-0 scale-100"
                    : "opacity-0 rotate-90 scale-0 absolute"
                }`}
                strokeWidth={2.6}
              />
            </span>
          </button>

          {/* 2.5 Smart Wallet & Money Management Button */}
          <button
            type="button"
            onClick={() => setShowWalletPage(true)}
            title={u("\u09b8\u09cd\u09ae\u09be\u09b0\u09cd\u099f \u0993\u09df\u09be\u09b2\u09c7\u099f \u0993 \u09b8\u099e\u09cd\u099a\u09df (Wallet)")}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/18 text-[11px] sm:text-xs whitespace-nowrap font-extrabold text-emerald-700 dark:text-emerald-300 transition-all active:scale-95 cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={2.4} />
            <span>{u("\u0993\u09df\u09be\u09b2\u09c7\u099f")}</span>
          </button>

          {/* 3. Unified Settings Button */}
          <button
            type="button"
            onClick={() => openSettingsAt(updateInfo ? "system" : "profile")}
            title={u("\u09b8\u09c7\u099f\u09bf\u0982\u09b8 (Settings)")}
            className="relative inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] hover:border-[var(--accent)] text-[11px] sm:text-xs whitespace-nowrap font-bold text-[var(--text-main)] transition-all active:scale-95 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[var(--accent)]" strokeWidth={2.3} />
            <span>{u("\u09b8\u09c7\u099f\u09bf\u0982\u09b8")}</span>
            {updateInfo && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-card)]" />
            )}
          </button>

                    </div>

          {/* 4. Primary Add Student/Batch CTA */}
          <button
            onClick={() => {
              setAddToBatchPreset(null);
              setShowAddModal(true);
            }}
            className="order-first sm:order-none w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:opacity-90 transition-opacity shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {u("\\u09a8\\u09a4\\u09c1\\u09a8 \\u09af\\u09cb\\u0997 \\u0995\\u09b0\\u09c1\\u09a8")}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">{u("\u09ae\u09cb\u099f \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0")}</p>
            <p className="text-lg sm:text-2xl font-extrabold mt-0.5 sm:mt-1">
              {students.length} <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">{u("\u099c\u09a8")}</span>
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] items-center justify-center shrink-0">
            <Users className="w-5 h-5" strokeWidth={2.4} />
          </div>
        </div>
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">{u("\u0986\u099c \u09ac\u09be\u0995\u09bf")}</p>
            <p className="text-lg sm:text-2xl font-extrabold mt-0.5 sm:mt-1 text-[var(--accent)]">
              {pendingCount} <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">{u("\u099c\u09a8")}</span>
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 items-center justify-center shrink-0">
            <Clock className="w-5 h-5" strokeWidth={2.4} />
          </div>
        </div>
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xs flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">{u("\u09ae\u09be\u09b8 \u09aa\u09c2\u09b0\u09cd\u09a3")}</p>
            <p className="text-lg sm:text-2xl font-extrabold mt-0.5 sm:mt-1 text-emerald-600 dark:text-emerald-400">
              {students.filter((s) => s.completedDays >= s.targetDays).length} <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">{u("\u099c\u09a8")}</span>
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 items-center justify-center shrink-0">
            <Award className="w-5 h-5" strokeWidth={2.4} />
          </div>
        </div>
        <div
          onClick={() => setStatusFilter(statusFilter === "due" ? "all" : "due")}
          className="p-3.5 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-amber-500/50 shadow-2xs flex items-center justify-between gap-2 cursor-pointer transition"
        >
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">{u("\u09ae\u09cb\u099f \u09ac\u0995\u09c7\u09df\u09be")}</p>
            <p className="text-lg sm:text-2xl font-extrabold mt-0.5 sm:mt-1 text-amber-600 dark:text-amber-400">
              {u("\u09f3")}{totalDueAmount.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" strokeWidth={2.4} />
          </div>
        </div>
      </div>

      {students.length > 0 && (
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={u("\u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0, \u09ac\u09cd\u09af\u09be\u099a \u09ac\u09be \u09b6\u09cd\u09b0\u09c7\u09a3\u09bf \u0996\u09c1\u0981\u099c\u09c1\u09a8...")}
              className="w-full pl-9 pr-8 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-card)] border border-[var(--border-card)] focus:border-[var(--accent)] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: "all" as const, label: `${u("\u09b8\u09ac\u09be\u0987")} (${students.length})` },
              { id: "today" as const, label: `${u("\u0986\u099c\u0995\u09c7\u09b0 \u0995\u09cd\u09b2\u09be\u09b8")} (${todayScheduledCount})` },
              { id: "pending" as const, label: `${u("\u0986\u099c \u09ac\u09be\u0995\u09bf")} (${pendingCount})` },
              { id: "due" as const, label: `${u("\u09ac\u0995\u09c7\u09df\u09be / \u09aa\u09c2\u09b0\u09cd\u09a3")} (${dueOrCompleteCount})` },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                  statusFilter === chip.id
                    ? "bg-[var(--accent)] text-white border-[var(--accent)] shadow-2xs"
                    : "bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-card)] hover:text-[var(--text-main)]"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-muted)] flex items-center gap-2">
            <Calendar className="w-4 h-4" />{" "}
            {u("\\u0986\\u099c\\u0995\\u09c7\\u09b0 \\u0985\\u09cd\\u09af\\u09be\\u099f\\u09c7\\u09a8\\u09cd\\u09a1\\u09c7\\u09a8\\u09cd\\u09b8, \\u09b9\\u09cb\\u09ae\\u0993\\u09df\\u09be\\u09b0\\u09cd\\u0995 \\u0993 \\u09b8\\u09be\\u0987\\u0995\\u09c7\\u09b2 \\u09b9\\u09bf\\u09b8\\u09be\\u09ac")}
          </h2>

          {students.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative inline-grid grid-cols-2 rounded-xl p-1 bg-[var(--bg-card)] border border-[var(--border-card)] text-xs shadow-2xs">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg transition-transform duration-200 ease-out ${
                    bulkDeleteScope === "global"
                      ? "translate-x-full bg-rose-600 shadow-xs"
                      : "translate-x-0 bg-[var(--accent)] shadow-xs"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => { setBulkDeleteScope(null); setSelectedIds([]); setDeleteTarget(null); }}
                  className={`relative z-10 px-3 py-1 rounded-lg font-semibold transition-colors duration-200 cursor-pointer ${
                    bulkDeleteScope !== "global" ? "text-white" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  }`}
                >
                  {u("\u09b8\u09bf\u0999\u09cd\u0997\u09c7\u09b2 \u09a1\u09bf\u09b2\u09bf\u099f")}
                </button>
                <button
                  type="button"
                  onClick={() => { setBulkDeleteScope("global"); setSelectedIds([]); setDeleteTarget(null); }}
                  className={`relative z-10 px-3 py-1 rounded-lg font-semibold transition-colors duration-200 cursor-pointer ${
                    bulkDeleteScope === "global" ? "text-white" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  }`}
                >
                  {u("\u09ac\u09be\u09b2\u09cd\u0995 \u09a1\u09bf\u09b2\u09bf\u099f")}
                </button>
              </div>

              {bulkDeleteScope === "global" && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(selectedIds.length === students.length ? [] : students.map((x) => x.id))}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-card)] border border-[var(--border-card)] hover:opacity-80"
                  >
                    {selectedIds.length === students.length ? u("\\u09b8\\u09ac \\u09ac\\u09be\\u09a6 \\u09a6\\u09bf\\u09a8") : u("\\u09b8\\u09ac \\u09b8\\u09bf\\u09b2\\u09c7\\u0995\\u09cd\\u099f \\u0995\\u09b0\\u09c1\\u09a8")}
                  </button>
                  {selectedIds.length > 0 && (
                    <div className="relative flex" data-delete-popover>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget(deleteTarget?.mode === "bulk" ? null : { mode: "bulk", ids: selectedIds })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-rose-600 text-white hover:opacity-90"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> {selectedIds.length} {u("\\u099f\\u09bf \\u09a1\\u09bf\\u09b2\\u09bf\\u099f \\u0995\\u09b0\\u09c1\\u09a8")}
                      </button>

                      {deleteTarget?.mode === "bulk" && (
                        <div className="animate-modal-in fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(20rem,calc(100vw-2rem))] p-4 rounded-2xl bg-[var(--bg-card)] text-[var(--text-main)] border border-[var(--border-card)] shadow-2xl z-50 ring-1 ring-black/10">
                          <p className="text-xs font-medium leading-snug mb-3">
                            {selectedIds.length} {u("\\u099f\\u09bf \\u09a4\\u09a5\\u09cd\\u09af \\u09a1\\u09be\\u099f\\u09be\\u09ac\\u09c7\\u099c \\u09a5\\u09c7\\u0995\\u09c7 \\u09b8\\u09cd\\u09a5\\u09be\\u09df\\u09c0\\u09ad\\u09be\\u09ac\\u09c7 \\u09ae\\u09c1\\u099b\\u09c7 \\u09ab\\u09c7\\u09b2\\u09ac\\u09c7\\u09a8?")}
                          </p>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(null)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] hover:opacity-80"
                            >
                              {u("\\u09ac\\u09be\\u09a4\\u09bf\\u09b2")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void confirmDeleteAction()}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 text-white hover:opacity-90"
                            >
                              {u("\\u09b9\\u09cd\\u09af\\u09be\\u0981, \\u09a1\\u09bf\\u09b2\\u09bf\\u099f \\u0995\\u09b0\\u09c1\\u09a8")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {students.length === 0 && batchGroups.length === 0 && !syncing && (
          <div className="text-center py-16 rounded-2xl border border-dashed border-[var(--border-card)] bg-[var(--bg-card)]">
            <p className="text-sm text-[var(--text-muted)] mb-3">
              {u("\\u098f\\u0996\\u09a8\\u09cb \\u0995\\u09cb\\u09a8\\u09cb \\u09b6\\u09bf\\u0995\\u09cd\\u09b7\\u09be\\u09b0\\u09cd\\u09a5\\u09c0 \\u09ac\\u09be \\u09ac\\u09cd\\u09af\\u09be\\u099a \\u09af\\u09cb\\u0997 \\u0995\\u09b0\\u09be \\u09b9\\u09df\\u09a8\\u09bf\\u0964")}
            </p>
            <button
              onClick={() => {
                setAddToBatchPreset(null);
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium"
            >
              <Plus className="w-4 h-4" /> {u("\\u09aa\\u09cd\\u09b0\\u09a5\\u09ae \\u09b6\\u09bf\\u0995\\u09cd\\u09b7\\u09be\\u09b0\\u09cd\\u09a5\\u09c0 \\u09ac\\u09be \\u09ac\\u09cd\\u09af\\u09be\\u099a \\u09af\\u09cb\\u0997 \\u0995\\u09b0\\u09c1\\u09a8")}
            </button>
          </div>
        )}

        {/* 1. Batch Cards */}
        {batchGroups.map((batch) => {
          const isOpen = Boolean(expandedBatches[batch.batchName]);
          const allPresentToday = batch.members.length > 0 && batch.members.every((m) => m.todayStatus === "PRESENT");
          const batchIds = batch.members.map((m) => m.id);
          const classNum = (batch.classLevel.match(/\d+/)?.[0] || batch.batchName.slice(0, 2)).toUpperCase();
          const batchInitial = batch.batchName.trim().slice(0, 1).toUpperCase();
          const selectedInThisBatch = batchIds.filter((id) => selectedIds.includes(id));

          return (
            <div
              key={batch.batchName}
              className="animate-card-in card-lift p-4 sm:p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] space-y-3.5 sm:space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  {/* Auto-Generated Batch Logo */}
                  <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-[var(--accent)] to-emerald-700 text-white flex flex-col items-center justify-center shadow-sm shrink-0 select-none">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-85 leading-none">
                      {batchInitial}
                    </span>
                    <span className="text-base font-extrabold leading-tight">
                      {classNum}
                    </span>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <h3 className="text-lg font-bold">{batch.batchName}</h3>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-muted)]">
                        {u("\u09b6\u09cd\u09b0\u09c7\u09a3\u09bf:")} {batch.classLevel}
                      </span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                        {batch.members.length} {u("\u099c\u09a8 \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                        {u("\u09ae\u09be\u09b8\u09bf\u0995 \u099f\u09be\u09b0\u09cd\u0997\u09c7\u099f:")} {batch.targetDays} {u("\u09a6\u09bf\u09a8")}
                      </p>
                      {batch.batchDays.length > 0 && (
                        <div className="flex items-center gap-1">
                          {DAY_OPTIONS.filter((d) => batch.batchDays.includes(d.day)).map((d) => {
                            const isToday = d.day === new Date().getDay();
                            return (
                              <span
                                key={d.day}
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                  isToday
                                    ? "bg-[var(--accent)] text-white"
                                    : "bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-card)]"
                                }`}
                              >
                                {d.short}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
                  <button
                    disabled={allPresentToday}
                    onClick={() => setClassLogModal({ mode: "batch", batchName: batch.batchName, members: batch.members })}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      allPresentToday
                        ? "bg-[var(--accent)] text-white border-[var(--accent)] cursor-not-allowed"
                        : "bg-[var(--bg-subtle)] border-[var(--border-card)] hover:opacity-80 cursor-pointer"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" /> {u("\u09b8\u09ac\u09be\u0987\u0995\u09c7 \u09aa\u09dc\u09bf\u09df\u09c7\u099b\u09bf")}
                  </button>

                  {batch.members.some((m) => m.todayStatus !== "PENDING") && (
                    <button
                      type="button"
                      onClick={() => {
                        const updatedMembers = batch.members.filter((m) => m.todayStatus !== "PENDING");
                        if (updatedMembers.length > 0) {
                          setBatchWaQueue({
                            batchName: batch.batchName,
                            members: updatedMembers,
                            index: 0,
                          });
                        }
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-bold bg-[#25D366] hover:bg-[#20BD5A] text-white shadow-2xs transition cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> {u("\u0985\u09ad\u09bf\u09ad\u09be\u09ac\u0995\u09a6\u09c7\u09b0 \u09aa\u09be\u09a0\u09be\u09a8")}
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setAddToBatchPreset({
                        batchName: batch.batchName,
                        classLevel: batch.classLevel,
                        targetDays: batch.targetDays,
                      });
                      setShowAddModal(true);
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:opacity-80"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[var(--accent)]" /> {u("+ \u09b8\u09a6\u09b8\u09cd\u09af")}
                  </button>

                  <button
                    onClick={() =>
                      setEditBatchTarget({
                        batchName: batch.batchName,
                        classLevel: batch.classLevel,
                        targetDays: batch.targetDays,
                      })
                    }
                    className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:opacity-80"
                  >
                    <Pencil className="w-3.5 h-3.5" /> {u("\u098f\u09a1\u09bf\u099f")}
                  </button>

                  <button
                    onClick={() =>
                      setExpandedBatches((prev) => ({ ...prev, [batch.batchName]: !isOpen }))
                    }
                    className="flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:opacity-80"
                  >
                    {isOpen ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" /> {u("\u09b8\u0982\u0995\u09c1\u099a\u09bf\u09a4 \u0995\u09b0\u09c1\u09a8")}
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" /> {u("\u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 \u09a6\u09c7\u0996\u09c1\u09a8")}
                      </>
                    )}
                  </button>

                  {/* Flexible Delete Popover */}
                  <div className="relative flex" data-delete-popover>
                    <button
                      onClick={() =>
                        setDeleteTarget(
                          deleteTarget?.mode === "batch" && deleteTarget.batchName === batch.batchName
                            ? null
                            : { mode: "batch", batchName: batch.batchName, ids: batchIds }
                        )
                      }
                      className="w-full flex items-center justify-center gap-1 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    {deleteTarget?.mode === "batch" && deleteTarget.batchName === batch.batchName && (
                      <div className="animate-dropdown-pop absolute left-0 sm:left-auto sm:right-0 bottom-full mb-2 w-[min(17.5rem,calc(100vw-2.5rem))] p-3.5 rounded-xl bg-[var(--bg-card)] text-[var(--text-main)] border border-[var(--border-card)] shadow-xl z-40 space-y-2.5">
                        <p className="text-xs font-semibold">
                          {u("\u09a1\u09bf\u09b2\u09bf\u099f \u0985\u09aa\u09b6\u09a8 \u09ac\u09c7\u099b\u09c7 \u09a8\u09bf\u09a8")}
                        </p>
                        {batch.members.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedBatches((prev) => ({ ...prev, [batch.batchName]: true }));
                              setSelectedIds([]);
                              setBulkDeleteScope(batch.batchName.trim());
                              setDeleteTarget(null);
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] hover:opacity-85 flex items-center justify-between"
                          >
                            <span>{u("\u09a8\u09bf\u09b0\u09cd\u09a6\u09bf\u09b7\u09cd\u099f \u09b8\u09a6\u09b8\u09cd\u09af \u09b8\u09bf\u09b2\u09c7\u0995\u09cd\u099f \u0995\u09b0\u09c7 \u09a1\u09bf\u09b2\u09bf\u099f")}</span>
                            <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)]" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void confirmDeleteAction()}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium bg-rose-600 text-white hover:opacity-90 flex items-center justify-between"
                        >
                          <span>
                            {batch.members.length > 0
                              ? u("\u09aa\u09c1\u09b0\u09cb \u09ac\u09cd\u09af\u09be\u099a \u0993 ") + batch.members.length + u(" \u099c\u09a8 \u09a1\u09bf\u09b2\u09bf\u099f")
                              : u("\u0996\u09be\u09b2\u09bf \u09ac\u09cd\u09af\u09be\u099a\u099f\u09bf \u09a1\u09bf\u09b2\u09bf\u099f \u0995\u09b0\u09c1\u09a8")}
                          </span>
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {(bulkDeleteScope === batch.batchName.trim() || bulkDeleteScope === "global") && isOpen && (
                <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs">
                  <span className="font-medium text-rose-700 dark:text-rose-300">
                    {u("\u098f\u0987 \u09ac\u09cd\u09af\u09be\u099a\u09c7")} {selectedInThisBatch.length} {u("\u099c\u09a8 \u09b8\u09bf\u09b2\u09c7\u0995\u09cd\u099f \u0995\u09b0\u09be \u09b9\u09df\u09c7\u099b\u09c7")}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setBulkDeleteScope(null);
                        setSelectedIds([]);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-card)]"
                    >
                      {u("\u09ac\u09be\u09a4\u09bf\u09b2")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleImmediateBulkDelete(selectedInThisBatch);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                    >
                      {u("\u09b8\u09bf\u09b2\u09c7\u0995\u09cd\u099f\u09c7\u09a1 \u09a1\u09bf\u09b2\u09bf\u099f")}
                    </button>
                  </div>
                </div>
              )}

              {isOpen && (
                <div className="pt-3 border-t border-[var(--border-card)] space-y-2.5">
                  {batch.members.map((m) => renderStudentCard(m, true))}
                </div>
              )}
            </div>
          );
        })}
        {/* 2. Individual Home Tuition Cards */}
        {singleStudents.map((s) => renderStudentCard(s, false))}
      </div>

      {/* Unified 3-Tab Settings Modal & Active Alarm Banner */}
      <div className="mt-6 space-y-2.5">
        <Suspense fallback={null}>
        <SettingsModal
          open={openSettingsModal}
          initialTab={settingsTab}
          onClose={() => setOpenSettingsModal(false)}
          teacherId={session.user.id}
          onDataRestored={() => {
            void loadStudents();
          }}
          teacherProfile={teacherProfile}
          userEmail={session.user.email || ""}
          onSaveProfile={(updated) => {
            setTeacherProfile(saveTeacherProfile(session.user.id, updated));
          }}
          onSignOut={() => {
            setOpenSettingsModal(false);
            void supabase.auth.signOut();
          }}
          alarmEnabled={alarmEnabled}
          setAlarmEnabled={setAlarmEnabled}
          alarmTime={alarmTime}
          format12Hour={format12Hour}
          update12HourParts={update12HourParts}
          alarmRepeatMin={alarmRepeatMin}
          setAlarmRepeatMin={setAlarmRepeatMin}
          alarmRinging={alarmRinging}
          onStopAlarm={() => {
            setAlarmRinging(false);
            setAlarmBannerText(null);
            localStorage.setItem(`alarm_dismissed_${new Date().toDateString()}`, alarmTime);
            (window as any).AndroidAlarm?.dismissAlarm?.();
            void invoke("dismiss_alarm_popup");
          }}
          onTestNotification={handleTestNotification}
          appVersion={appVersion}
          isOnline={isOnline}
          syncing={syncing}
          pendingSync={pendingSync}
          onSyncNow={loadStudents}
          updateInfo={updateInfo}
          updateProgress={updateProgress}
          checkingUpdate={checkingUpdate}
          updateStatusMsg={updateStatusMsg}
          updateErrorMsg={updateErrorMsg}
          onCheckUpdate={handleManualUpdateCheck}
          onStartUpdate={() => {
            if (updateInfo) {
              setUpdateProgress(0);
              void updateInfo.installAndRelaunch((pct) => setUpdateProgress(pct));
            }
          }}
          onBgPermissionChange={setBgTrayPermitted}
        />
        </Suspense>

        {!bgTrayPermitted && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
            <span className="font-semibold">
              {u("\u09ac\u09cd\u09af\u09be\u0995\u0997\u09cd\u09b0\u09be\u0989\u09a8\u09cd\u09a1 \u099f\u09cd\u09b0\u09c7 \u0993 \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8 \u09aa\u09be\u09b0\u09ae\u09bf\u09b6\u09a8 \u09ac\u09a8\u09cd\u09a7 \u0986\u099b\u09c7\u0964 \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u09aa\u09c7\u09a4\u09c7 \u09b8\u09c7\u099f\u09bf\u0982\u09b8 \u09a5\u09c7\u0995\u09c7 \u099a\u09be\u09b2\u09c1 \u0995\u09b0\u09c1\u09a8\u0964")}
            </span>
            <button
              type="button"
              onClick={() => openSettingsAt("alarm")}
              className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white font-bold cursor-pointer"
            >
              {u("\u09b8\u09c7\u099f\u09bf\u0982\u09b8 \u0996\u09c1\u09b2\u09c1\u09a8")}
            </button>
          </div>
        )}

        {alarmBannerText && (
          <div className="animate-dropdown-pop flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--accent)] text-white shadow-md">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
              <BellRing className="w-4 h-4 shrink-0 animate-bounce" strokeWidth={2.5} />
              <span>{alarmBannerText}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAlarmBannerText(null);
                if (alarmRinging) {
                  setAlarmRinging(false);
                  localStorage.setItem(`alarm_dismissed_${new Date().toDateString()}`, alarmTime);
                  (window as any).AndroidAlarm?.dismissAlarm?.();
            void invoke("dismiss_alarm_popup");
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-bold transition active:scale-95 cursor-pointer shrink-0"
            >
              OK
            </button>
          </div>
        )}
      </div>

      {receiptStudent && session?.user && (
        <Suspense fallback={null}>
          <ReceiptModal
            teacherId={session.user.id}
            teacherProfile={teacherProfile}
            student={receiptStudent}
            onClose={() => setReceiptStudent(null)}
            onMarkPaid={handleMarkPaid}
            onUndoPaid={handleUndoPaid}
            onResetCycle={handleResetCycle}
            onDeleteLogEntry={(studentId: string, date: string) => {
              if (!session?.user) return;
              const target = students.find((s) => s.id === studentId);
              if (!target) return;
              const updated = queueDeleteAttendanceEntry(session.user.id, target, date);
              setStudents(updated);
              const refreshed = updated.find((s) => s.id === studentId) || null;
              setReceiptStudent(refreshed);
              setPendingSync(getPendingSyncCount(session.user.id));
              void syncNow();
            }}
            onEditLogEntry={(studentId: string, oldDate: string, newDate: string, newTime?: string) => {
              if (!session?.user) return;
              const target = students.find((s) => s.id === studentId);
              if (!target) return;
              const updated = queueEditAttendanceEntry(session.user.id, target, oldDate, newDate, newTime);
              setStudents(updated);
              const refreshed = updated.find((s) => s.id === studentId) || null;
              setReceiptStudent(refreshed);
              setPendingSync(getPendingSyncCount(session.user.id));
              void syncNow();
            }}
            onDuesChanged={() => {
              if (session?.user) {
                void fetchAllPendingDues(session.user.id).then(setPendingDues);
              }
            }}
          />
        </Suspense>
      )}

      {homeworkStudent && (
        <Suspense fallback={null}>
          <SendHomeworkModal
            student={homeworkStudent}
            onClose={() => setHomeworkStudent(null)}
          />
        </Suspense>
      )}

      </>
      )}

      {/* Floating 5-second Undo Toast */}
      {undoToast && (
        <div className="animate-modal-in fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[min(26rem,calc(100vw-1.5rem))] px-4 py-3 rounded-2xl bg-slate-900 dark:bg-zinc-800 text-white shadow-2xl border border-white/10 flex items-center justify-between gap-3">
          <span className="text-xs font-bold truncate">{undoToast.label}</span>
          <button
            type="button"
            onClick={() => void handleUndoToastAction()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>{u("\u09aa\u09c2\u09b0\u09cd\u09ac\u09be\u09ac\u09b8\u09cd\u09a5\u09be\u09df \u09ab\u09bf\u09b0\u09c1\u09a8 (Undo)")}</span>
          </button>
        </div>
      )}

      {/* Floating Batch Sequential WhatsApp Sender Bar */}
      {batchWaQueue && batchWaQueue.members[batchWaQueue.index] && (() => {
        const currentMember = batchWaQueue.members[batchWaQueue.index];
        const total = batchWaQueue.members.length;
        const isLast = batchWaQueue.index >= total - 1;
        return (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[min(28rem,calc(100vw-1.5rem))] p-3.5 rounded-2xl bg-[var(--bg-card)] border-2 border-[#25D366] shadow-2xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-[#25D366]">
                  {batchWaQueue.batchName} &bull; {batchWaQueue.index + 1} / {total}
                </div>
                <div className="text-sm font-extrabold text-[var(--text-main)] truncate">
                  {currentMember.name}{" "}
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    ({currentMember.guardianPhone || u("\u09a8\u09ae\u09cd\u09ac\u09b0 \u09a8\u09c7\u0987")})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatchWaQueue(null)}
                className="p-1.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const raw = getWhatsAppUrl(currentMember);
                const url = raw.includes("https://wa.me/")
                  ? raw.replace("https://wa.me/", "whatsapp://send?phone=").replace("?text=", "&text=")
                  : raw.replace("https://api.whatsapp.com/send?text=", "whatsapp://send?text=");
                void openUrl(url).catch(() => window.open(raw, "_blank", "noopener,noreferrer"));
                if (isLast) {
                  setBatchWaQueue(null);
                } else {
                  setBatchWaQueue({ ...batchWaQueue, index: batchWaQueue.index + 1 });
                }
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {isLast
                  ? u("\u09b6\u09c7\u09b7 \u0985\u09ad\u09bf\u09ad\u09be\u09ac\u0995\u09c7\u09b0 WhatsApp \u0996\u09c1\u09b2\u09c1\u09a8")
                  : u("WhatsApp \u0996\u09c1\u09b2\u09c1\u09a8 \u0993 \u09aa\u09b0\u09c7\u09b0 \u099c\u09a8")}
              </span>
              {!isLast && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        );
      })()}

      {classLogModal && (
        <ClassLogModal
          targetName={
            classLogModal.mode === "batch"
              ? `${classLogModal.batchName || ""} (\u09b8\u09ac \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0)`
              : classLogModal.student?.name || ""
          }
          onClose={() => setClassLogModal(null)}
          onConfirm={async (dateStr, timeStr) => {
            if (classLogModal.mode === "single" && classLogModal.student) {
              await handleMarkPresent(classLogModal.student, dateStr, timeStr);
            } else if (classLogModal.mode === "batch" && classLogModal.members) {
              await handleMarkBatchPresent(classLogModal.members, dateStr, timeStr);
            }
            setClassLogModal(null);
          }}
        />
      )}

      {editBatchTarget && (
        <EditBatchModal
          batch={editBatchTarget}
          initialDays={scheduleMap[`batch:${editBatchTarget.batchName}`] || []}
          onClose={() => setEditBatchTarget(null)}
          onSave={async (newName, newClass, newTarget, newDays) => {
            await handleUpdateBatch(editBatchTarget.batchName, newName, newClass, newTarget, newDays);
            setEditBatchTarget(null);
          }}
        />
      )}

      {editStudent && (
        <AddStudentModal
          initialData={editStudent}
          initialDays={scheduleMap[`student:${editStudent.id}`] || []}
          onClose={() => setEditStudent(null)}
          onAdd={async (data) => {
            await handleEditStudent(editStudent.id, data);
            setEditStudent(null);
          }}
          onAddBatch={handleAddBatch}
        />
      )}
      {showAddModal && (
        <AddStudentModal
          batchPreset={addToBatchPreset || undefined}
          onClose={() => {
            setShowAddModal(false);
            setAddToBatchPreset(null);
          }}
          onAdd={async (data) => {
            await handleAddStudent(data);
            setShowAddModal(false);
          }}
          onAddBatch={async (bName, cLevel, tDays, members) => {
            await handleAddBatch(bName, cLevel, tDays, members);
            setShowAddModal(false);
            setAddToBatchPreset(null);
          }}
        />
      )}
    </div>
  );
}

function AddStudentModal({
  initialData,
  initialDays,
  batchPreset,
  onClose,
  onAdd,
  onAddBatch,
}: {
  initialData?: StudentCycle;
  initialDays?: number[];
  batchPreset?: { batchName: string; classLevel: string; targetDays: number };
  onClose: () => void;
  onAdd: (data: {
    name: string;
    classLevel: string;
    batchName?: string;
    guardianPhone: string;
    monthlyFee: number;
    targetDays: number;
    classDays?: number[];
  }) => Promise<void>;
  onAddBatch: (
    batchName: string,
    classLevel: string,
    targetDays: number,
    members: { name: string; guardianPhone: string; monthlyFee: number }[],
    classDays?: number[]
  ) => Promise<void>;
}) {
  const [entryType, setEntryType] = useState<"single" | "batch">(
    batchPreset ? "batch" : "single"
  );

  // Single fields
  const [name, setName] = useState(initialData?.name || "");
  const [classLevel, setClassLevel] = useState(batchPreset?.classLevel || initialData?.classLevel || "");
  const [batchName, setBatchName] = useState(batchPreset?.batchName || initialData?.batchName || "");
  const [guardianPhone, setGuardianPhone] = useState(initialData?.guardianPhone || "");
  const [monthlyFee, setMonthlyFee] = useState(initialData ? String(initialData.monthlyFee || "") : "");
  const [targetDays, setTargetDays] = useState(
    batchPreset ? String(batchPreset.targetDays) : initialData ? String(initialData.targetDays || 16) : "16"
  );

  // Batch members
  const [members, setMembers] = useState<{ name: string; guardianPhone: string; monthlyFee: string }[]>([
    { name: "", guardianPhone: "", monthlyFee: "" },
    { name: "", guardianPhone: "", monthlyFee: "" },
  ]);

  const [classDays, setClassDays] = useState<number[]>(initialDays || []);
  const toggleClassDay = (d: number) =>
    setClassDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (initialData || entryType === "single") {
        if (!name.trim() || !classLevel.trim()) return;
        await onAdd({
          name: name.trim(),
          classLevel: classLevel.trim(),
          batchName: batchName.trim(),
          guardianPhone: guardianPhone.trim(),
          monthlyFee: Number(monthlyFee) || 0,
          targetDays: Number(targetDays) || 16,
          classDays,
        });
      } else {
        const validMembers = members
          .filter((m) => m.name.trim())
          .map((m) => ({
            name: m.name.trim(),
            guardianPhone: m.guardianPhone.trim(),
            monthlyFee: Number(m.monthlyFee) || 0,
          }));
        if (!batchName.trim() || !classLevel.trim() || validMembers.length === 0) return;
        await onAddBatch(
          batchName.trim(),
          classLevel.trim(),
          Number(targetDays) || 16,
          validMembers,
          batchPreset ? undefined : classDays
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-backdrop-in fixed inset-0 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
      <form
        onSubmit={handleSubmit}
        className="animate-modal-in w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 rounded-t-3xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">
            {initialData
              ? u("\u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0\u09b0 \u09a4\u09a5\u09cd\u09af \u098f\u09a1\u09bf\u099f \u0995\u09b0\u09c1\u09a8")
              : batchPreset
              ? `${batchPreset.batchName} ${u("\u2014 \u09a8\u09a4\u09c1\u09a8 \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0 \u09af\u09cb\u0997")}`
              : u("\u09a8\u09a4\u09c1\u09a8 \u099f\u09bf\u0989\u09b6\u09a8\u09bf \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8")}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Single vs Batch Tab Switcher */}
        {!initialData && !batchPreset && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)]">
            <button
              type="button"
              onClick={() => setEntryType("single")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                entryType === "single" ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)]"
              }`}
            >
              <User className="w-3.5 h-3.5" /> {u("\u09b8\u09bf\u0999\u09cd\u0997\u09c7\u09b2 \u09b8\u09cd\u099f\u09c1\u09a1\u09c7\u09a8\u09cd\u099f")}
            </button>
            <button
              type="button"
              onClick={() => setEntryType("batch")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                entryType === "batch" ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)]"
              }`}
            >
              <Users className="w-3.5 h-3.5" /> {u("\u09ac\u09cd\u09af\u09be\u099a \u09b8\u09bf\u09b8\u09cd\u099f\u09c7\u09ae (\u098f\u0995\u09be\u09a7\u09bf\u0995)")}
            </button>
          </div>
        )}

        {(initialData || entryType === "single") ? (
          <>
            <div>
              <label className="text-xs text-[var(--text-muted)] block mb-1">
                {u("\u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0\u09b0 \u09a8\u09be\u09ae")}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={u("\u09af\u09c7\u09ae\u09a8: \u0986\u09b0\u09bf\u09ab")}
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
              />
            </div>

            {initialData && (
              <div>
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u09ac\u09cd\u09af\u09be\u099a\u09c7\u09b0 \u09a8\u09be\u09ae (\u09b8\u09bf\u0999\u09cd\u0997\u09c7\u09b2 \u09b9\u09b2\u09c7 \u09ab\u09be\u0981\u0995\u09be \u09b0\u09be\u0996\u09c1\u09a8)")}
                </label>
                <input
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder={u("\u09af\u09c7\u09ae\u09a8: \u09b8\u0995\u09be\u09b2\u09c7\u09b0 \u09ac\u09cd\u09af\u09be\u099a")}
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u09b6\u09cd\u09b0\u09c7\u09a3\u09bf")}
                </label>
                <input
                  required
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  placeholder={u("\u09af\u09c7\u09ae\u09a8: \u09a8\u09ac\u09ae")}
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u09ae\u09be\u09b8\u09bf\u0995 \u099f\u09be\u09b0\u09cd\u0997\u09c7\u099f \u09a6\u09bf\u09a8")}
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={targetDays}
                  onChange={(e) => setTargetDays(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u0985\u09ad\u09bf\u09ad\u09be\u09ac\u0995\u09c7\u09b0 WhatsApp")}
                </label>
                <input
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="88017..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u09ae\u09be\u09b8\u09bf\u0995 \u09ac\u09c7\u09a4\u09a8 (\u099f\u09be\u0995\u09be)")}
                </label>
                <input
                  type="number"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  placeholder="3000"
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u09ac\u09cd\u09af\u09be\u099a\u09c7\u09b0 \u09a8\u09be\u09ae")}
                </label>
                <input
                  required
                  disabled={Boolean(batchPreset)}
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder={u("\u09af\u09c7\u09ae\u09a8: \u09b8\u0995\u09be\u09b2\u09c7\u09b0 \u09ac\u09cd\u09af\u09be\u099a-\u09e7")}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--text-muted)] block mb-1">
                  {u("\u09b6\u09cd\u09b0\u09c7\u09a3\u09bf")}
                </label>
                <input
                  required
                  disabled={Boolean(batchPreset)}
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  placeholder={u("\u09a8\u09ac\u09ae")}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-[var(--text-muted)] block mb-1">
                {u("\u09ae\u09be\u09b8\u09bf\u0995 \u099f\u09be\u09b0\u09cd\u0997\u09c7\u099f \u09a6\u09bf\u09a8")}
              </label>
              <input
                type="number"
                min="1"
                max="31"
                disabled={Boolean(batchPreset)}
                value={targetDays}
                onChange={(e) => setTargetDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  {u("\u09ac\u09cd\u09af\u09be\u099a\u09c7\u09b0 \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0\u09a6\u09c7\u09b0 \u09a4\u09be\u09b2\u09bf\u0995\u09be")}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setMembers((prev) => [...prev, { name: "", guardianPhone: "", monthlyFee: "" }])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-80"
                >
                  <Plus className="w-3.5 h-3.5" /> {u("\u0986\u09b0\u0993 \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0")}
                </button>
              </div>

              {members.map((m, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    required={idx === 0}
                    value={m.name}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    placeholder={`${u("\u09a8\u09be\u09ae")} ${idx + 1}`}
                    className="col-span-5 px-2.5 py-2 rounded-xl text-xs bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                  />
                  <input
                    value={m.guardianPhone}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, guardianPhone: e.target.value } : item))
                      )
                    }
                    placeholder="WhatsApp (8801...)"
                    className="col-span-4 px-2.5 py-2 rounded-xl text-xs bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                  />
                  <input
                    type="number"
                    value={m.monthlyFee}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, monthlyFee: e.target.value } : item))
                      )
                    }
                    placeholder={u("\u09ac\u09c7\u09a4\u09a8")}
                    className="col-span-2 px-2 py-2 rounded-xl text-xs bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                  />
                  {members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMembers((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-rose-500 hover:opacity-80"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {!batchPreset && (
          <div>
            <label className="text-xs text-[var(--text-muted)] block mb-1.5">
              {u("\u09b8\u09be\u09aa\u09cd\u09a4\u09be\u09b9\u09bf\u0995 \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09ac\u09be\u09b0 (\u0990\u099a\u09cd\u099b\u09bf\u0995)")}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DAY_OPTIONS.map((d) => {
                const active = classDays.includes(d.day);
                return (
                  <button
                    key={d.day}
                    type="button"
                    onClick={() => toggleClassDay(d.day)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      active
                        ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                        : "bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-card)]"
                    }`}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm text-[var(--text-muted)]"
          >
            {u("\u09ac\u09be\u09a4\u09bf\u09b2")}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-medium disabled:opacity-50"
          >
            {u("\u09b8\u09c7\u09ad \u0995\u09b0\u09c1\u09a8")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default App;

function EditBatchModal({
  batch,
  initialDays,
  onClose,
  onSave,
}: {
  batch: { batchName: string; classLevel: string; targetDays: number };
  initialDays?: number[];
  onClose: () => void;
  onSave: (newName: string, newClass: string, newTarget: number, newDays: number[]) => Promise<void>;
}) {
  const [name, setName] = useState(batch.batchName);
  const [classLevel, setClassLevel] = useState(batch.classLevel);
  const [targetDays, setTargetDays] = useState(String(batch.targetDays));
  const [days, setDays] = useState<number[]>(initialDays || []);

  return (
    <div className="animate-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await onSave(name.trim(), classLevel.trim() || batch.classLevel, Number(targetDays) || batch.targetDays, days);
        }}
        className="animate-modal-in w-full max-w-md p-5 sm:p-6 rounded-t-3xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">
            {u("\u09ac\u09cd\u09af\u09be\u099a\u09c7\u09b0 \u09a4\u09a5\u09cd\u09af \u098f\u09a1\u09bf\u099f \u0995\u09b0\u09c1\u09a8")}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">
            {u("\u09ac\u09cd\u09af\u09be\u099a\u09c7\u09b0 \u09a8\u09be\u09ae")}
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              {u("\u09b6\u09cd\u09b0\u09c7\u09a3\u09bf")}
            </label>
            <input
              required
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              {u("\u09ae\u09be\u09b8\u09bf\u0995 \u099f\u09be\u09b0\u09cd\u0997\u09c7\u099f \u09a6\u09bf\u09a8")}
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={targetDays}
              onChange={(e) => setTargetDays(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1.5">
            {u("\u09b8\u09be\u09aa\u09cd\u09a4\u09be\u09b9\u09bf\u0995 \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09ac\u09be\u09b0")}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {DAY_OPTIONS.map((d) => {
              const active = days.includes(d.day);
              return (
                <button
                  key={d.day}
                  type="button"
                  onClick={() =>
                    setDays((prev) => (prev.includes(d.day) ? prev.filter((x) => x !== d.day) : [...prev, d.day]))
                  }
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-card)]"
                  }`}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] border border-[var(--border-card)]"
          >
            {u("\u09ac\u09be\u09a4\u09bf\u09b2")}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white"
          >
            {u("\u0986\u09aa\u09a1\u09c7\u099f \u0995\u09b0\u09c1\u09a8")}
          </button>
        </div>
      </form>
    </div>
  );
}

function ClassLogModal({
  targetName,
  onClose,
  onConfirm,
}: {
  targetName: string;
  onClose: () => void;
  onConfirm: (dateStr: string, timeStr: string) => Promise<void>;
}) {
  const [dateStr, setDateStr] = useState(() => getTodayStr());
  const nowParts = useMemo(() => {
    const d = new Date();
    const h24 = d.getHours();
    const min = d.getMinutes();
    const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { h12, min, period };
  }, []);

  const [hour, setHour] = useState<number>(nowParts.h12);
  const [minute, setMinute] = useState<number>(nowParts.min);
  const [period, setPeriod] = useState<"AM" | "PM">(nowParts.period);
  const [saving, setSaving] = useState(false);

  const weekday = getWeekdayLabels(dateStr);
  const formattedTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;

  return (
    <div
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          setSaving(true);
          try {
            await onConfirm(dateStr, formattedTime);
          } finally {
            setSaving(false);
          }
        }}
        className="animate-modal-in w-full max-w-md p-5 sm:p-6 rounded-t-3xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Clock className="w-5 h-5 text-[var(--accent)]" />
              {u("\u09aa\u09dc\u09be\u09a8\u09cb\u09b0 \u09b8\u09ae\u09df \u0993 \u09a4\u09be\u09b0\u09bf\u0996")}
            </h3>
            <p className="text-xs font-semibold text-[var(--text-muted)] mt-0.5">
              {targetName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-rose-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Date Picker + Auto Weekday Badge */}
        <div className="p-3.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[var(--text-muted)]">
              {u("\u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09a4\u09be\u09b0\u09bf\u0996")}
            </label>
            {weekday.bn && (
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold">
                {weekday.bn} ({weekday.enShort})
              </span>
            )}
          </div>
          <input
            type="date"
            required
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-[var(--bg-card)] border border-[var(--border-card)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        {/* Custom Teaching Time Picker (Hour : Minute AM/PM) */}
        <div className="p-3.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[var(--text-muted)]">
              {u("\u09aa\u09dc\u09be\u09a8\u09cb\u09b0 \u09b8\u09ae\u09df (\u0995\u09be\u09b8\u09cd\u099f\u09ae)")}
            </label>
            <span className="text-xs font-extrabold text-[var(--accent)]">
              {formattedTime}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <span className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                {u("\u0998\u09a3\u09cd\u099f\u09be")}
              </span>
              <PremiumSelect
                value={hour}
                options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => ({
                  value: h,
                  label: String(h).padStart(2, "0"),
                }))}
                onChange={(val) => setHour(Number(val))}
              />
            </div>

            <div>
              <span className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                {u("\u09ae\u09bf\u09a8\u09bf\u099f")}
              </span>
              <PremiumSelect
                value={minute}
                options={Array.from({ length: 60 }, (_, i) => i).map((m) => ({
                  value: m,
                  label: String(m).padStart(2, "0"),
                }))}
                onChange={(val) => setMinute(Number(val))}
              />
            </div>

            <div>
              <span className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                AM / PM
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
                {(["AM", "PM"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`py-1.5 rounded-lg text-xs font-extrabold transition ${
                      period === p
                        ? "bg-[var(--accent)] text-white shadow-2xs"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Preset Chips for Common Tuition Hours */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[
              { label: "03:00 PM", h: 3, m: 0, p: "PM" as const },
              { label: "04:00 PM", h: 4, m: 0, p: "PM" as const },
              { label: "05:00 PM", h: 5, m: 0, p: "PM" as const },
              { label: "07:00 PM", h: 7, m: 0, p: "PM" as const },
              { label: "08:00 PM", h: 8, m: 0, p: "PM" as const },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setHour(preset.h);
                  setMinute(preset.m);
                  setPeriod(preset.p);
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--accent)]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--border-card)] text-[var(--text-muted)]"
          >
            {u("\u09ac\u09be\u09a4\u09bf\u09b2")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold shadow-sm disabled:opacity-50"
          >
            <Check className="w-4 h-4" strokeWidth={2.6} />
            {u("\u09b8\u09c7\u09ad \u0995\u09b0\u09c1\u09a8")}
          </button>
        </div>
      </form>
    </div>
  );
}

