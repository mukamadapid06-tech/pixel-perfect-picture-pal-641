import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronRight, ClipboardCheck, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";

import { Loading, PageHeader, Panel } from "@/components/app-ui";
import { supabase } from "@/integrations/supabase/client";
import {
  currentMonthWib,
  formatBulan,
  formatRupiah,
  formatTanggal,
  monthRange,
  todayWib,
  wibDayBounds,
} from "@/lib/format";
import { fetchAll, schoolDataQuery } from "@/lib/queries";
import { attendancePercent } from "@/lib/rekap";

export const Route = createFileRoute("/_authenticated/_sekolah/beranda")({
  head: () => ({ meta: [{ title: "Beranda – SekolahKu" }] }),
  component: BerandaPage,
});

function BerandaPage() {
  const { sekolah, peran } = Route.useRouteContext();
  const today = todayWib();
  const month = currentMonthWib();
  const bisaKeuangan = peran !== "guru";
  const data = useQuery(schoolDataQuery(sekolah.id));

  const absensi = useQuery({
    queryKey: ["dashboard-attendance", sekolah.id, today],
    queryFn: async () => {
      const { data: sessions, error } = await supabase
        .from("attendance_sessions")
        .select("id, class_id")
        .eq("school_id", sekolah.id)
        .eq("date", today);
      if (error) throw new Error(error.message);
      const ids = sessions.map((s) => s.id);
      let absent = 0;
      if (ids.length > 0) {
        const { count, error: failure } = await supabase
          .from("attendance_absences")
          .select("id", { count: "exact", head: true })
          .in("session_id", ids);
        if (failure) throw new Error(failure.message);
        absent = count ?? 0;
      }
      return { classIds: sessions.map((s) => s.class_id), absent };
    },
  });

  const keuangan = useQuery({
    queryKey: ["dashboard-finance", sekolah.id, month],
    enabled: bisaKeuangan,
    queryFn: async () => {
      const range = monthRange(month);
      const bounds = wibDayBounds(range.start, range.end);
      const payments = await fetchAll<{ total: number }>((from, to) =>
        supabase
          .from("payments")
          .select("total")
          .eq("school_id", sekolah.id)
          .is("voided_at", null)
          .gte("paid_at", bounds.from)
          .lte("paid_at", bounds.to)
          .order("id")
          .range(from, to),
      );
      const unpaid = await fetchAll<{
        student_id: string;
        amount: number;
        discount: number;
        paid_amount: number;
      }>((from, to) =>
        supabase
          .from("invoices")
          .select("student_id, amount, discount, paid_amount")
          .eq("school_id", sekolah.id)
          .in("status", ["belum", "sebagian"])
          .order("id")
          .range(from, to),
      );
      return {
        income: payments.reduce((sum, p) => sum + p.total, 0),
        arrears: unpaid.reduce((sum, i) => sum + i.amount - i.discount - i.paid_amount, 0),
        debtors: new Set(unpaid.map((i) => i.student_id)).size,
      };
    },
  });

  if (data.isLoading || !data.data) return <Loading />;

  const aktif = data.data.students.filter((s) => s.status === "aktif");
  const attended = new Set(absensi.data?.classIds ?? []);
  const enrolledAttended = aktif.filter((s) => s.class_id && attended.has(s.class_id)).length;
  const hadirPersen = attendancePercent(enrolledAttended, absensi.data?.absent ?? 0);
  const isSunday = new Date(`${today}T12:00:00+07:00`).getUTCDay() === 0;
  const belumAbsen = isSunday
    ? []
    : data.data.classes.filter(
        (c) => !attended.has(c.id) && aktif.some((s) => s.class_id === c.id),
      );

  return (
    <>
      <PageHeader title="Beranda" description={`Hari ini, ${formatTanggal(today)}`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users className="size-5" />} label="Siswa aktif" value={String(aktif.length)} />
        <Stat
          icon={<ClipboardCheck className="size-5" />}
          label="Kehadiran hari ini"
          value={attended.size > 0 ? `${hadirPersen}%` : "–"}
          note={
            attended.size > 0
              ? `${attended.size} dari ${data.data.classes.length} kelas sudah diabsen`
              : "Belum ada kelas diabsen"
          }
        />
        {bisaKeuangan ? (
          <>
            <Stat
              icon={<Wallet className="size-5" />}
              label={`Pemasukan ${formatBulan(`${month}-01`)}`}
              value={keuangan.data ? formatRupiah(keuangan.data.income) : "…"}
            />
            <Stat
              icon={<AlertTriangle className="size-5" />}
              label="Tunggakan"
              value={keuangan.data ? formatRupiah(keuangan.data.arrears) : "…"}
              note={keuangan.data ? `${keuangan.data.debtors} siswa` : ""}
            />
          </>
        ) : null}
      </div>

      <h2 className="mb-3 mt-8 text-xl font-extrabold">Yang perlu dikerjakan</h2>
      <div className="grid gap-2">
        {data.data.students.length === 0 ? (
          <Reminder to="/siswa/impor" text="Belum ada data siswa. Impor dari Excel sekarang." />
        ) : null}
        {belumAbsen.map((c) => (
          <Reminder
            key={c.id}
            to="/absensi"
            search={{ kelas: c.id }}
            text={`Kelas ${c.name} belum diabsen hari ini`}
          />
        ))}
        {bisaKeuangan && keuangan.data && keuangan.data.debtors > 0 ? (
          <Reminder
            to="/keuangan"
            text={`${keuangan.data.debtors} siswa masih punya tunggakan`}
          />
        ) : null}
        {data.data.students.length > 0 &&
        belumAbsen.length === 0 &&
        !(bisaKeuangan && keuangan.data && keuangan.data.debtors > 0) ? (
          <Panel className="text-muted-foreground">Semua beres. Tidak ada yang tertunda.</Panel>
        ) : null}
      </div>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <Panel className="min-w-0">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span className="shrink-0 text-primary">{icon}</span>
        <span className="truncate text-sm font-semibold">{label}</span>
      </div>
      <p className="mt-2 truncate text-2xl font-extrabold tracking-tight">{value}</p>
      {note ? <p className="mt-0.5 text-sm text-muted-foreground">{note}</p> : null}
    </Panel>
  );
}

function Reminder({
  to,
  text,
  search,
}: {
  to: "/absensi" | "/keuangan" | "/siswa/impor";
  text: string;
  search?: { kelas: string };
}) {
  const className =
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border bg-warning-soft px-4 py-3.5 font-semibold text-warning hover:border-warning";
  const inner = (
    <>
      <span>{text}</span>
      <ChevronRight className="size-5" />
    </>
  );
  if (to === "/absensi") {
    return (
      <Link to="/absensi" search={search ?? {}} className={className}>
        {inner}
      </Link>
    );
  }
  return (
    <Link to={to} className={className}>
      {inner}
    </Link>
  );
}
