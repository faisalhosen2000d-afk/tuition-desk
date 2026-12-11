import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  AlarmClock,
  AlertCircle,
  Award,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  DownloadCloud,
  FolderDown,
  FolderUp,
  Laptop,
  LogOut,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  TeacherProfile,
  PaymentProvider,
  PaymentAccount,
  getTeacherPaymentAccounts,
} from "../../core/db";
import { UpdateInfo } from "../../core/updater";

export type SettingsTab = "profile" | "alarm" | "system";

interface SystemSettingsState {
  bg_tray_enabled: boolean;
  autostart_enabled: boolean;
}

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  teacherId: string;
  onDataRestored: () => void;
  teacherProfile: TeacherProfile;
  userEmail: string;
  onSaveProfile: (updated: TeacherProfile) => void;
  onSignOut: () => void;
  alarmEnabled: boolean;
  setAlarmEnabled: (v: boolean) => void;
  alarmTime: string;
  format12Hour: (hhmm: string) => { h12: number; min: number; period: string; label: string };
  update12HourParts: (h12: number, min: number, period: "AM" | "PM") => void;
  alarmRepeatMin: number;
  setAlarmRepeatMin: (v: number) => void;
  alarmRinging: boolean;
  onStopAlarm: () => void;
  onTestNotification: () => Promise<void>;
  appVersion: string;
  isOnline: boolean;
  syncing: boolean;
  pendingSync: number;
  onSyncNow: () => void;
  updateInfo: UpdateInfo | null;
  updateProgress: number | null;
  checkingUpdate: boolean;
  updateStatusMsg: string | null;
  updateErrorMsg: string | null;
  onCheckUpdate: () => void;
  onStartUpdate: () => void;
  onBgPermissionChange?: (enabled: boolean) => void;
}

const u = (s: string) => JSON.parse(`"${s}"`) as string;

const PROVIDERS: { name: PaymentProvider; bg: string }[] = [
  { name: "bKash", bg: "bg-[#E2136E]" },
  { name: "Nagad", bg: "bg-[#F6921E]" },
  { name: "Rocket", bg: "bg-[#8C3494]" },
  { name: "Upay", bg: "bg-[#0066B3]" },
];

export function SettingsModal({
  open,
  initialTab = "profile",
  onClose,
  teacherId,
  onDataRestored,
  teacherProfile,
  userEmail,
  onSaveProfile,
  onSignOut,
  alarmEnabled,
  setAlarmEnabled,
  alarmTime,
  format12Hour,
  update12HourParts,
  alarmRepeatMin,
  setAlarmRepeatMin,
  alarmRinging,
  onStopAlarm,
  onTestNotification,
  appVersion,
  isOnline,
  syncing,
  pendingSync,
  onSyncNow,
  updateInfo,
  updateProgress,
  checkingUpdate,
  updateStatusMsg,
  updateErrorMsg,
  onCheckUpdate,
  onStartUpdate,
  onBgPermissionChange,
}: SettingsModalProps) {
  const isAndroid = /Android/i.test(navigator.userAgent);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Profile form state
  const [name, setName] = useState(teacherProfile.name || "");
  const [designation, setDesignation] = useState(teacherProfile.designation || "");
  const [phone, setPhone] = useState(teacherProfile.phone || "");
  const [address, setAddress] = useState(teacherProfile.address || "");
  const [accounts, setAccounts] = useState<PaymentAccount[]>(() =>
    getTeacherPaymentAccounts(teacherProfile)
  );
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>("bKash");
  const [newNumber, setNewNumber] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  // System & alarm state
  const [sysSettings, setSysSettings] = useState<SystemSettingsState>({
    bg_tray_enabled: true,
    autostart_enabled: false,
  });
  const [busyBg, setBusyBg] = useState(false);
  const [busyStartup, setBusyStartup] = useState(false);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setTestFeedback(null);
    setProfileSavedToast(false);
    setName(teacherProfile.name || "");
    setDesignation(teacherProfile.designation || "");
    setPhone(teacherProfile.phone || "");
    setAddress(teacherProfile.address || "");
    setAccounts(getTeacherPaymentAccounts(teacherProfile));

    if (isAndroid) {
      const androidAlarm = (window as any).AndroidAlarm;
      const permitted = androidAlarm?.hasPermission ? Boolean(androidAlarm.hasPermission()) : true;
      setSysSettings({ bg_tray_enabled: permitted, autostart_enabled: false });
      onBgPermissionChange?.(permitted);
    } else {
      invoke<SystemSettingsState>("get_system_settings")
        .then((res) => {
          if (res) {
            setSysSettings(res);
            onBgPermissionChange?.(res.bg_tray_enabled);
          }
        })
        .catch(() => {});
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || !isAndroid) return;
    const onFocus = () => {
      const androidAlarm = (window as any).AndroidAlarm;
      if (androidAlarm?.hasPermission) {
        const permitted = Boolean(androidAlarm.hasPermission());
        setSysSettings((prev) => ({ ...prev, bg_tray_enabled: permitted }));
        onBgPermissionChange?.(permitted);
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [open, isAndroid, onBgPermissionChange]);

  const handleExportBackup = () => {
    try {
      const data: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (
          k.includes(teacherId) ||
          k.startsWith("tuitiondesk_cycle_history_") ||
          k === "td_alarm_time" ||
          k === "td_alarm_enabled" ||
          k === "td_alarm_repeat_min"
        ) {
          const val = localStorage.getItem(k);
          if (val !== null) data[k] = val;
        }
      }
      const payload = JSON.stringify(
        {
          app: "TuitionDesk",
          version: appVersion,
          exportedAt: new Date().toISOString(),
          data,
        },
        null,
        2
      );
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `TuitionDesk_Backup_${dateStamp}.json`;

      const androidNative = (window as any).AndroidNative;
      if (isAndroid && androidNative?.saveLocalFile) {
        const b64 = btoa(unescape(encodeURIComponent(payload)));
        androidNative.saveLocalFile(b64, fileName, "application/json");
        setBackupMsg(
          u(
            "Downloads/TuitionDesk_Send \u09ab\u09cb\u09b2\u09cd\u09a1\u09be\u09b0\u09c7 \u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u09b8\u09c7\u09ad \u09b9\u09df\u09c7\u099b\u09c7!"
          )
        );
        return;
      }

      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupMsg(
        u("\u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u09ab\u09be\u0987\u09b2 \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 \u09b9\u09df\u09c7\u099b\u09c7!")
      );
    } catch {
      setBackupMsg(u("\u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u09a4\u09c8\u09b0\u09bf \u0995\u09b0\u09be \u09af\u09be\u09df\u09a8\u09bf\u0964"));
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (parsed?.app !== "TuitionDesk" || typeof parsed?.data !== "object" || !parsed.data) {
          setBackupMsg(u("\u09b8\u09a0\u09bf\u0995 TuitionDesk \u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u09ab\u09be\u0987\u09b2 \u09a8\u09df\u0964"));
          return;
        }
        const entries = Object.entries(parsed.data as Record<string, string>);
        for (const [k, v] of entries) {
          if (typeof v !== "string") continue;
          if (k.startsWith("tuitiondesk_students_cache_")) {
            localStorage.setItem(`tuitiondesk_students_cache_${teacherId}`, v);
          } else if (k.startsWith("tuitiondesk_batches_cache_")) {
            localStorage.setItem(`tuitiondesk_batches_cache_${teacherId}`, v);
          } else if (k.startsWith("tuitiondesk_profile_")) {
            localStorage.setItem(`tuitiondesk_profile_${teacherId}`, v);
          } else if (k.startsWith("td_weekly_schedule_")) {
            localStorage.setItem(`td_weekly_schedule_${teacherId}`, v);
          } else if (k.startsWith("tuitiondesk_cycle_history_")) {
            localStorage.setItem(k, v);
          }
        }
        onDataRestored();
        setBackupMsg(
          u("\u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u09a5\u09c7\u0995\u09c7 \u09a1\u09c7\u099f\u09be \u09b0\u09bf\u09b8\u09cd\u099f\u09cb\u09b0 \u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8 \u09b9\u09df\u09c7\u099b\u09c7!")
        );
      } catch {
        setBackupMsg(u("\u09ab\u09be\u0987\u09b2\u099f\u09bf \u09aa\u09dc\u09be \u09af\u09be\u09df\u09a8\u09bf\u0964"));
      }
    };
    reader.readAsText(file);
  };

  if (!open) return null;

  const activeProviderMeta =
    PROVIDERS.find((p) => p.name === selectedProvider) || PROVIDERS[0];

  const handleAddAccount = () => {
    const clean = newNumber.trim();
    if (!clean) return;
    const filtered = accounts.filter((a) => a.method !== selectedProvider);
    setAccounts([...filtered, { method: selectedProvider, number: clean }]);
    setNewNumber("");
    const used = new Set([...filtered.map((a) => a.method), selectedProvider]);
    const nextFree = PROVIDERS.find((p) => !used.has(p.name));
    if (nextFree) setSelectedProvider(nextFree.name);
  };

  const handleRemoveAccount = (method: PaymentProvider) => {
    setAccounts(accounts.filter((a) => a.method !== method));
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAccounts = [...accounts];
    if (newNumber.trim()) {
      const idx = finalAccounts.findIndex((a) => a.method === selectedProvider);
      if (idx >= 0) {
        finalAccounts[idx] = { method: selectedProvider, number: newNumber.trim() };
      } else {
        finalAccounts.push({ method: selectedProvider, number: newNumber.trim() });
      }
      setNewNumber("");
    }
    setAccounts(finalAccounts);
    onSaveProfile({
      name: name.trim() || teacherProfile.name,
      designation: designation.trim(),
      phone: phone.trim(),
      address: address.trim(),
      paymentAccounts: finalAccounts,
      paymentMethod: finalAccounts[0]?.method || "bKash",
      paymentNote: finalAccounts[0]?.number || "",
    });
    setProfileSavedToast(true);
    setTimeout(() => setProfileSavedToast(false), 2200);
  };

  const handleToggleBackground = async () => {
    setBusyBg(true);
    setTestFeedback(null);
    if (isAndroid) {
      const androidAlarm = (window as any).AndroidAlarm;
      if (androidAlarm?.requestPermission) {
        androidAlarm.requestPermission();
        setTimeout(() => {
          const permitted = androidAlarm?.hasPermission ? Boolean(androidAlarm.hasPermission()) : true;
          setSysSettings((prev) => ({ ...prev, bg_tray_enabled: permitted }));
          onBgPermissionChange?.(permitted);
          setBusyBg(false);
        }, 500);
      } else {
        setBusyBg(false);
      }
      return;
    }

    const next = !sysSettings.bg_tray_enabled;
    try {
      const updated = await invoke<SystemSettingsState>("set_background_permission", {
        enabled: next,
      });
      setSysSettings(updated);
      onBgPermissionChange?.(updated.bg_tray_enabled);
    } catch {
      setSysSettings((prev) => ({ ...prev, bg_tray_enabled: next }));
      onBgPermissionChange?.(next);
    } finally {
      setBusyBg(false);
    }
  };

  const handleToggleAutostart = async () => {
    setBusyStartup(true);
    const next = !sysSettings.autostart_enabled;
    try {
      const actual = await invoke<boolean>("set_autostart_enabled", { enabled: next });
      setSysSettings((prev) => ({ ...prev, autostart_enabled: actual }));
    } catch {
      setSysSettings((prev) => ({ ...prev, autostart_enabled: next }));
    } finally {
      setBusyStartup(false);
    }
  };

  const handleSendTest = async () => {
    if (isAndroid) {
      const androidAlarm = (window as any).AndroidAlarm;
      if (androidAlarm?.hasPermission && !androidAlarm.hasPermission()) {
        androidAlarm.requestPermission?.();
        setTestFeedback(
          u(
            "\u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8 \u09aa\u09be\u09b0\u09ae\u09bf\u09b6\u09a8 Allow \u0995\u09b0\u09c7 \u0986\u09ac\u09be\u09b0 '\u099f\u09c7\u09b8\u09cd\u099f \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8' \u099a\u09be\u09aa\u09c1\u09a8\u0964"
          )
        );
        return;
      }
      await onTestNotification();
      setTestFeedback(
        u(
          "\u09ab\u09cb\u09a8\u09c7\u09b0 Notification Panel-\u098f \u099f\u09c7\u09b8\u09cd\u099f \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u09aa\u09be\u09a0\u09be\u09a8\u09cb \u09b9\u09df\u09c7\u099b\u09c7!"
        )
      );
      return;
    }

    if (!sysSettings.bg_tray_enabled) {
      setTestFeedback(
        u(
          "\u0986\u0997\u09c7 \u0989\u09aa\u09b0\u09c7 '\u09ac\u09cd\u09af\u09be\u0995\u0997\u09cd\u09b0\u09be\u0989\u09a8\u09cd\u09a1 \u0993 \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8 \u09aa\u09be\u09b0\u09ae\u09bf\u09b6\u09a8' \u099a\u09be\u09b2\u09c1 \u0995\u09b0\u09c1\u09a8\u0964"
        )
      );
      return;
    }
    await onTestNotification();
    setTestFeedback(
      u(
        "Windows Notification Panel-\u098f \u099f\u09c7\u09b8\u09cd\u099f \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8 \u09aa\u09be\u09a0\u09be\u09a8\u09cb \u09b9\u09df\u09c7\u099b\u09c7!"
      )
    );
  };

  const parsed = format12Hour(alarmTime);
  const hours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const minutes = Array.from({ length: 60 }, (_, i) => i);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-dropdown-pop w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl"
      >
        {/* Sticky Top Header & 3-Tab Switcher */}
        <div className="shrink-0 p-4 sm:p-6 pb-3 border-b border-[var(--border-card)] bg-[var(--bg-card)] space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                <Settings className="w-5 h-5" strokeWidth={2.3} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-main)]">
                  {u("\u09b8\u09c7\u099f\u09bf\u0982\u09b8 \u0993 \u0995\u09a8\u09cd\u099f\u09cd\u09b0\u09cb\u09b2")}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {u("\u09aa\u09cd\u09b0\u09cb\u09ab\u09be\u0987\u09b2, \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u09aa\u09be\u09b0\u09ae\u09bf\u09b6\u09a8 \u098f\u09ac\u0982 \u09b8\u09bf\u09b8\u09cd\u099f\u09c7\u09ae \u0986\u09aa\u09a1\u09c7\u099f")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-[var(--bg-subtle)] hover:bg-rose-500/15 hover:text-rose-600 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" strokeWidth={2.5} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)]">
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === "profile"
                  ? "bg-[var(--bg-card)] text-[var(--accent)] shadow-xs border border-[var(--border-card)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
              <span>{u("\u09aa\u09cd\u09b0\u09cb\u09ab\u09be\u0987\u09b2")}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("alarm")}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === "alarm"
                  ? "bg-[var(--bg-card)] text-[var(--accent)] shadow-xs border border-[var(--border-card)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <AlarmClock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
              <span>{u("\u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("system");
                if (!updateInfo && !checkingUpdate) onCheckUpdate();
              }}
              className={`relative flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === "system"
                  ? "bg-[var(--bg-card)] text-[var(--accent)] shadow-xs border border-[var(--border-card)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <DownloadCloud className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
              <span>{u("\u09b8\u09bf\u09b8\u09cd\u099f\u09c7\u09ae \u0993 \u0986\u09aa\u09a1\u09c7\u099f")}</span>
              {updateInfo && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 sm:p-6 pt-4 space-y-4">
          {/* TAB 1: TEACHER PROFILE & ACCOUNT */}
          {activeTab === "profile" && (
            <div className="space-y-4">
              <form
                onSubmit={handleProfileSubmit}
                className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-3 text-sm"
              >
                <div>
                  <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                    {u("\u09b6\u09bf\u0995\u09cd\u09b7\u0995\u09c7\u09b0 \u09a8\u09be\u09ae")}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Md. Fahim Ahmed"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] mb-1">
                    <Award className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {u("\u09aa\u09a6\u09ac\u09bf / \u09af\u09cb\u0997\u09cd\u09af\u09a4\u09be")}
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Private Tutor"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] mb-1">
                      <Phone className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {u("\u09ae\u09cb\u09ac\u09be\u0987\u09b2 \u09a8\u09ae\u09cd\u09ac\u09b0")}
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="018XXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] mb-1">
                      <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {u("\u09a0\u09bf\u0995\u09be\u09a8\u09be")}
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Jhenaidah"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                {/* Payment Accounts */}
                <div className="space-y-2">
                  <label className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
                    <span className="flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {u("\u09aa\u09c7\u09ae\u09c7\u09a8\u09cd\u099f \u0985\u09cd\u09af\u09be\u0995\u09be\u0989\u09a8\u09cd\u099f\u09b8\u09ae\u09c2\u09b9")}
                    </span>
                    <span className="text-[11px] opacity-80">bKash / Nagad / Rocket / Upay</span>
                  </label>

                  <div className="flex items-center gap-2 relative">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setDropdownOpen((o) => !o)}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] transition cursor-pointer"
                      >
                        <span
                          className={`px-2 py-0.5 rounded-md ${activeProviderMeta.bg} text-white text-[11px] font-extrabold`}
                        >
                          {selectedProvider}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
                            dropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {dropdownOpen && (
                        <div className="absolute left-0 bottom-full mb-1.5 w-40 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-2xl p-1.5 z-30 space-y-1">
                          {PROVIDERS.map((p) => (
                            <button
                              key={p.name}
                              type="button"
                              onClick={() => {
                                setSelectedProvider(p.name);
                                setDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                selectedProvider === p.name
                                  ? "bg-[var(--accent-soft)]"
                                  : "hover:bg-[var(--bg-subtle)]"
                              }`}
                            >
                              <span
                                className={`px-2 py-0.5 rounded-md ${p.bg} text-white text-[11px] font-extrabold`}
                              >
                                {p.name}
                              </span>
                              {selectedProvider === p.name && (
                                <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <input
                      type="text"
                      value={newNumber}
                      onChange={(e) => setNewNumber(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddAccount();
                        }
                      }}
                      placeholder="018XXXXXXXX"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
                    />

                    <button
                      type="button"
                      onClick={handleAddAccount}
                      className="px-3 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 hover:opacity-85 font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {u("\u09af\u09cb\u0997")}
                    </button>
                  </div>

                  {accounts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {accounts.map((acc) => {
                        const meta =
                          PROVIDERS.find((p) => p.name === acc.method) || PROVIDERS[0];
                        return (
                          <div
                            key={acc.method}
                            className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-card)] text-xs font-bold"
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded ${meta.bg} text-white text-[10px] font-extrabold`}
                            >
                              {acc.method}
                            </span>
                            <span>{acc.number}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveAccount(acc.method)}
                              className="text-rose-500 hover:text-rose-600 p-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold hover:opacity-90 transition cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {profileSavedToast
                    ? u("\u09aa\u09cd\u09b0\u09cb\u09ab\u09be\u0987\u09b2 \u09b8\u09c7\u09ad \u09b9\u09df\u09c7\u099b\u09c7!")
                    : u("\u09aa\u09cd\u09b0\u09cb\u09ab\u09be\u0987\u09b2 \u09b8\u09c7\u09ad \u0995\u09b0\u09c1\u09a8")}
                </button>
              </form>

              {/* Account & Sign Out */}
              <div className="p-3.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[var(--text-muted)]">
                    {u("\u09b2\u0997\u0987\u09a8 \u0985\u09cd\u09af\u09be\u0995\u09be\u0989\u09a8\u09cd\u099f")}
                  </div>
                  <div className="text-xs font-extrabold text-[var(--text-main)] truncate">
                    {userEmail}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-extrabold hover:bg-rose-500/20 transition cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" strokeWidth={2.4} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: ALARM & BACKGROUND PERMISSION */}
          {activeTab === "alarm" && (
            <div className="space-y-4">
              {/* Background & Notification Permission */}
              <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        sysSettings.bg_tray_enabled
                          ? "bg-[var(--accent)] text-white"
                          : "bg-rose-500/15 text-rose-600"
                      }`}
                    >
                      {sysSettings.bg_tray_enabled ? (
                        <ShieldCheck className="w-4.5 h-4.5" strokeWidth={2.4} />
                      ) : (
                        <BellOff className="w-4.5 h-4.5" strokeWidth={2.4} />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[var(--text-main)]">
                          {isAndroid
                            ? u(
                                "\u09ac\u09cd\u09af\u09be\u0995\u0997\u09cd\u09b0\u09be\u0989\u09a8\u09cd\u09a1 \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u0993 \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8 \u09aa\u09be\u09b0\u09ae\u09bf\u09b6\u09a8"
                              )
                            : u(
                                "\u09ac\u09cd\u09af\u09be\u0995\u0997\u09cd\u09b0\u09be\u0989\u09a8\u09cd\u09a1 \u099f\u09cd\u09b0\u09c7 \u0993 \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8 \u09aa\u09be\u09b0\u09ae\u09bf\u09b6\u09a8"
                              )}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            sysSettings.bg_tray_enabled
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {sysSettings.bg_tray_enabled
                            ? u("\u0985\u09a8\u09c1\u09ae\u09cb\u09a6\u09bf\u09a4 (Allowed)")
                            : u("\u09ac\u09a8\u09cd\u09a7 (Disallowed)")}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                        {isAndroid
                          ? u(
                              "\u0985\u09cd\u09af\u09be\u09aa \u09ac\u09a8\u09cd\u09a7 (Close) \u09a5\u09be\u0995\u09b2\u09c7\u0993 \u09a8\u09bf\u09b0\u09cd\u09a7\u09be\u09b0\u09bf\u09a4 \u09b8\u09ae\u09df\u09c7 \u09ab\u09cb\u09a8\u09c7\u09b0 Notification Panel-\u098f \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u0993 \u09b8\u09be\u0989\u09a8\u09cd\u09a1 \u09ac\u09be\u099c\u09ac\u09c7 (\u09ac\u09cd\u09af\u09be\u099f\u09be\u09b0\u09bf \u0993 RAM \u0996\u09b0\u099a \u09aa\u09cd\u09b0\u09be\u09df \u09e6%)\u0964"
                            )
                          : u(
                              "\u099a\u09be\u09b2\u09c1 \u09a5\u09be\u0995\u09b2\u09c7 \u0985\u09cd\u09af\u09be\u09aa\u09c7\u09b0 X \u099a\u09be\u09aa\u09b2\u09c7\u0993 \u098f\u099f\u09bf System Tray-\u09a4\u09c7 \u09b8\u099a\u09b2 \u09a5\u09be\u0995\u09ac\u09c7 \u098f\u09ac\u0982 \u09a8\u09bf\u09b0\u09cd\u09a7\u09be\u09b0\u09bf\u09a4 \u09b8\u09ae\u09df\u09c7 \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u09a6\u09bf\u09ac\u09c7\u0964"
                            )}
                      </p>
                    </div>
                  </div>

                  {isAndroid ? (
                    !sysSettings.bg_tray_enabled && (
                      <button
                        type="button"
                        disabled={busyBg}
                        onClick={handleToggleBackground}
                        className="px-3 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        {u("\u0985\u09a8\u09c1\u09ae\u09a4\u09bf \u09a6\u09bf\u09a8")}
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={busyBg}
                      onClick={handleToggleBackground}
                      className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                        sysSettings.bg_tray_enabled ? "bg-[var(--accent)]" : "bg-slate-400/50"
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          sysSettings.bg_tray_enabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  )}
                </div>

                {/* Windows-only Startup Sub-option */}
                {!isAndroid && (
                  <div className="pt-3 border-t border-[var(--border-card)] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Laptop className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={2.3} />
                      <div>
                        <div className="text-xs font-bold text-[var(--text-main)]">
                          {u("Windows \u099a\u09be\u09b2\u09c1 \u09b9\u09b2\u09c7 \u09b8\u09cd\u09ac\u09df\u0982\u0995\u09cd\u09b0\u09bf\u09df\u09ad\u09be\u09ac\u09c7 \u09ac\u09cd\u09af\u09be\u0995\u0997\u09cd\u09b0\u09be\u0989\u09a8\u09cd\u09a1\u09c7 \u09b6\u09c1\u09b0\u09c1 \u09b9\u09ac\u09c7")}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {u("\u09aa\u09bf\u09b8\u09bf \u09b0\u09bf\u09b8\u09cd\u099f\u09be\u09b0\u09cd\u099f \u09a6\u09bf\u09b2\u09c7\u0993 System Tray-\u09a4\u09c7 \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u09b8\u099a\u09b2 \u09a5\u09be\u0995\u09ac\u09c7")}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyStartup}
                      onClick={handleToggleAutostart}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        sysSettings.autostart_enabled ? "bg-[var(--accent)]" : "bg-slate-400/50"
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          sysSettings.autostart_enabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* Custom Alarm & Repeat Schedule */}
              <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                      <AlarmClock className="w-4 h-4" strokeWidth={2.4} />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-[var(--text-main)]">
                        {u("\u0995\u09be\u09b8\u09cd\u099f\u09ae \u0985\u09cd\u09af\u09be\u09b2\u09be\u09b0\u09cd\u09ae \u0993 \u09b0\u09bf\u09ae\u09be\u0987\u09a8\u09cd\u09a1\u09be\u09b0")}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {u("\u09a6\u09c8\u09a8\u09bf\u0995 \u099f\u09bf\u0989\u09b6\u09a8\u09bf \u09b9\u09bf\u09b8\u09be\u09ac \u099a\u09c7\u0995 \u0995\u09b0\u09be\u09b0 \u09b8\u09ae\u09df \u09a8\u09bf\u09b0\u09cd\u09a7\u09be\u09b0\u09a3")}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !alarmEnabled;
                      setAlarmEnabled(next);
                      localStorage.setItem("td_alarm_enabled", String(next));
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer ${
                      alarmEnabled
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-card)]"
                    }`}
                  >
                    {alarmEnabled ? "ON" : "OFF"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
                    <div className="text-[10px] font-bold text-[var(--text-muted)] mb-1 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--accent)]" />
                      <span>{u("\u0998\u09a3\u09cd\u099f\u09be")}</span>
                    </div>
                    <select
                      value={parsed.h12}
                      onChange={(e) =>
                        update12HourParts(Number(e.target.value), parsed.min, parsed.period as "AM" | "PM")
                      }
                      className="w-full bg-transparent text-xs font-extrabold text-[var(--text-main)] outline-none cursor-pointer"
                    >
                      {hours.map((h) => (
                        <option key={h} value={h} className="bg-[var(--bg-card)] text-[var(--text-main)]">
                          {String(h).padStart(2, "0")}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)]">
                    <div className="text-[10px] font-bold text-[var(--text-muted)] mb-1">
                      {u("\u09ae\u09bf\u09a8\u09bf\u099f")}
                    </div>
                    <select
                      value={parsed.min}
                      onChange={(e) =>
                        update12HourParts(parsed.h12, Number(e.target.value), parsed.period as "AM" | "PM")
                      }
                      className="w-full bg-transparent text-xs font-extrabold text-[var(--text-main)] outline-none cursor-pointer"
                    >
                      {minutes.map((m) => (
                        <option key={m} value={m} className="bg-[var(--bg-card)] text-[var(--text-main)]">
                          {String(m).padStart(2, "0")}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] flex flex-col justify-between">
                    <div className="text-[10px] font-bold text-[var(--text-muted)] mb-1">AM / PM</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(["AM", "PM"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => update12HourParts(parsed.h12, parsed.min, p)}
                          className={`py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                            parsed.period === p
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={2.4} />
                    <span className="text-xs font-bold text-[var(--text-muted)]">
                      {u("\u09b0\u09bf\u09aa\u09bf\u099f:")}
                    </span>
                    {[1, 5, 10, 15].map((minOpt) => (
                      <button
                        key={minOpt}
                        type="button"
                        onClick={() => {
                          setAlarmRepeatMin(minOpt);
                          localStorage.setItem("td_alarm_repeat_min", String(minOpt));
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          alarmRepeatMin === minOpt
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--text-main)]"
                        }`}
                      >
                        {minOpt}m
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {alarmRinging && (
                      <button
                        type="button"
                        onClick={onStopAlarm}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{u("\u09ac\u09a8\u09cd\u09a7 \u0995\u09b0\u09c1\u09a8")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSendTest}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" strokeWidth={2.4} />
                      <span>{u("\u099f\u09c7\u09b8\u09cd\u099f \u09a8\u09cb\u099f\u09bf\u09ab\u09bf\u0995\u09c7\u09b6\u09a8")}</span>
                    </button>
                  </div>
                </div>

                {testFeedback && (
                  <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--accent)]">
                    {testFeedback}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SYSTEM, CLOUD SYNC & IN-APP 0%-100% UPDATER */}
          {activeTab === "system" && (
            <div className="space-y-4">
              {/* Version & Platform Info */}
              <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-semibold">
                    {u("\u09ac\u09b0\u09cd\u09a4\u09ae\u09be\u09a8 \u09ad\u09be\u09b0\u09cd\u09b8\u09a8 (Installed)")}
                  </span>
                  <span className="font-mono font-extrabold px-2.5 py-0.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                    v{appVersion}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-semibold">
                    {u("\u09aa\u09cd\u09b2\u09cd\u09af\u09be\u099f\u09ab\u09b0\u09cd\u09ae")}
                  </span>
                  <span className="font-bold text-[var(--text-main)]">
                    {isAndroid ? "Android Mobile" : "Windows Desktop"}
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-card)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-[var(--accent)]" strokeWidth={2.4} />
                    <div>
                      <div className="font-bold text-[var(--text-main)]">
                        {u("\u0995\u09cd\u09b2\u09be\u0989\u09a1 \u09b8\u09bf\u0999\u09cd\u0995")}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {isOnline
                          ? pendingSync > 0
                            ? `${pendingSync} pending changes`
                            : "Supabase Cloud Synced"
                          : "Offline mode"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSyncNow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] text-xs font-bold hover:border-[var(--accent)] transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin text-[var(--accent)]" : ""}`} />
                    <span>{u("\u09b8\u09bf\u0999\u09cd\u0995 \u0995\u09b0\u09c1\u09a8")}</span>
                  </button>
                </div>
              </div>

              {/* Offline JSON Backup & Restore */}
              <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-3">
                <div>
                  <div className="text-sm font-extrabold text-[var(--text-main)]">
                    {u("\u09b2\u09cb\u0995\u09be\u09b2 \u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u0993 \u09b0\u09bf\u09b8\u09cd\u099f\u09cb\u09b0 (JSON)")}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {u("\u09b8\u09ac \u09b6\u09bf\u0995\u09cd\u09b7\u09be\u09b0\u09cd\u09a5\u09c0, \u09ac\u09cd\u09af\u09be\u099a, \u09b0\u09c1\u099f\u09bf\u09a8 \u0993 \u09b9\u09bf\u09b8\u09cd\u099f\u09cd\u09b0\u09bf \u0985\u09ab\u09b2\u09be\u0987\u09a8 \u09ab\u09be\u0987\u09b2\u09c7 \u09b8\u0982\u09b0\u0995\u09cd\u09b7\u09a3 \u0995\u09b0\u09c1\u09a8")}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] text-xs font-extrabold transition cursor-pointer"
                  >
                    <FolderDown className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>{u("\u09ac\u09cd\u09af\u09be\u0995\u0986\u09aa \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1")}</span>
                  </button>

                  <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] hover:border-[var(--accent)] text-xs font-extrabold transition cursor-pointer">
                    <FolderUp className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>{u("\u09b0\u09bf\u09b8\u09cd\u099f\u09cb\u09b0 \u0995\u09b0\u09c1\u09a8")}</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </label>
                </div>

                {backupMsg && (
                  <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--accent)]">
                    {backupMsg}
                  </div>
                )}
              </div>

              {/* In-App Updater with 0% - 100% Progress Bar */}
              <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-[var(--text-main)]">
                      {u("\u0985\u09cd\u09af\u09be\u09aa \u0986\u09aa\u09a1\u09c7\u099f (OTA Updater)")}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {u("GitHub Release \u09a5\u09c7\u0995\u09c7 \u09b8\u09b0\u09be\u09b8\u09b0\u09bf \u0986\u09aa\u09a1\u09c7\u099f \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 \u0993 \u0987\u09a8\u09b8\u09cd\u099f\u09b2")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onCheckUpdate}
                    disabled={checkingUpdate || updateProgress !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] text-xs font-bold hover:border-[var(--accent)] disabled:opacity-50 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? "animate-spin text-[var(--accent)]" : ""}`} />
                    <span>
                      {checkingUpdate
                        ? u("\u099a\u09c7\u0995 \u09b9\u099a\u09cd\u099b\u09c7...")
                        : u("\u0986\u09aa\u09a1\u09c7\u099f \u099a\u09c7\u0995 \u0995\u09b0\u09c1\u09a8")}
                    </span>
                  </button>
                </div>

                {updateStatusMsg && !updateInfo && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{updateStatusMsg}</span>
                  </div>
                )}

                {updateErrorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="break-all">{updateErrorMsg}</span>
                  </div>
                )}

                {updateInfo && (
                  <div className="p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--accent)]/40 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <DownloadCloud className="w-4.5 h-4.5 text-[var(--accent)] shrink-0" />
                        <div>
                          <div className="text-xs font-extrabold text-[var(--text-main)]">
                            {u("\u09a8\u09a4\u09c1\u09a8 \u09ad\u09be\u09b0\u09cd\u09b8\u09a8 \u0989\u09aa\u09b2\u09ac\u09cd\u09a7:")} v{updateInfo.version}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {updateProgress !== null
                              ? u("\u0986\u09aa\u09a1\u09c7\u099f \u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 \u0993 \u0987\u09a8\u09b8\u09cd\u099f\u09b2 \u09b9\u099a\u09cd\u099b\u09c7, \u0985\u09aa\u09c7\u0995\u09cd\u09b7\u09be \u0995\u09b0\u09c1\u09a8...")
                              : u("\u09a8\u09bf\u099a\u09c7\u09b0 \u09ac\u09be\u099f\u09a8\u09c7 \u099a\u09be\u09aa\u09b2\u09c7 \u0986\u09aa\u09a1\u09c7\u099f \u09b9\u09df\u09c7 \u0985\u09cd\u09af\u09be\u09aa \u09b0\u09bf\u09b8\u09cd\u099f\u09be\u09b0\u09cd\u099f \u09b9\u09ac\u09c7")}
                          </div>
                        </div>
                      </div>

                      {updateProgress === null && (
                        <button
                          type="button"
                          onClick={onStartUpdate}
                          className="px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-extrabold transition active:scale-95 cursor-pointer shrink-0"
                        >
                          {u("\u098f\u0996\u09a8\u0987 \u0986\u09aa\u09a1\u09c7\u099f \u0995\u09b0\u09c1\u09a8")}
                        </button>
                      )}
                    </div>

                    {updateProgress !== null && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="text-[var(--accent)]">
                            {updateProgress < 100
                              ? u("\u09a1\u09be\u0989\u09a8\u09b2\u09cb\u09a1 \u09b9\u099a\u09cd\u099b\u09c7...")
                              : u("\u0987\u09a8\u09b8\u09cd\u099f\u09b2 \u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8, \u09b0\u09bf\u09b8\u09cd\u099f\u09be\u09b0\u09cd\u099f \u09b9\u099a\u09cd\u099b\u09c7...")}
                          </span>
                          <span className="font-mono text-[var(--text-main)]">{updateProgress}%</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden border border-[var(--border-card)]">
                          <div
                            style={{ width: `${Math.max(4, updateProgress)}%` }}
                            className="h-full rounded-full bg-[var(--accent)] transition-all duration-200 ease-out"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
