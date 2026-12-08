import { normalizeWhatsapp } from "./format";

export type RawRow = Record<string, unknown>;

export interface ImportRow {
  line: number;
  nis: string;
  nisn: string;
  name: string;
  gender: "L" | "P" | "";
  birth_place: string;
  birth_date: string | null;
  address: string;
  guardian_name: string;
  guardian_whatsapp: string;
  className: string;
  classId: string | null;
  errors: string[];
}

export const TEMPLATE_HEADERS = [
  "NIS",
  "NISN",
  "Nama",
  "Jenis Kelamin (L/P)",
  "Tempat Lahir",
  "Tanggal Lahir (HH/BB/TTTT)",
  "Alamat",
  "Nama Wali",
  "No WhatsApp Wali",
  "Kelas",
];

const ALIASES: Record<string, string[]> = {
  nis: ["nis", "nomorinduk", "noinduk"],
  nisn: ["nisn"],
  name: ["nama", "namalengkap", "namasiswa"],
  gender: ["jeniskelamin", "jeniskelaminlp", "jk", "lp", "kelamin"],
  birth_place: ["tempatlahir"],
  birth_date: ["tanggallahir", "tanggallahirhhbbtttt", "tgllahir"],
  address: ["alamat"],
  guardian_name: ["namawali", "wali", "namaorangtua", "orangtua"],
  guardian_whatsapp: ["nowhatsappwali", "whatsappwali", "nowawali", "wawali", "nohpwali", "nohp"],
  className: ["kelas"],
};

function key(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pick(row: RawRow, field: string): string {
  const wanted = ALIASES[field] ?? [];
  for (const [header, value] of Object.entries(row)) {
    if (wanted.includes(key(header))) return String(value ?? "").trim();
  }
  return "";
}

/** Menerima 2013-05-17, 17/05/2013 dan 17-05-2013. */
export function parseTanggal(text: string): string | null | undefined {
  const t = text.trim();
  if (!t) return null;
  let y: number, m: number, d: number;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const local = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (local) [y, m, d] = [Number(local[3]), Number(local[2]), Number(local[1])];
  else return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return undefined;
  }
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseGender(text: string): "L" | "P" | "" {
  const t = key(text);
  if (["l", "lakilaki", "laki", "pria"].includes(t)) return "L";
  if (["p", "perempuan", "wanita"].includes(t)) return "P";
  return "";
}

/**
 * Memeriksa baris hasil baca Excel/CSV. Baris kosong dilewati; baris bermasalah
 * tetap dikembalikan dengan daftar `errors` agar bisa ditandai di pratinjau.
 */
export function validateImport(
  rows: RawRow[],
  opts: { existingNis: Set<string>; classes: { id: string; name: string }[] },
): ImportRow[] {
  const classByName = new Map(opts.classes.map((c) => [key(c.name), c.id]));
  const seen = new Map<string, number>();
  const result: ImportRow[] = [];

  rows.forEach((raw, index) => {
    const nis = pick(raw, "nis");
    const name = pick(raw, "name");
    const className = pick(raw, "className");
    const genderText = pick(raw, "gender");
    const dateText = pick(raw, "birth_date");
    const waText = pick(raw, "guardian_whatsapp");
    if (!nis && !name && !className && !genderText) return;

    const errors: string[] = [];
    const line = index + 2;

    if (!nis) errors.push("NIS belum diisi");
    else if (opts.existingNis.has(nis)) errors.push("NIS sudah terdaftar di sekolah ini");
    else if (seen.has(nis)) errors.push(`NIS sama dengan baris ${seen.get(nis)}`);
    if (nis && !seen.has(nis)) seen.set(nis, line);

    if (!name) errors.push("Nama belum diisi");

    const gender = parseGender(genderText);
    if (!gender) errors.push("Jenis kelamin harus L atau P");

    const birth = parseTanggal(dateText);
    if (birth === undefined) errors.push("Tanggal lahir tidak dikenali (contoh: 17/05/2013)");

    const classId = classByName.get(key(className)) ?? null;
    if (!className) errors.push("Kelas belum diisi");
    else if (!classId) errors.push(`Kelas "${className}" belum ada`);

    const wa = normalizeWhatsapp(waText);
    if (waText && !wa) errors.push("No WhatsApp wali tidak wajar");

    result.push({
      line,
      nis,
      nisn: pick(raw, "nisn"),
      name,
      gender,
      birth_place: pick(raw, "birth_place"),
      birth_date: birth ?? null,
      address: pick(raw, "address"),
      guardian_name: pick(raw, "guardian_name"),
      guardian_whatsapp: wa,
      className,
      classId,
      errors,
    });
  });

  return result;
}
