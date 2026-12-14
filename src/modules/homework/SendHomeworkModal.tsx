import { openUrl } from "@tauri-apps/plugin-opener";
import { useState } from "react";
import { X, Paperclip, MessageCircle, FileText, CheckCircle2, Eraser } from "lucide-react";
import { StudentCycle } from "../../core/db";

const u = (s: string) => JSON.parse(`"${s}"`);

interface Props {
  student: StudentCycle;
  onClose: () => void;
}

const formatBdWhatsAppPhone = (raw: string) => {
  const digits = (raw || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.length === 11 && digits.startsWith("01")) return `88${digits}`;
  if (digits.length === 10 && digits.startsWith("1")) return `880${digits}`;
  return digits;
};

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export function SendHomeworkModal({ student, onClose }: Props) {
  const hasSavedPhone = Boolean(student.guardianPhone && student.guardianPhone.trim());
  const [topic, setTopic] = useState("");
  const [phone, setPhone] = useState(student.guardianPhone || "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [copiedNote, setCopiedNote] = useState(false);
  const isAndroid = /Android/i.test(navigator.userAgent);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setCopiedNote(false);

    if (!isAndroid && file.type.startsWith("image/") && navigator.clipboard && "write" in navigator.clipboard) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })]);
        setCopiedNote(true);
      } catch {
        setCopiedNote(false);
      }
    }
  };

  const buildMessage = () => {
    const fileLine = selectedFile
      ? `\n${u("\\u09b8\\u0982\\u09af\\u09c1\\u0995\\u09cd\\u09a4 \\u09ab\\u09be\\u0987\\u09b2:")} ${selectedFile.name}`
      : "";
    return `*${u("\\u0986\\u0997\\u09be\\u09ae\\u09c0\\u0995\\u09be\\u09b2\\u09c7\\u09b0 \\u09aa\\u09dc\\u09be \\u0993 \\u09a8\\u09bf\\u09b0\\u09cd\\u09a6\\u09c7\\u09b6\\u09a8\\u09be")}*\n${u("\\u09b8\\u09cd\\u099f\\u09c1\\u09a1\\u09c7\\u09a8\\u09cd\\u099f:")} ${student.name} (${student.classLevel})\n\n${
      topic.trim() || u("\\u0986\\u099c\\u0995\\u09c7\\u09b0 \\u0995\\u09cd\\u09b2\\u09be\\u09b8\\u09c7\\u09b0 \\u09aa\\u09dc\\u09be\\u0997\\u09c1\\u09b2\\u09cb \\u09b0\\u09bf\\u09ad\\u09bf\\u09b6\\u09a8 \\u09a6\\u09bf\\u09df\\u09c7 \\u0986\\u09b8\\u09ac\\u09c7\\u0964")
    }${fileLine}`;
  };

  const handleSend = async () => {
    const message = buildMessage();
    const formattedPhone = formatBdWhatsAppPhone(hasSavedPhone ? student.guardianPhone || "" : phone);

    if (isAndroid && selectedFile) {
      const nativeBridge = (
        window as unknown as {
          AndroidNative?: {
            saveLocalFile?: (base64Data: string, fileName: string, mimeType: string) => void;
          };
        }
      ).AndroidNative;

      if (nativeBridge?.saveLocalFile) {
        const dataUrl = await fileToDataUrl(selectedFile);
        nativeBridge.saveLocalFile(
          dataUrl,
          selectedFile.name,
          selectedFile.type || "application/octet-stream"
        );
      }
    }

    const webUrl = formattedPhone
      ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;

    const targetUrl = isAndroid
      ? formattedPhone
        ? `whatsapp://send?phone=${formattedPhone}&text=${encodeURIComponent(message)}`
        : `whatsapp://send?text=${encodeURIComponent(message)}`
      : webUrl;

    try {
      await openUrl(targetUrl);
    } catch {
      window.open(webUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="animate-backdrop-in fixed inset-0 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
      <div className="animate-modal-in bg-[var(--bg-card)] border border-[var(--border-card)] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-card)]">
          <div>
            <h3 className="text-lg font-bold">{u("\\u09aa\\u09dc\\u09be \\u0993 \\u09ab\\u09be\\u0987\\u09b2 \\u09aa\\u09be\\u09a0\\u09be\\u09a8")}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {u("\\u09aa\\u09cd\\u09b0\\u09be\\u09aa\\u0995:")} <span className="font-semibold text-[var(--text-main)]">{student.name}</span> (WhatsApp)
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-[var(--text-muted)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!hasSavedPhone && (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
              {u("\\u0985\\u09ad\\u09bf\\u09ad\\u09be\\u09ac\\u0995\\u09c7\\u09b0 WhatsApp \\u09a8\\u09ae\\u09cd\\u09ac\\u09b0 (\\u09ab\\u09be\\u0981\\u0995\\u09be \\u09b0\\u09be\\u0996\\u09b2\\u09c7 WhatsApp-\\u098f \\u0997\\u09bf\\u09df\\u09c7 \\u0995\\u09a8\\u09cd\\u099f\\u09be\\u0995\\u09cd\\u099f \\u09ac\\u09be\\u099b\\u09a4\\u09c7 \\u09aa\\u09be\\u09b0\\u09ac\\u09c7\\u09a8)")}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017... / 88017..."
              className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none"
            />
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              {u("\\u0986\\u0997\\u09be\\u09ae\\u09c0\\u0995\\u09be\\u09b2 \\u0995\\u09c0 \\u09aa\\u09dc\\u09ac\\u09c7 / \\u09b9\\u09cb\\u09ae\\u0993\\u09df\\u09be\\u09b0\\u09cd\\u0995 \\u09b2\\u09bf\\u0996\\u09c1\\u09a8")}
            </label>
            {topic.length > 0 && (
              <button
                type="button"
                onClick={() => setTopic("")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 text-rose-500 border border-rose-500/25 hover:bg-rose-500/20 transition cursor-pointer"
              >
                <Eraser className="w-3 h-3" /> Clear All
              </button>
            )}
          </div>
          <textarea
            rows={3}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={u("\\u09af\\u09c7\\u09ae\\u09a8: \\u0985\\u09a7\\u09cd\\u09af\\u09be\\u09df \\u09ea-\\u098f\\u09b0 \\u09b8\\u09c3\\u099c\\u09a8\\u09b6\\u09c0\\u09b2 \\u09e7-\\u09eb \\u09a8\\u0982 \\u098f\\u09ac\\u0982 \\u09a8\\u09bf\\u099a\\u09c7\\u09b0 \\u09b6\\u09c0\\u099f\\u099f\\u09bf \\u09ad\\u09be\\u09b2\\u09cb \\u0995\\u09b0\\u09c7 \\u09aa\\u09dc\\u09c7 \\u0986\\u09b8\\u09ac\\u09c7...")}
            className="w-full p-3 text-sm rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-card)] outline-none resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
            {u("\\u09b2\\u09cb\\u0995\\u09be\\u09b2 \\u09ab\\u09be\\u0987\\u09b2 \\u09ac\\u09be\\u099b\\u09be\\u0987 \\u0995\\u09b0\\u09c1\\u09a8 (PDF, \\u099b\\u09ac\\u09bf, \\u09b6\\u09c0\\u099f)")}
          </label>
          <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-[var(--border-card)] bg-[var(--bg-subtle)] hover:opacity-85 cursor-pointer transition text-sm">
            <Paperclip className="w-4 h-4 text-[var(--accent)]" />
            <span>
              {selectedFile
                ? u("\\u0985\\u09a8\\u09cd\\u09af \\u09ab\\u09be\\u0987\\u09b2 \\u09aa\\u09b0\\u09bf\\u09ac\\u09b0\\u09cd\\u09a4\\u09a8 \\u0995\\u09b0\\u09c1\\u09a8")
                : u("\\u0995\\u09ae\\u09cd\\u09aa\\u09bf\\u0989\\u099f\\u09be\\u09b0 \\u09ac\\u09be \\u09ab\\u09cb\\u09a8 \\u09a5\\u09c7\\u0995\\u09c7 \\u09ab\\u09be\\u0987\\u09b2 \\u09ac\\u09be\\u099b\\u09c1\\u09a8")}
            </span>
            <input type="file" onChange={handleFileChange} className="hidden" />
          </label>

          {selectedFile && (
            <div className="mt-2.5 p-3 rounded-xl bg-[var(--accent-soft)] text-xs flex items-start gap-2">
              <FileText className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-[var(--text-main)]">{selectedFile.name}</p>
                <p className="text-[var(--text-muted)] mt-0.5">
                  {isAndroid ? (
                    <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {u("\u0985\u09ad\u09bf\u09ad\u09be\u09ac\u0995\u09c7\u09b0 WhatsApp \u0996\u09c1\u09b2\u09ac\u09c7 \u098f\u09ac\u0982 \u0985\u09cd\u09af\u09be\u099f\u09be\u099a \u0996\u09c1\u09b2\u09b2\u09c7\u0987 \u098f\u0987 \u09ab\u09be\u0987\u09b2\u099f\u09bf \u09e7 \u09a8\u09ae\u09cd\u09ac\u09b0\u09c7 \u09aa\u09be\u09ac\u09c7\u09a8\u0964")}
                      </span>
                    </span>
                  ) : copiedNote ? (
                    <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {u("\u099b\u09ac\u09bf\u099f\u09bf \u0995\u09cd\u09b2\u09bf\u09aa\u09ac\\u09cb\\u09b0\\u09cd\\u09a1\\u09c7 \\u0995\\u09aa\\u09bf \\u09b9\\u09df\\u09c7\\u099b\\u09c7! WhatsApp \\u099a\\u09cd\\u09af\\u09be\\u099f\\u09c7 Ctrl+V \\u099a\\u09be\\u09aa\\u09c1\\u09a8\\u0964")}
                    </span>
                  ) : (
                    u("WhatsApp \\u099a\\u09cd\\u09af\\u09be\\u099f \\u0996\\u09cb\\u09b2\\u09be\\u09b0 \\u09aa\\u09b0 \\u09ab\\u09be\\u0987\\u09b2\\u099f\\u09bf \\u099a\\u09cd\\u09af\\u09be\\u099f\\u09c7 \\u09a1\\u09cd\\u09b0\\u09cd\\u09af\\u09be\\u0997 \\u0995\\u09b0\\u09c7 \\u09a6\\u09bf\\u09a8\\u0964")
                  )}
                </p>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleSend()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-white text-sm font-semibold transition active:scale-95 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          {isAndroid
            ? u("\u0985\u09ad\u09bf\u09ad\u09be\u09ac\u0995\u09c7\u09b0 WhatsApp-\u098f \u09aa\u09be\u09a0\u09be\u09a8")
            : u("\u09b8\u09b0\u09be\u09b8\u09b0\u09bf WhatsApp-\u098f \u09aa\u09be\u09a0\u09be\u09a8")}
        </button>
      </div>
    </div>
  );
}