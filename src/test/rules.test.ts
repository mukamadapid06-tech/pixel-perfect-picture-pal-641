import { describe, expect, it } from "vitest";

import { formatRupiah, formatTanggal, normalizeWhatsapp, terbilang } from "@/lib/format";
import { attendancePercent, summarizeAttendance } from "@/lib/rekap";
import { validateImport } from "@/lib/student-import";

describe("format Indonesia", () => {
  it("menulis Rupiah seperti Rp 1.250.000", () => {
    expect(formatRupiah(1250000)).toBe("Rp 1.250.000");
  });

  it("menulis tanggal seperti 08 Desember 2026", () => {
    expect(formatTanggal("2026-12-08")).toBe("08 Desember 2026");
  });

  it("memakai zona WIB untuk waktu menjelang tengah malam UTC", () => {
    expect(formatTanggal("2026-12-07T18:30:00Z")).toBe("08 Desember 2026");
  });

  it("mengubah nomor 08xx menjadi 628xx untuk WhatsApp", () => {
    expect(normalizeWhatsapp("0812-3456-7890")).toBe("6281234567890");
  });

  it("menyebut nominal kuitansi dengan huruf", () => {
    expect(terbilang(150000)).toBe("Seratus lima puluh ribu rupiah");
  });
});

describe("rekap absensi", () => {
  it("menganggap siswa hadir kecuali yang dicatat sakit, izin, atau alpa", () => {
    const rekap = summarizeAttendance(["a", "b"], 20, [
      { student_id: "a", status: "sakit" },
      { student_id: "a", status: "alpa" },
    ]);
    expect(rekap.get("a")).toEqual({ hadir: 18, sakit: 1, izin: 0, alpa: 1, persen: 90 });
    expect(rekap.get("b")?.persen).toBe(100);
  });

  it("menghitung persentase kehadiran", () => {
    expect(attendancePercent(20, 5)).toBe(75);
  });
});

describe("impor siswa dari Excel", () => {
  const classes = [{ id: "c1", name: "VII-A" }];
  const base = { Nama: "Budi", "Jenis Kelamin (L/P)": "L", Kelas: "vii-a" };

  it("menerima baris yang lengkap", () => {
    const [row] = validateImport([{ NIS: "100", ...base, "Tanggal Lahir": "17/05/2013" }], {
      existingNis: new Set(),
      classes,
    });
    expect(row?.errors).toEqual([]);
    expect(row?.classId).toBe("c1");
    expect(row?.birth_date).toBe("2013-05-17");
  });

  it("menandai NIS ganda di dalam berkas", () => {
    const rows = validateImport(
      [
        { NIS: "100", ...base },
        { NIS: "100", ...base },
      ],
      { existingNis: new Set(), classes },
    );
    expect(rows[0]?.errors).toEqual([]);
    expect(rows[1]?.errors).toContain("NIS sama dengan baris 2");
  });

  it("menandai NIS yang sudah terdaftar", () => {
    const [row] = validateImport([{ NIS: "100", ...base }], {
      existingNis: new Set(["100"]),
      classes,
    });
    expect(row?.errors).toContain("NIS sudah terdaftar di sekolah ini");
  });

  it("menandai kelas yang belum ada dan jenis kelamin yang salah", () => {
    const [row] = validateImport(
      [{ NIS: "101", Nama: "Ani", "Jenis Kelamin (L/P)": "X", Kelas: "IX-Z" }],
      { existingNis: new Set(), classes },
    );
    expect(row?.errors).toEqual(['Jenis kelamin harus L atau P', 'Kelas "IX-Z" belum ada']);
  });
});
