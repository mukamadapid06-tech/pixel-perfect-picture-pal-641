const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const WIB = "Asia/Jakarta";

/** 1250000 -> "Rp 1.250.000" */
export function formatRupiah(value: number): string {
  const n = Math.round(value);
  const digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}Rp ${digits}`;
}

export function parseRupiah(text: string): number {
  const digits = text.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

/** Tanggal kalender (YYYY-MM-DD) di zona WIB untuk sebuah waktu. */
export function toWibDate(value: Date | string): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function todayWib(): string {
  return toWibDate(new Date());
}

/** "2026-12-08" atau waktu ISO -> "08 Desember 2026" */
export function formatTanggal(value: string | null | undefined): string {
  if (!value) return "-";
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : toWibDate(value);
  const [y, m, d] = iso.split("-");
  const bulan = BULAN[Number(m) - 1];
  if (!y || !d || !bulan) return "-";
  return `${d} ${bulan} ${y}`;
}

/** Waktu ISO -> "13.11" (WIB) */
export function formatJam(value: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

/** "2026-12-01" -> "Desember 2026" */
export function formatBulan(value: string | null | undefined): string {
  if (!value) return "";
  const [y, m] = value.split("-");
  const bulan = BULAN[Number(m) - 1];
  return bulan && y ? `${bulan} ${y}` : "";
}

/** "2026-12" untuk bulan berjalan di WIB */
export function currentMonthWib(): string {
  return todayWib().slice(0, 7);
}

export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split("-").map(Number);
  const year = y ?? 2000;
  const mon = m ?? 1;
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const mm = String(mon).padStart(2, "0");
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(last).padStart(2, "0")}` };
}

/** Awal dan akhir sebuah tanggal WIB sebagai waktu ISO (untuk menyaring waktu pembayaran). */
export function wibDayBounds(start: string, end: string): { from: string; to: string } {
  return { from: `${start}T00:00:00+07:00`, to: `${end}T23:59:59.999+07:00` };
}

/** "0812-3456-7890" -> "6281234567890"; kosong bila nomor tidak wajar. */
export function normalizeWhatsapp(text: string | null | undefined): string {
  let digits = (text ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : "";
}

export function waLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

const SATUAN = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

function sebut(n: number): string {
  if (n < 12) return SATUAN[n] ?? "";
  if (n < 20) return `${sebut(n - 10)} belas`;
  if (n < 100) return `${sebut(Math.floor(n / 10))} puluh ${sebut(n % 10)}`;
  if (n < 200) return `seratus ${sebut(n - 100)}`;
  if (n < 1000) return `${sebut(Math.floor(n / 100))} ratus ${sebut(n % 100)}`;
  if (n < 2000) return `seribu ${sebut(n - 1000)}`;
  if (n < 1_000_000) return `${sebut(Math.floor(n / 1000))} ribu ${sebut(n % 1000)}`;
  if (n < 1_000_000_000)
    return `${sebut(Math.floor(n / 1_000_000))} juta ${sebut(n % 1_000_000)}`;
  return `${sebut(Math.floor(n / 1_000_000_000))} miliar ${sebut(n % 1_000_000_000)}`;
}

/** 150000 -> "Seratus lima puluh ribu rupiah" */
export function terbilang(value: number): string {
  const n = Math.round(Math.abs(value));
  const text = n === 0 ? "nol" : sebut(n).replace(/\s+/g, " ").trim();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} rupiah`;
}

/** "VII-A" -> 7, "8B" -> 8, "Kelas 3" -> 3 */
export function guessGradeLevel(name: string): number {
  const upper = name.toUpperCase();
  const num = upper.match(/\d+/);
  if (num) return Math.min(Math.max(Number(num[0]), 1), 12);
  const roman = upper.match(/\b(XII|XI|X|IX|VIII|VII|VI|IV|V|III|II|I)\b/);
  const map: Record<string, number> = {
    I: 1,
    II: 2,
    III: 3,
    IV: 4,
    V: 5,
    VI: 6,
    VII: 7,
    VIII: 8,
    IX: 9,
    X: 10,
    XI: 11,
    XII: 12,
  };
  return roman?.[1] ? (map[roman[1]] ?? 1) : 1;
}

/** Tahun ajaran untuk sebuah tanggal: Juli-Juni. */
export function academicYearFor(date: string): { name: string; start: string; end: string } {
  const [y, m] = date.split("-").map(Number);
  const year = y ?? 2000;
  const startYear = (m ?? 1) >= 7 ? year : year - 1;
  return {
    name: `${startYear}/${startYear + 1}`,
    start: `${startYear}-07-01`,
    end: `${startYear + 1}-06-30`,
  };
}
