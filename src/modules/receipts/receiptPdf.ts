import {
  StudentCycle,
  TeacherProfile,
  getTeacherPaymentAccounts,
  PaymentProvider,
  getWeekdayLabels,
} from "../../core/db";

export interface ReceiptPdfPayload {
  teacher: TeacherProfile;
  student: StudentCycle;
  rangeLabel: string;
  completedDays: number;
  targetDays: number;
  monthlyFee: number;
  ratePerDay: number;
  status: "PENDING" | "PAID";
  paidDateTime?: string;
  dates: { date: string; time?: string; status: "PRESENT" | "ABSENT" }[];
  formatEnDate: (iso: string) => string;
}

const PROVIDER_COLORS: Record<PaymentProvider, string> = {
  bKash: "#e2136e",
  Nagad: "#f6921e",
  Rocket: "#8c3494",
  Upay: "#0066b3",
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateReceiptPdfBlob(
  data: ReceiptPdfPayload
): Promise<{ blob: Blob; pngBlob: Blob | null; fileName: string }> {
  const scale = 2;
  const logicalW = 920;
  const accounts = getTeacherPaymentAccounts(data.teacher);
  const hasAccounts = accounts.length > 0;
  const headerH = hasAccounts ? (accounts.length > 2 ? 196 : 168) : 138;
  const rowCount = Math.max(1, data.dates.length);
  const logicalH = 435 + headerH + rowCount * 44;

  const canvas = document.createElement("canvas");
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, logicalW, logicalH);

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.10)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 20, 20, logicalW - 40, logicalH - 40, 20);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 20, 20, logicalW - 40, logicalH - 40, 20);
  ctx.stroke();

  // Gradient Header
  ctx.save();
  roundRect(ctx, 20, 20, logicalW - 40, headerH, 20);
  ctx.clip();
  const grad = ctx.createLinearGradient(20, 20, logicalW - 20, 20 + headerH);
  grad.addColorStop(0, "#064e3b");
  grad.addColorStop(0.55, "#0f766e");
  grad.addColorStop(1, "#115e59");
  ctx.fillStyle = grad;
  ctx.fillRect(20, 20, logicalW - 40, headerH);

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.beginPath();
  ctx.arc(logicalW - 90, 60, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 32px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(data.teacher.name || "Teacher", 48, 70);

  ctx.font = "600 16px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "#a7f3d0";
  const subParts = [
    data.teacher.designation || "Private Tutor",
    data.teacher.phone,
    data.teacher.address,
  ].filter(Boolean);
  ctx.fillText(subParts.join("   \u2022   "), 48, 102);

  // Render up to 4 Payment Method Pills in 2 columns
  if (hasAccounts) {
    accounts.forEach((acc, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = 48 + col * 310;
      const py = 122 + row * 34;

      ctx.fillStyle = PROVIDER_COLORS[acc.method] || "#e2136e";
      roundRect(ctx, px, py, 74, 26, 6);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 13px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(acc.method, px + 37, py + 18);
      ctx.textAlign = "left";

      ctx.fillStyle = "#fef08a";
      ctx.font = "700 16px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(acc.number, px + 84, py + 19);
    });
  }

  // Status Stamp
  const isPaid = data.status === "PAID";
  const isComplete = data.completedDays >= data.targetDays;
  ctx.save();
  ctx.translate(logicalW - 165, 86);
  ctx.rotate(-0.05);

  const stampBg = isPaid ? "#dcfce7" : isComplete ? "#fee2e2" : "#e0f2fe";
  const stampBorder = isPaid ? "#16a34a" : isComplete ? "#dc2626" : "#0284c7";
  const stampText = isPaid ? "#15803d" : isComplete ? "#b91c1c" : "#0369a1";
  const stampLabel = isPaid ? "PAID \u2713" : isComplete ? "PAYMENT PENDING" : "IN PROGRESS";

  ctx.fillStyle = stampBg;
  roundRect(ctx, -118, -24, 236, 48, 10);
  ctx.fill();
  ctx.strokeStyle = stampBorder;
  ctx.lineWidth = 2.5;
  roundRect(ctx, -118, -24, 236, 48, 10);
  ctx.stroke();

  ctx.fillStyle = stampText;
  ctx.font = "800 18px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(stampLabel, 0, 7);
  ctx.restore();

  let y = 20 + headerH + 38;
  const receiptId = `TD-${String(data.student.currentCycle || 1).padStart(2, "0")}${String(
    data.completedDays
  ).padStart(2, "0")}`;

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 22px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("OFFICIAL TUITION RECEIPT", 48, y);

  ctx.textAlign = "right";
  ctx.fillStyle = "#64748b";
  ctx.font = "700 14px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`Receipt #${receiptId}`, logicalW - 48, y - 2);
  ctx.textAlign = "left";

  y += 26;
  ctx.fillStyle = "#475569";
  ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`Billing Period: ${data.rangeLabel}`, 48, y);

  y += 20;
  ctx.fillStyle = "#f8fafc";
  roundRect(ctx, 48, y, logicalW - 96, 114, 14);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 48, y, logicalW - 96, 114, 14);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(logicalW / 2 + 20, y + 16);
  ctx.lineTo(logicalW / 2 + 20, y + 98);
  ctx.stroke();

  const clsText = /^\d+$/.test(data.student.classLevel.trim())
    ? `Class ${data.student.classLevel.trim()}`
    : data.student.classLevel;

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 19px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`${data.student.name} (${clsText})`, 70, y + 36);

  ctx.fillStyle = "#334155";
  ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`Guardian Phone: ${data.student.guardianPhone || "N/A"}`, 70, y + 66);
  ctx.fillText(
    `Completed Classes: ${data.completedDays} / ${data.targetDays} Days`,
    70,
    y + 94
  );

  ctx.textAlign = "right";
  ctx.fillStyle = "#0f766e";
  ctx.font = "800 21px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`Monthly Fee: BDT ${data.monthlyFee}`, logicalW - 70, y + 38);

  ctx.fillStyle = "#334155";
  ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`Rate Per Class: BDT ${data.ratePerDay}`, logicalW - 70, y + 66);

  if (isPaid && data.paidDateTime) {
    ctx.fillStyle = "#15803d";
    ctx.font = "700 15px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(`Paid On: ${data.paidDateTime}`, logicalW - 70, y + 94);
  } else {
    ctx.fillStyle = "#64748b";
    ctx.fillText(
      `Earned So Far: BDT ${Math.round(data.completedDays * data.ratePerDay * 100) / 100}`,
      logicalW - 70,
      y + 94
    );
  }
  ctx.textAlign = "left";

  y += 138;
  ctx.fillStyle = "#0f172a";
  roundRect(ctx, 48, y, logicalW - 96, 40, 10);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("DATE, DAY & TIME", 70, y + 25);
  ctx.fillText("CLASS STATUS", 370, y + 25);
  ctx.textAlign = "right";
  ctx.fillText("AMOUNT", logicalW - 70, y + 25);
  ctx.textAlign = "left";

  y += 42;
  const sorted = [...data.dates].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(48, y, logicalW - 96, 44);
    ctx.fillStyle = "#64748b";
    ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("No class dates recorded yet.", 70, y + 28);
    y += 44;
  } else {
    sorted.forEach((row, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
      ctx.fillRect(48, y, logicalW - 96, 44);

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(48, y + 44);
      ctx.lineTo(logicalW - 48, y + 44);
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 15px 'Segoe UI', Arial, sans-serif";
      const wd = getWeekdayLabels(row.date).enShort;
      const dtLabel = `${data.formatEnDate(row.date)}${wd ? ` (${wd})` : ""}${row.time ? ` - ${row.time}` : ""}`;
      ctx.fillText(dtLabel, 70, y + 28);

      const isPresent = row.status === "PRESENT";
      ctx.fillStyle = isPresent ? "#15803d" : "#dc2626";
      ctx.font = "700 15px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(isPresent ? "â— Present (Taught)" : "\u2715 Absent", 370, y + 28);

      ctx.textAlign = "right";
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 15px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(isPresent ? `BDT ${data.ratePerDay}` : "BDT 0", logicalW - 70, y + 28);
      ctx.textAlign = "left";
      y += 44;
    });
  }

  y += 16;
  ctx.fillStyle = isPaid ? "#ecfdf5" : "#f0fdfa";
  roundRect(ctx, 48, y, logicalW - 96, 52, 12);
  ctx.fill();
  ctx.strokeStyle = isPaid ? "#6ee7b7" : "#99f6e4";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 48, y, logicalW - 96, 52, 12);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 18px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(isPaid ? "TOTAL AMOUNT PAID" : "TOTAL PAYABLE AMOUNT", 70, y + 32);

  ctx.textAlign = "right";
  ctx.fillStyle = isPaid ? "#15803d" : "#0f766e";
  ctx.font = "800 22px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`BDT ${data.monthlyFee}`, logicalW - 70, y + 34);
  ctx.textAlign = "left";

  y += 74;
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 13px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("Verified Digital Money Receipt  \u2022  TuitionDesk", 48, y);

  ctx.textAlign = "right";
  ctx.fillText(`Authorized by ${data.teacher.name || "Teacher"}`, logicalW - 48, y);
  ctx.textAlign = "left";

  const pngBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );

  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.96);
  const jpegBase64 = jpegDataUrl.split(",")[1];
  const jpegBytes = Uint8Array.from(atob(jpegBase64), (c) => c.charCodeAt(0));

  const pdfPtW = 595.28;
  const pdfPtH = Math.round((logicalH / logicalW) * pdfPtW);

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const xref: number[] = [0];

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr("%PDF-1.4\n");
  xref.push(offset);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  xref.push(offset);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  xref.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfPtW} ${pdfPtH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );
  xref.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  const contentStream = `q ${pdfPtW} 0 0 ${pdfPtH} 0 0 cm /Im0 Do Q\n`;
  xref.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefStart = offset;
  pushStr(`xref\n0 ${xref.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < xref.length; i++) {
    pushStr(`${String(xref[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const blob = new Blob(chunks as BlobPart[], { type: "application/pdf" });
  const safeName = data.student.name.replace(/[^a-zA-Z0-9_-]/g, "_");
  return { blob, pngBlob, fileName: `Receipt_${safeName}_${data.status}.pdf` };
}
