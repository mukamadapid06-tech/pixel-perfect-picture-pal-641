import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { EmptyState, Field, Loading, NativeSelect, PageHeader } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { exportExcel, exportPdfTable } from "@/lib/export";
import { currentMonthWib, formatBulan, monthRange } from "@/lib/format";
import { fetchAll, schoolDataQuery } from "@/lib/queries";
import { summarizeAttendance, type AbsenceStatus } from "@/lib/rekap";

export const Route = createFileRoute("/_authenticated/_sekolah/absensi/rekap")({
  head: () => ({ meta: [{ title: "Rekap Absensi – SekolahKu" }] }),
  component: RekapPage,
});

function RekapPage() {
  const { sekolah } = Route.useRouteContext();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const [classId, setClassId] = useState("");
  const [month, setMonth] = useState(currentMonthWib());

  const firstClass = data.data?.classes[0]?.id ?? "";
  useEffect(() => {
    if (!classId && firstClass) setClassId(firstClass);
  }, [classId, firstClass]);

  const rekap = useQuery({
    queryKey: ["attendance", "rekap", classId, month],
    enabled: !!classId && /^\d{4}-\d{2}$/.test(month),
    queryFn: async () => {
      const range = monthRange(month);
      const { data: sessions, error } = await supabase
        .from("attendance_sessions")
        .select("id")
        .eq("class_id", classId)
        .gte("date", range.start)
        .lte("date", range.end);
      if (error) throw new Error(error.message);
      const ids = sessions.map((s) => s.id);
      const absences =
        ids.length === 0
          ? []
          : await fetchAll<{ student_id: string; status: AbsenceStatus }>((from, to) =>
              supabase
                .from("attendance_absences")
                .select("student_id, status")
                .in("session_id", ids)
                .order("id")
                .range(from, to),
            );
      return { days: ids.length, absences };
    },
  });

  const students = useMemo(
    () => (data.data?.students ?? []).filter((s) => s.class_id === classId && s.status === "aktif"),
    [data.data, classId],
  );
  const summary = useMemo(
    () =>
      summarizeAttendance(
        students.map((s) => s.id),
        rekap.data?.days ?? 0,
        rekap.data?.absences ?? [],
      ),
    [students, rekap.data],
  );

  if (data.isLoading || !data.data) return <Loading />;

  const className = data.data.classes.find((c) => c.id === classId)?.name ?? "";
  const bulan = formatBulan(`${month}-01`);
  const head = ["No", "NIS", "Nama", "Hadir", "Sakit", "Izin", "Alpa", "Kehadiran"];
  const body = students.map((s, i) => {
    const r = summary.get(s.id);
    return [
      i + 1,
      s.nis,
      s.name,
      r?.hadir ?? 0,
      r?.sakit ?? 0,
      r?.izin ?? 0,
      r?.alpa ?? 0,
      `${r?.persen ?? 0}%`,
    ];
  });
  const days = rekap.data?.days ?? 0;
  const filename = `Rekap-Absensi-${className}-${month}`;

  return (
    <>
      <PageHeader
        title="Rekap Absensi"
        description="Jumlah hadir, sakit, izin, dan alpa tiap siswa dalam satu bulan."
        actions={
          <Button asChild variant="outline">
            <Link to="/absensi">Kembali</Link>
          </Button>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kelas" htmlFor="rekap-class">
          <NativeSelect id="rekap-class" value={classId} onChange={(e) => setClassId(e.target.value)}>
            {data.data.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Bulan" htmlFor="rekap-month">
          <Input
            id="rekap-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value || currentMonthWib())}
          />
        </Field>
      </div>

      {rekap.isLoading ? (
        <Loading />
      ) : days === 0 ? (
        <div className="mt-5">
          <EmptyState
            title="Belum ada absensi di bulan ini"
            description={`Kelas ${className} belum pernah diabsen pada ${bulan}.`}
          />
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              {bulan} · {days} hari diabsen
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  exportPdfTable({
                    filename: `${filename}.pdf`,
                    kop: sekolah,
                    title: `Rekap Absensi Kelas ${className}`,
                    subtitle: `${bulan} · ${days} hari diabsen`,
                    head,
                    body,
                  })
                }
              >
                <FileDown /> PDF
              </Button>
              <Button
                variant="outline"
                onClick={() => exportExcel(`${filename}.xlsx`, "Rekap", [head, ...body])}
              >
                <FileSpreadsheet /> Excel
              </Button>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[560px] text-left">
              <thead className="bg-muted text-sm text-muted-foreground">
                <tr>
                  {head.map((h) => (
                    <th key={h} className="px-3 py-2.5 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((row) => (
                  <tr key={String(row[1])} className="border-t">
                    {row.map((cell, i) => (
                      <td key={i} className={i === 2 ? "px-3 py-2.5 font-semibold" : "px-3 py-2.5"}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
