import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";

export type School = Tables<"schools">;
export type AcademicYear = Tables<"academic_years">;
export type SchoolClass = Tables<"classes">;
export type Student = Tables<"students">;
export type Invoice = Tables<"invoices">;
export type FeeType = Tables<"fee_types">;
export type Payment = Tables<"payments">;
export type SchoolRole = Enums<"school_role">;

export interface StudentWithClass extends Student {
  class_id: string | null;
  class_name: string;
}

/** Data API mengembalikan paling banyak 1000 baris per permintaan; ambil per halaman. */
export async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const size = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

export const membershipQuery = queryOptions({
  queryKey: ["membership"],
  staleTime: 30_000,
  queryFn: async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const { data, error } = await supabase
      .from("school_members")
      .select("role, schools(*)")
      .eq("user_id", auth.user.id)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return {
      userId: auth.user.id,
      email: auth.user.email ?? "",
      role: data?.role ?? null,
      school: data?.schools ?? null,
    };
  },
});

export interface SchoolData {
  years: AcademicYear[];
  year: AcademicYear | null;
  /** Kelas pada tahun ajaran aktif. */
  classes: SchoolClass[];
  allClasses: SchoolClass[];
  students: StudentWithClass[];
}

export function schoolDataQuery(schoolId: string) {
  return queryOptions({
    queryKey: ["school-data", schoolId],
    staleTime: 15_000,
    queryFn: async (): Promise<SchoolData> => {
      const [yearsRes, classesRes] = await Promise.all([
        supabase
          .from("academic_years")
          .select("*")
          .eq("school_id", schoolId)
          .order("start_date", { ascending: false }),
        supabase
          .from("classes")
          .select("*")
          .eq("school_id", schoolId)
          .is("deleted_at", null)
          .order("grade_level")
          .order("name"),
      ]);
      if (yearsRes.error) throw new Error(yearsRes.error.message);
      if (classesRes.error) throw new Error(classesRes.error.message);
      const years = yearsRes.data;
      const allClasses = classesRes.data;
      const year = years.find((y) => y.is_active) ?? null;
      const classes = year ? allClasses.filter((c) => c.academic_year_id === year.id) : [];

      const students = await fetchAll<Student>((from, to) =>
        supabase
          .from("students")
          .select("*")
          .eq("school_id", schoolId)
          .is("deleted_at", null)
          .order("name")
          .order("id")
          .range(from, to),
      );
      const enrollments = year
        ? await fetchAll<{ student_id: string; class_id: string }>((from, to) =>
            supabase
              .from("enrollments")
              .select("student_id, class_id")
              .eq("academic_year_id", year.id)
              .order("id")
              .range(from, to),
          )
        : [];
      const classOf = new Map(enrollments.map((e) => [e.student_id, e.class_id]));
      const className = new Map(allClasses.map((c) => [c.id, c.name]));

      return {
        years,
        year,
        classes,
        allClasses,
        students: students.map((s) => {
          const classId = classOf.get(s.id) ?? null;
          return {
            ...s,
            class_id: classId,
            class_name: classId ? (className.get(classId) ?? "") : "",
          };
        }),
      };
    },
  });
}

/** Pesan error yang ramah untuk ditampilkan ke pengguna. */
export function pesanError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (/duplicate key|already exists/i.test(raw)) {
    if (/students_school_id_nis/i.test(raw)) return "NIS itu sudah dipakai siswa lain.";
    return "Data yang sama sudah ada.";
  }
  if (/row-level security|permission denied/i.test(raw)) {
    return "Anda tidak punya izin untuk melakukan ini.";
  }
  if (/failed to fetch|network/i.test(raw)) {
    return "Koneksi internet terputus. Silakan coba lagi.";
  }
  if (/violates foreign key/i.test(raw)) {
    return "Data ini masih dipakai di tempat lain sehingga tidak bisa dihapus.";
  }
  return raw || "Terjadi kesalahan. Silakan coba lagi.";
}
