import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, CheckCircle2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState, Field, Loading, NativeSelect, PageHeader, Pill } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { formatTanggal, todayWib } from "@/lib/format";
import { pesanError, schoolDataQuery } from "@/lib/queries";
import type { AbsenceStatus } from "@/lib/rekap";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_sekolah/absensi/")({
  validateSearch: (search: Record<string, unknown>): { kelas?: string } => {
    const kelas = search["kelas"];
    return typeof kelas === "string" && kelas ? { kelas } : {};
  },
  head: () => ({ meta: [{ title: "Absensi – SekolahKu" }] }),
  component: AbsensiPage,
});

const PILIHAN: { value: AbsenceStatus; label: string; active: string }[] = [
  { value: "sakit", label: "Sakit", active: "bg-info text-primary-foreground border-info" },
  { value: "izin", label: "Izin", active: "bg-warning text-primary-foreground border-warning" },
  {
    value: "alpa",
    label: "Alpa",
    active: "bg-destructive text-destructive-foreground border-destructive",
  },
];

function AbsensiPage() {
  const { sekolah, peran } = Route.useRouteContext();
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const [classId, setClassId] = useState(search.kelas ?? "");
  const [date, setDate] = useState(todayWib());
  const [marks, setMarks] = useState<Map<string, AbsenceStatus>>(new Map());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const bisaUbah = peran !== "bendahara";

  const firstClass = data.data?.classes[0]?.id ?? "";
  useEffect(() => {
    if (!classId && firstClass) setClassId(firstClass);
  }, [classId, firstClass]);

  const saved = useQuery({
    queryKey: ["attendance", classId, date],
    enabled: !!classId && !!date,
    queryFn: async () => {
      const { data: session, error } = await supabase
        .from("attendance_sessions")
        .select("id, attendance_absences(student_id, status)")
        .eq("class_id", classId)
        .eq("date", date)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return session;
    },
  });

  useEffect(() => {
    if (saved.isFetching) return;
    setMarks(new Map((saved.data?.attendance_absences ?? []).map((a) => [a.student_id, a.status])));
    setDirty(false);
  }, [saved.data, saved.isFetching]);

  const students = useMemo(
    () => (data.data?.students ?? []).filter((s) => s.status === "aktif" && s.class_id === classId),
    [data.data, classId],
  );

  function toggle(studentId: string, status: AbsenceStatus) {
    setMarks((prev) => {
      const next = new Map(prev);
      if (next.get(studentId) === status) next.delete(studentId);
      else next.set(studentId, status);
      return next;
    });
    setDirty(true);
  }

  async function save() {
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const { data: session, error } = await supabase
        .from("attendance_sessions")
        .upsert(
          {
            school_id: sekolah.id,
            class_id: classId,
            date,
            recorded_by: auth.user?.id ?? null,
          },
          { onConflict: "class_id,date" },
        )
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      const { error: clearFailure } = await supabase
        .from("attendance_absences")
        .delete()
        .eq("session_id", session.id);
      if (clearFailure) throw new Error(clearFailure.message);
      const absences = students.flatMap((s) => {
        const status = marks.get(s.id);
        return status
          ? [{ school_id: sekolah.id, session_id: session.id, student_id: s.id, status }]
          : [];
      });
      if (absences.length > 0) {
        const { error: failure } = await supabase.from("attendance_absences").insert(absences);
        if (failure) throw new Error(failure.message);
      }
      toast.success("Absensi tersimpan.");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-attendance"] });
    } catch (e) {
      toast.error(pesanError(e));
    } finally {
      setBusy(false);
    }
  }

  if (data.isLoading || !data.data) return <Loading />;

  const count = (status: AbsenceStatus) =>
    students.filter((s) => marks.get(s.id) === status).length;
  const tidakHadir = students.filter((s) => marks.has(s.id)).length;

  return (
    <>
      <PageHeader
        title="Absensi"
        description="Semua siswa dianggap hadir. Ketuk hanya yang sakit, izin, atau alpa."
        actions={
          <Button asChild variant="outline">
            <Link to="/absensi/rekap">
              <BarChart3 /> Rekap Bulanan
            </Link>
          </Button>
        }
      />

      {data.data.classes.length === 0 ? (
        <EmptyState
          title="Belum ada kelas"
          description="Tambahkan kelas di Pengaturan terlebih dahulu."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kelas" htmlFor="att-class">
              <NativeSelect
                id="att-class"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                {data.data.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Tanggal" htmlFor="att-date">
              <Input
                id="att-date"
                type="date"
                max={todayWib()}
                value={date}
                onChange={(e) => setDate(e.target.value || todayWib())}
              />
            </Field>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-semibold">{formatTanggal(date)}</span>
            {saved.data ? (
              <Pill tone="success">
                <CheckCircle2 className="mr-1 size-4" /> Sudah diabsen
              </Pill>
            ) : (
              <Pill tone="warning">Belum diabsen</Pill>
            )}
          </div>

          {saved.isLoading ? (
            <Loading />
          ) : students.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="Belum ada siswa aktif di kelas ini" />
            </div>
          ) : (
            <>
              <ul className="mt-3 divide-y overflow-hidden rounded-2xl border bg-card">
                {students.map((s, i) => {
                  const current = marks.get(s.id);
                  return (
                    <li
                      key={s.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 sm:px-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold">
                          <span className="mr-1 font-normal text-muted-foreground">{i + 1}.</span>
                          {s.name}
                        </p>
                        <p className={cn("text-sm", current ? "text-muted-foreground" : "text-success")}>
                          {current ? "Tidak hadir" : "Hadir"}
                        </p>
                      </div>
                      <div
                        className="flex shrink-0 gap-1.5"
                        role="group"
                        aria-label={`Kehadiran ${s.name}`}
                      >
                        {PILIHAN.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            disabled={!bisaUbah}
                            aria-pressed={current === p.value}
                            onClick={() => toggle(s.id, p.value)}
                            className={cn(
                              "h-11 min-w-14 rounded-lg border-2 px-2 font-bold disabled:opacity-60",
                              current === p.value ? p.active : "border-border bg-card text-foreground",
                            )}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="no-print sticky bottom-20 mt-4 grid gap-3 rounded-2xl border bg-card p-3 shadow-soft sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center lg:bottom-4">
                <p className="font-semibold">
                  Hadir {students.length - tidakHadir} · Sakit {count("sakit")} · Izin {count("izin")} ·
                  Alpa {count("alpa")}
                </p>
                {bisaUbah ? (
                  <Button size="lg" disabled={busy || (!!saved.data && !dirty)} onClick={save}>
                    {busy ? "Menyimpan…" : saved.data ? "Simpan Perubahan" : "Simpan Absensi"}
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
