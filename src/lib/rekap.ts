export type AbsenceStatus = "sakit" | "izin" | "alpa";

export interface AttendanceSummary {
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  persen: number;
}

/** Persentase kehadiran: hari hadir dibagi hari efektif, dibulatkan. */
export function attendancePercent(days: number, absent: number): number {
  if (days <= 0) return 0;
  return Math.round(((days - absent) / days) * 100);
}

/** Siswa yang tidak tercatat sakit/izin/alpa pada hari yang diabsen dianggap hadir. */
export function summarizeAttendance(
  studentIds: string[],
  days: number,
  absences: { student_id: string; status: AbsenceStatus }[],
): Map<string, AttendanceSummary> {
  const result = new Map<string, AttendanceSummary>();
  for (const id of studentIds) {
    result.set(id, { hadir: days, sakit: 0, izin: 0, alpa: 0, persen: days > 0 ? 100 : 0 });
  }
  for (const a of absences) {
    const row = result.get(a.student_id);
    if (!row) continue;
    row[a.status] += 1;
    row.hadir = Math.max(row.hadir - 1, 0);
  }
  for (const row of result.values()) {
    row.persen = attendancePercent(days, row.sakit + row.izin + row.alpa);
  }
  return result;
}
