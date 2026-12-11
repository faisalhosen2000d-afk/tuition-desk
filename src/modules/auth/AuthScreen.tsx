import { useState } from "react";
import {
  ShieldCheck, Mail, Lock, ArrowRight, Sun, Moon,
  Eye, EyeOff, CheckCircle2, Circle, Wand2, KeyRound
} from "lucide-react";
import { supabase } from "../../core/supabase";

interface Props {
  dark: boolean;
  onToggleTheme: () => void;
}

type AuthMode = "LOGIN" | "SIGNUP" | "FORGOT";

export function AuthScreen({ dark, onToggleTheme }: Props) {
  const [mode, setMode] = useState<AuthMode>("LOGIN");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setErrorMsg("");
    setInfoMsg("");
  };

  const checks = [
    { label: "à¦•à¦®à¦ªà¦•à§à¦·à§‡ à§® à¦…à¦•à§à¦·à¦°", ok: password.length >= 8 },
    { label: "à¦¬à§œ à¦¹à¦¾à¦¤à§‡à¦° à¦…à¦•à§à¦·à¦° (A-Z)", ok: /[A-Z]/.test(password) },
    { label: "à¦›à§‹à¦Ÿ à¦¹à¦¾à¦¤à§‡à¦° à¦…à¦•à§à¦·à¦° (a-z)", ok: /[a-z]/.test(password) },
    { label: "à¦¸à¦‚à¦–à§à¦¯à¦¾ (0-9)", ok: /[0-9]/.test(password) },
    { label: "à¦¬à¦¿à¦¶à§‡à¦· à¦šà¦¿à¦¹à§à¦¨ (@#$!%*?&)", ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const passedCount = checks.filter((c) => c.ok).length;

  const generateStrongPassword = () => {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const nums = "23456789";
    const syms = "@#$!%&*";
    const all = upper + lower + nums + syms;

    let pwd =
      upper[Math.floor(Math.random() * upper.length)] +
      lower[Math.floor(Math.random() * lower.length)] +
      nums[Math.floor(Math.random() * nums.length)] +
      syms[Math.floor(Math.random() * syms.length)];

    for (let i = 0; i < 8; i++) {
      pwd += all[Math.floor(Math.random() * all.length)];
    }
    pwd = pwd.split("").sort(() => Math.random() - 0.5).join("");
    setPassword(pwd);
    setShowPassword(true);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg("");
    setInfoMsg("");
    setLoading(true);
    try {
      const isTauri = "__TAURI_INTERNALS__" in window;
      const redirectTo = isTauri ? "tuitiondesk://auth-callback" : window.location.origin;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: isTauri,
        },
      });
      if (error) throw error;

      if (isTauri && data?.url) {
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(data.url);
        setInfoMsg("à¦¬à§à¦°à¦¾à¦‰à¦œà¦¾à¦°à§‡ Google à¦²à¦—à¦‡à¦¨ à¦ªà§‡à¦œ à¦–à§‹à¦²à¦¾ à¦¹à§Ÿà§‡à¦›à§‡â€”à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦¸à¦¿à¦²à§‡à¦•à§à¦Ÿ à¦•à¦°à¦²à§‡à¦‡ à¦…à§à¦¯à¦¾à¦ªà§‡ à¦²à¦—à¦‡à¦¨ à¦¹à§Ÿà§‡ à¦¯à¦¾à¦¬à§‡à¥¤");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Google à¦²à¦—à¦‡à¦¨à§‡ à¦¸à¦®à¦¸à§à¦¯à¦¾ à¦¹à§Ÿà§‡à¦›à§‡à¥¤");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");

    if (mode === "SIGNUP" && passedCount < 4) {
      setErrorMsg("à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦¨à¦¿à¦šà§‡à¦° à¦¶à¦°à§à¦¤à¦—à§à¦²à§‹ à¦ªà§‚à¦°à¦£ à¦•à¦°à§‡ à¦à¦•à¦Ÿà¦¿ à¦¶à¦•à§à¦¤à¦¿à¦¶à¦¾à¦²à§€ à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦¦à¦¿à¦¨ (à¦…à¦¥à¦¬à¦¾ à¦¸à¦¾à¦œà§‡à¦¶à¦¨ à¦¬à¦¾à¦Ÿà¦¨ à¦šà¦¾à¦ªà§à¦¨)à¥¤");
      return;
    }

    setLoading(true);
    try {
      if (mode === "SIGNUP") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.user && !data.session) {
          setInfoMsg("à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦¤à§ˆà¦°à¦¿ à¦¹à§Ÿà§‡à¦›à§‡! à¦†à¦ªà¦¨à¦¾à¦° à¦‡à¦®à§‡à¦‡à¦²à§‡ à¦ªà¦¾à¦ à¦¾à¦¨à§‹ à¦•à¦¨à¦«à¦¾à¦°à§à¦®à§‡à¦¶à¦¨ à¦²à¦¿à¦‚à¦•à§‡ à¦•à§à¦²à¦¿à¦• à¦•à¦°à§‡ à¦²à¦—à¦‡à¦¨ à¦•à¦°à§à¦¨à¥¤");
        }
      } else if (mode === "LOGIN") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "FORGOT") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setInfoMsg("à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦°à¦¿à¦¸à§‡à¦Ÿ à¦²à¦¿à¦‚à¦• à¦†à¦ªà¦¨à¦¾à¦° à¦‡à¦®à§‡à¦‡à¦²à§‡ à¦ªà¦¾à¦ à¦¾à¦¨à§‹ à¦¹à§Ÿà§‡à¦›à§‡! à¦‡à¦¨à¦¬à¦•à§à¦¸ à¦šà§‡à¦• à¦•à¦°à§à¦¨à¥¤");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "à¦ªà§à¦°à¦•à§à¦°à¦¿à§Ÿà¦¾à¦Ÿà¦¿ à¦¸à¦®à§à¦ªà¦¨à§à¦¨ à¦•à¦°à¦¾ à¦¯à¦¾à§Ÿà¦¨à¦¿à¥¤");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-3.5 py-6 sm:p-5 relative overflow-x-hidden animate-screen-enter">
      <button
        onClick={onToggleTheme}
        className="absolute top-6 right-6 p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-card)] cursor-pointer"
        title="à¦¥à¦¿à¦® à¦ªà¦°à¦¿à¦¬à¦°à§à¦¤à¦¨ à¦•à¦°à§à¦¨"
      >
        {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
      </button>

      <div className="w-full max-w-md p-5 sm:p-7 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-card)] shadow-xl">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="p-2.5 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">TuitionDesk</h1>
            <p className="text-xs text-[var(--text-muted)]">à¦à¦¨à§à¦¡-à¦Ÿà§-à¦à¦¨à§à¦¡ à¦¸à¦¿à¦•à¦¿à¦‰à¦° à¦Ÿà¦¿à¦šà¦¾à¦° à¦ªà§‹à¦°à§à¦Ÿà¦¾à¦²</p>
          </div>
        </div>

        <h2 className="text-lg font-bold mt-4 mb-1">
          {mode === "SIGNUP"
            ? "à¦¨à¦¤à§à¦¨ à¦Ÿà¦¿à¦šà¦¾à¦° à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦–à§à¦²à§à¦¨"
            : mode === "FORGOT"
            ? "à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦ªà§à¦¨à¦°à§à¦¦à§à¦§à¦¾à¦° à¦•à¦°à§à¦¨"
            : "à¦†à¦ªà¦¨à¦¾à¦° à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿà§‡ à¦²à¦—à¦‡à¦¨ à¦•à¦°à§à¦¨"}
        </h2>
        <p className="text-xs text-[var(--text-muted)] mb-5">
          {mode === "SIGNUP"
            ? "à¦à¦•à¦Ÿà¦¿ à¦¶à¦•à§à¦¤à¦¿à¦¶à¦¾à¦²à§€ à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦¸à§‡à¦Ÿ à¦•à¦°à§à¦¨â€”à¦†à¦ªà¦¨à¦¾à¦° à¦¸à¦¬ à¦¬à§à¦¯à¦¾à¦šà§‡à¦° à¦¹à¦¿à¦¸à¦¾à¦¬ à¦ªà¦¿à¦¸à¦¿ à¦“ à¦«à§‹à¦¨à§‡ à¦¸à§à¦°à¦•à§à¦·à¦¿à¦¤ à¦¥à¦¾à¦•à¦¬à§‡à¥¤"
            : mode === "FORGOT"
            ? "à¦†à¦ªà¦¨à¦¾à¦° à¦¨à¦¿à¦¬à¦¨à§à¦§à¦¿à¦¤ à¦‡à¦®à§‡à¦‡à¦² à¦¦à¦¿à¦¨, à¦†à¦®à¦°à¦¾ à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦°à¦¿à¦¸à§‡à¦Ÿ à¦²à¦¿à¦‚à¦• à¦ªà¦¾à¦ à¦¿à§Ÿà§‡ à¦¦à§‡à¦¬à¥¤"
            : "à¦†à¦ªà¦¨à¦¾à¦° à¦‡à¦®à§‡à¦‡à¦² à¦“ à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦…à¦¥à¦¬à¦¾ Google à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦¦à¦¿à§Ÿà§‡ à¦ªà§à¦°à¦¬à§‡à¦¶ à¦•à¦°à§à¦¨à¥¤"}
        </p>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-medium">
            {errorMsg}
          </div>
        )}
        {infoMsg && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium">
            {infoMsg}
          </div>
        )}

        <form key={mode} onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">à¦‡à¦®à§‡à¦‡à¦² à¦…à§à¦¯à¦¾à¦¡à§à¦°à§‡à¦¸</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
              <input
                required
                name={`${mode.toLowerCase()}_email`}
                autoComplete={mode === "LOGIN" ? "email" : "off"}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
              />
            </div>
          </div>

          {mode !== "FORGOT" && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[var(--text-muted)]">à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡</label>
                {mode === "SIGNUP" ? (
                  <button
                    type="button"
                    onClick={generateStrongPassword}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" /> à¦¸à§à¦Ÿà§à¦°à¦‚ à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦¸à¦¾à¦œà§‡à¦¶à¦¨
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchMode("FORGOT")}
                    className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦­à§à¦²à§‡ à¦—à§‡à¦›à§‡à¦¨?
                  </button>
                )}
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
                <input
                  required
                  name={`${mode.toLowerCase()}_password`}
                  autoComplete={mode === "LOGIN" ? "current-password" : "new-password"}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                  title={showPassword ? "à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦²à§à¦•à¦¾à¦¨" : "à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡ à¦¦à§‡à¦–à§à¦¨"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {mode === "SIGNUP" && (
                <div className="mt-3 p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[var(--text-muted)]">à¦ªà¦¾à¦¸à¦“à§Ÿà¦¾à¦°à§à¦¡à§‡à¦° à¦¶à¦•à§à¦¤à¦¿ (Strength):</span>
                    <span
                      className={
                        passedCount <= 2
                          ? "text-[var(--danger)]"
                          : passedCount <= 4
                          ? "text-amber-500"
                          : "text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {passedCount <= 2 ? "à¦¦à§à¦°à§à¦¬à¦² (Weak)" : passedCount <= 4 ? "à¦®à¦¾à¦à¦¾à¦°à¦¿ (Good)" : "à¦–à§à¦¬à¦‡ à¦¶à¦•à§à¦¤à¦¿à¦¶à¦¾à¦²à§€ (Strong)"}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          passedCount >= step
                            ? passedCount <= 2
                              ? "bg-[var(--danger)]"
                              : passedCount <= 4
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                            : "bg-[var(--border-card)]"
                        }`}
                      />
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {checks.map((c) => (
                      <div
                        key={c.label}
                        className={`flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                          c.ok ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {c.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3.5 h-3.5 shrink-0" />}
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            disabled={loading}
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              "à¦…à¦ªà§‡à¦•à§à¦·à¦¾ à¦•à¦°à§à¦¨..."
            ) : mode === "SIGNUP" ? (
              <>
                à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦¤à§ˆà¦°à¦¿ à¦•à¦°à§à¦¨ <ArrowRight className="w-4 h-4" />
              </>
            ) : mode === "FORGOT" ? (
              <>
                à¦°à¦¿à¦¸à§‡à¦Ÿ à¦²à¦¿à¦‚à¦• à¦ªà¦¾à¦ à¦¾à¦¨ <KeyRound className="w-4 h-4" />
              </>
            ) : (
              <>
                à¦²à¦—à¦‡à¦¨ à¦•à¦°à§à¦¨ <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {mode !== "FORGOT" && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <div className="flex-1 h-px bg-[var(--border-card)]" />
              <span>à¦…à¦¥à¦¬à¦¾</span>
              <div className="flex-1 h-px bg-[var(--border-card)]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:opacity-85 border border-[var(--border-card)] text-sm font-semibold transition active:scale-95 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.2 7.24 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.89 0 10.42s.37 2.97 1.01 4.25l4.01-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.79 0 3.41.62 4.68 1.82l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.8 1.01 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.98-5.22Z"
                />
              </svg>
              Continue with Google
            </button>
          </>
        )}

        <div className="mt-5 pt-4 border-t border-[var(--border-card)] text-center">
          <button
            type="button"
            onClick={() => switchMode(mode === "LOGIN" ? "SIGNUP" : "LOGIN")}
            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {mode === "SIGNUP"
              ? "à¦†à¦—à§‡ à¦¥à§‡à¦•à§‡à¦‡ à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦†à¦›à§‡? à¦²à¦—à¦‡à¦¨ à¦•à¦°à§à¦¨"
              : mode === "FORGOT"
              ? "à¦²à¦—à¦‡à¦¨ à¦ªà§‡à¦œà§‡ à¦«à¦¿à¦°à§‡ à¦¯à¦¾à¦¨"
              : "à¦¨à¦¤à§à¦¨ à¦‡à¦‰à¦œà¦¾à¦°? à¦«à§à¦°à¦¿ à¦Ÿà¦¿à¦šà¦¾à¦° à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦¤à§ˆà¦°à¦¿ à¦•à¦°à§à¦¨"}
          </button>
        </div>
      </div>
    </div>
  );
}
