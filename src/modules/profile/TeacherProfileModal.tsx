import { useState } from "react";
import {
  X,
  UserCheck,
  Phone,
  MapPin,
  Award,
  Wallet,
  Check,
  ChevronDown,
  Plus,
  Trash2,
} from "lucide-react";
import {
  TeacherProfile,
  PaymentProvider,
  PaymentAccount,
  getTeacherPaymentAccounts,
} from "../../core/db";

const u = (s: string) => JSON.parse(`"${s}"`);

const PROVIDERS: { name: PaymentProvider; bg: string; ring: string }[] = [
  { name: "bKash", bg: "bg-[#E2136E]", ring: "ring-[#E2136E]/40" },
  { name: "Nagad", bg: "bg-[#F6921E]", ring: "ring-[#F6921E]/40" },
  { name: "Rocket", bg: "bg-[#8C3494]", ring: "ring-[#8C3494]/40" },
  { name: "Upay", bg: "bg-[#0066B3]", ring: "ring-[#0066B3]/40" },
];

interface Props {
  initialProfile: TeacherProfile;
  onClose: () => void;
  onSave: (profile: TeacherProfile) => void;
}

export function TeacherProfileModal({ initialProfile, onClose, onSave }: Props) {
  const [name, setName] = useState(initialProfile.name || "");
  const [designation, setDesignation] = useState(initialProfile.designation || "");
  const [phone, setPhone] = useState(initialProfile.phone || "");
  const [address, setAddress] = useState(initialProfile.address || "");
  const [accounts, setAccounts] = useState<PaymentAccount[]>(() =>
    getTeacherPaymentAccounts(initialProfile)
  );

  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>("bKash");
  const [newNumber, setNewNumber] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const activeProviderMeta =
    PROVIDERS.find((p) => p.name === selectedProvider) || PROVIDERS[0];

  const handleAddAccount = () => {
    const clean = newNumber.trim();
    if (!clean) return;
    const filtered = accounts.filter((a) => a.method !== selectedProvider);
    setAccounts([...filtered, { method: selectedProvider, number: clean }]);
    setNewNumber("");
    // à¦ªà¦°à§‡à¦° à¦…à¦¬à§à¦¯à¦¬à¦¹à§ƒà¦¤ à¦ªà§à¦°à§‹à¦­à¦¾à¦‡à¦¡à¦¾à¦° à¦…à¦Ÿà§‹-à¦¸à¦¿à¦²à§‡à¦•à§à¦Ÿ à¦•à¦°à¦¾
    const used = new Set([...filtered.map((a) => a.method), selectedProvider]);
    const nextFree = PROVIDERS.find((p) => !used.has(p.name));
    if (nextFree) setSelectedProvider(nextFree.name);
  };

  const handleRemoveAccount = (method: PaymentProvider) => {
    setAccounts(accounts.filter((a) => a.method !== method));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAccounts = [...accounts];
    if (newNumber.trim()) {
      const idx = finalAccounts.findIndex((a) => a.method === selectedProvider);
      if (idx >= 0) {
        finalAccounts[idx] = { method: selectedProvider, number: newNumber.trim() };
      } else {
        finalAccounts.push({ method: selectedProvider, number: newNumber.trim() });
      }
    }

    onSave({
      name: name.trim() || initialProfile.name,
      designation: designation.trim(),
      phone: phone.trim(),
      address: address.trim(),
      paymentAccounts: finalAccounts,
      paymentMethod: finalAccounts[0]?.method || "bKash",
      paymentNote: finalAccounts[0]?.number || "",
    });
    onClose();
  };

  return (
    <div
      onClick={onClose}
      style={{ fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', 'Inter', sans-serif" }}
      className="fixed inset-0 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[var(--bg-card)] border border-[var(--border-card)] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-w-md w-full max-h-[92vh] overflow-y-auto no-scrollbar shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-card)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[var(--accent)]" />
            {u("\\u099f\\u09bf\\u099a\\u09be\\u09b0 \\u09aa\\u09cd\\u09b0\\u09cb\\u09ab\\u09be\\u0987\\u09b2 \\u0993 \\u09b0\\u09bf\\u09b8\\u09bf\\u099f \\u09a4\\u09a5\\u09cd\\u09af")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
              {u("\\u09b6\\u09bf\\u0995\\u09cd\\u09b7\\u0995\\u09c7\\u09b0 \\u09a8\\u09be\\u09ae")}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Md. Fahim Ahmed"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] mb-1">
              <Award className="w-3.5 h-3.5 text-[var(--accent)]" />
              {u("\\u09aa\\u09a6\\u09ac\\u09bf / \\u09af\\u09cb\\u0997\\u09cd\\u09af\\u09a4\\u09be")}
            </label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="Private Tutor"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] mb-1">
                <Phone className="w-3.5 h-3.5 text-[var(--accent)]" />
                {u("\\u09ae\\u09cb\\u09ac\\u09be\\u0987\\u09b2 \\u09a8\\u09ae\\u09cd\\u09ac\\u09b0")}
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="018XXXXXXXX"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] mb-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                {u("\\u09a0\\u09bf\\u0995\\u09be\\u09a8\\u09be")}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jhenaidah"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {/* à¦•à¦¾à¦¸à§à¦Ÿà¦® à¦ªà§à¦°à¦¿à¦®à¦¿à§Ÿà¦¾à¦® à¦ªà§‡à¦®à§‡à¦¨à§à¦Ÿ à¦®à¦¾à¦§à§à¦¯à¦® à¦¡à§à¦°à¦ªà¦¡à¦¾à¦‰à¦¨ + à¦®à¦¾à¦²à§à¦Ÿà¦¿-à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ */}
          <div className="space-y-2">
            <label className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
              <span className="flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5 text-[var(--accent)]" />
                {u("\\u09aa\\u09c7\\u09ae\\u09c7\\u09a8\\u09cd\\u099f \\u0985\\u09cd\\u09af\\u09be\\u0995\\u09be\\u0989\\u09a8\\u09cd\\u099f\\u09b8\\u09ae\\u09c2\\u09b9")}
              </span>
              <span className="text-[11px] opacity-80">bKash / Nagad / Rocket / Upay</span>
            </label>

            <div className="flex items-center gap-2 relative">
              {/* à¦•à¦¾à¦¸à§à¦Ÿà¦® à¦¡à§à¦°à¦ªà¦¡à¦¾à¦‰à¦¨ à¦Ÿà§à¦°à¦¿à¦—à¦¾à¦° */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] hover:border-[var(--accent)] transition cursor-pointer"
                >
                  <span
                    className={`px-2 py-0.5 rounded-md ${activeProviderMeta.bg} text-white text-[11px] font-extrabold tracking-wide`}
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
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] font-semibold focus:outline-none focus:border-[var(--accent)]"
              />

              <button
                type="button"
                onClick={handleAddAccount}
                title={u("\\u09a8\\u09ae\\u09cd\\u09ac\\u09b0 \\u09af\\u09cb\\u0997 \\u0995\\u09b0\\u09c1\\u09a8")}
                className="px-3 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 hover:opacity-85 font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {u("\\u09af\\u09cb\\u0997")}
              </button>
            </div>

            {/* à¦¯à§‹à¦— à¦•à¦°à¦¾ à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿà¦—à§à¦²à§‹à¦° à¦ªà§à¦°à¦¿à¦®à¦¿à§Ÿà¦¾à¦® à¦šà¦¿à¦ª à¦¤à¦¾à¦²à¦¿à¦•à¦¾ */}
            {accounts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {accounts.map((acc) => {
                  const meta =
                    PROVIDERS.find((p) => p.name === acc.method) || PROVIDERS[0];
                  return (
                    <div
                      key={acc.method}
                      className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-card)] text-xs font-bold"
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
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--accent)] text-white font-bold hover:opacity-90 transition cursor-pointer mt-1"
          >
            <Check className="w-4 h-4" />
            {u("\\u09aa\\u09cd\\u09b0\\u09cb\\u09ab\\u09be\\u0987\\u09b2 \\u09b8\\u09c7\\u09ad \\u0995\\u09b0\\u09c1\\u09a8")}
          </button>
        </form>
      </div>
    </div>
  );
}
