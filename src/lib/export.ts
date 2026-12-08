import { formatJam, formatRupiah, formatTanggal, terbilang } from "./format";

type Cell = string | number;

export interface Kop {
  name: string;
  address?: string | null;
  phone?: string | null;
}

/** Unduh tabel sebagai berkas Excel (.xlsx). */
export async function exportExcel(filename: string, sheetName: string, rows: Cell[][]) {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const widths = (rows[0] ?? []).map((_, col) => ({
    wch: Math.min(Math.max(...rows.map((r) => String(r[col] ?? "").length), 6) + 2, 40),
  }));
  sheet["!cols"] = widths;
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName.slice(0, 31));
  XLSX.writeFile(book, filename);
}

/** Baca lembar pertama berkas Excel/CSV menjadi baris bertajuk kolom; semua nilai berupa teks. */
export async function readSpreadsheet(file: File): Promise<Record<string, unknown>[]> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const name = book.SheetNames[0];
  const sheet = name ? book.Sheets[name] : undefined;
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    raw: false,
    defval: "",
    dateNF: "yyyy-mm-dd",
  });
}

/** Unduh tabel sebagai PDF A4 dengan kop sekolah. */
export async function exportPdfTable(opts: {
  filename: string;
  kop: Kop;
  title: string;
  subtitle?: string;
  head: string[];
  body: Cell[][];
  landscape?: boolean;
}) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: opts.landscape ? "l" : "p" });
  const width = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold").setFontSize(14);
  doc.text(opts.kop.name, width / 2, 14, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(9);
  const contact = [opts.kop.address, opts.kop.phone ? `Telp. ${opts.kop.phone}` : ""]
    .filter(Boolean)
    .join(" · ");
  if (contact) doc.text(contact, width / 2, 19, { align: "center" });
  doc.setLineWidth(0.4).line(14, 22, width - 14, 22);
  doc.setFont("helvetica", "bold").setFontSize(12);
  doc.text(opts.title, width / 2, 30, { align: "center" });
  if (opts.subtitle) {
    doc.setFont("helvetica", "normal").setFontSize(10);
    doc.text(opts.subtitle, width / 2, 35, { align: "center" });
  }
  autoTable(doc, {
    head: [opts.head],
    body: opts.body.map((r) => r.map(String)),
    startY: 40,
    styles: { fontSize: 9, cellPadding: 1.8 },
    headStyles: { fillColor: [31, 107, 74] },
    margin: { left: 14, right: 14 },
  });
  doc.save(opts.filename);
}

export interface ReceiptData {
  kop: Kop;
  receiptNo: string;
  paidAt: string;
  studentName: string;
  nis: string;
  className: string;
  method: string;
  cashier: string;
  note?: string | null;
  voided: boolean;
  items: { label: string; amount: number }[];
  total: number;
}

/** Unduh kuitansi sebagai PDF: A5 mendatar atau struk thermal 58 mm. */
export async function exportReceipt(data: ReceiptData, size: "a5" | "58mm") {
  const { jsPDF } = await import("jspdf");
  const filename = `Kuitansi-${data.receiptNo}${size === "58mm" ? "-struk" : ""}.pdf`;

  if (size === "58mm") {
    const lineH = 3.6;
    const probe = new jsPDF({ unit: "mm", format: [58, 200] });
    probe.setFontSize(8);
    const wrap = (text: string) => probe.splitTextToSize(text, 52) as string[];
    const lines: { text: string; bold?: boolean; align?: "center" | "right"; right?: string }[] =
      [];
    for (const t of wrap(data.kop.name)) lines.push({ text: t, bold: true, align: "center" });
    if (data.kop.address) for (const t of wrap(data.kop.address)) lines.push({ text: t, align: "center" });
    lines.push({ text: "--------------------------------" });
    lines.push({ text: "KUITANSI PEMBAYARAN", bold: true, align: "center" });
    if (data.voided) lines.push({ text: "*** DIBATALKAN ***", bold: true, align: "center" });
    lines.push({ text: `No   : ${data.receiptNo}` });
    lines.push({ text: `Tgl  : ${formatTanggal(data.paidAt)} ${formatJam(data.paidAt)}` });
    for (const t of wrap(`Nama : ${data.studentName}`)) lines.push({ text: t });
    lines.push({ text: `NIS  : ${data.nis}  Kelas: ${data.className || "-"}` });
    lines.push({ text: "--------------------------------" });
    for (const item of data.items) {
      for (const t of wrap(item.label)) lines.push({ text: t });
      lines.push({ text: "", right: formatRupiah(item.amount) });
    }
    lines.push({ text: "--------------------------------" });
    lines.push({ text: "TOTAL", bold: true, right: formatRupiah(data.total) });
    lines.push({ text: `Cara bayar: ${data.method}` });
    lines.push({ text: `Petugas: ${data.cashier}` });
    lines.push({ text: "" });
    lines.push({ text: "Terima kasih", align: "center" });

    const doc = new jsPDF({ unit: "mm", format: [58, lines.length * lineH + 10] });
    doc.setFontSize(8);
    let y = 6;
    for (const l of lines) {
      doc.setFont("helvetica", l.bold ? "bold" : "normal");
      if (l.align === "center") doc.text(l.text, 29, y, { align: "center" });
      else doc.text(l.text, 3, y);
      if (l.right) doc.text(l.right, 55, y, { align: "right" });
      y += lineH;
    }
    doc.save(filename);
    return;
  }

  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a5", orientation: "l" });
  const width = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold").setFontSize(14);
  doc.text(data.kop.name, 12, 14);
  doc.setFont("helvetica", "normal").setFontSize(9);
  const contact = [data.kop.address, data.kop.phone ? `Telp. ${data.kop.phone}` : ""]
    .filter(Boolean)
    .join(" · ");
  if (contact) doc.text(contact, 12, 19);
  doc.setFont("helvetica", "bold").setFontSize(13);
  doc.text("KUITANSI", width - 12, 14, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9);
  doc.text(`No. ${data.receiptNo}`, width - 12, 19, { align: "right" });
  doc.setLineWidth(0.4).line(12, 23, width - 12, 23);

  doc.setFontSize(10);
  const info: [string, string][] = [
    ["Sudah terima dari", `${data.studentName} (NIS ${data.nis})`],
    ["Kelas", data.className || "-"],
    ["Tanggal", `${formatTanggal(data.paidAt)}, pukul ${formatJam(data.paidAt)} WIB`],
    ["Cara bayar", data.method],
  ];
  let y = 30;
  for (const [label, value] of info) {
    doc.text(label, 12, y);
    doc.text(`: ${value}`, 48, y);
    y += 5.5;
  }
  autoTable(doc, {
    head: [["Untuk pembayaran", "Jumlah"]],
    body: data.items.map((i) => [i.label, formatRupiah(i.amount)]),
    foot: [["Total", formatRupiah(data.total)]],
    startY: y + 1,
    styles: { fontSize: 10, cellPadding: 1.8 },
    headStyles: { fillColor: [31, 107, 74] },
    footStyles: { fillColor: [235, 240, 235], textColor: 20 },
    columnStyles: { 1: { halign: "right", cellWidth: 45 } },
    margin: { left: 12, right: 12 },
  });
  const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  let after = (last?.finalY ?? y + 20) + 7;
  doc.setFont("helvetica", "italic").setFontSize(10);
  doc.text(`Terbilang: ${terbilang(data.total)}`, 12, after);
  doc.setFont("helvetica", "normal");
  if (data.note) {
    after += 5.5;
    doc.text(`Catatan: ${data.note}`, 12, after);
  }
  doc.text("Petugas,", width - 50, after + 8);
  doc.text(data.cashier, width - 50, after + 26);
  if (data.voided) {
    doc.setTextColor(200, 30, 30).setFont("helvetica", "bold").setFontSize(28);
    doc.text("DIBATALKAN", width / 2, 80, { align: "center", angle: 15 });
  }
  doc.save(filename);
}
