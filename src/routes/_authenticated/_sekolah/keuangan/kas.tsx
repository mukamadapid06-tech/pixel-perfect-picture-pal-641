import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileSpreadsheet } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, Field, Loading, PageHeader, Panel, Pill } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { exportExcel } from "@/lib/export";
import { METODE } from "@/lib/finance";
import {
  currentMonthWib,
  formatJam,
  formatRupiah,
  formatTanggal,
  todayWib,
  toWibDate,
  wibDayBounds,
} from "@/lib/format";
import { fetchAll } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/_sekolah/keuangan/kas")({
  component: KasPage,
});

interface KasRow {
  id: string;
  receipt_no: string;
  paid_at: string;
  total: number;
  method: "tunai" | "transfer";
  voided_at: string | null;
  students: { name: string } | null;
}

function KasPage() {
  const { sekolah } = Route.useRouteContext();
  const [start, setStart] = useState(`${currentMonthWib()}-01`);
  const [end, setEnd] = useState(todayWib());

  const kas = useQuery({
    queryKey: ["finance", "kas", sekolah.id, start, end],
    enabled: !!start && !!end && start <= end,
    queryFn: () => {
      const bounds = wibDayBounds(start, end);
      return fetchAll<KasRow>((from, to) =>
        supabase
          .from("payments")
          .select("id, receipt_no, paid_at, total, method, voided_at, students(name)")
          .eq("school_id", sekolah.id)
          .gte("paid_at", bounds.from)
          .lte("paid_at", bounds.to)
          .order("paid_at", { ascending: false })
          .order("id")
          .range(from, to),
      );
    },
  });

  const days = useMemo(() => {
    const map = new Map<string, { rows: KasRow[]; total: number }>();
    for (const row of kas.data ?? []) {
      const day = toWibDate(row.paid_at);
      const group = map.get(day) ?? { rows: [], total: 0 };
      group.rows.push(row);
      if (!row.voided_at) group.total += row.total;
      map.set(day, group);
    }
    return [...map.entries()];
  }, [kas.data]);

  const sah = (kas.data ?? []).filter((r) => !r.voided_at);
  const total = sah.reduce((sum, r) => sum + r.total, 0);
  const tunai = sah.filter((r) => r.method === "tunai").reduce((sum, r) => sum + r.total, 0);

  return (
    <>
      <PageHeader
        title="Kas Masuk"
        description="Semua pembayaran yang diterima dalam rentang tanggal."
        actions={
          <Button
            variant="outline"
            disabled={(kas.data ?? []).length === 0}
            onClick={() =>
              exportExcel(`Kas-Masuk-${start}-sd-${end}.xlsx`, "Kas Masuk", [
                ["Tanggal", "Jam", "No Kuitansi", "Siswa", "Cara Bayar", "Jumlah", "Keterangan"],
                ...(kas.data ?? []).map((r) => [
                  formatTanggal(r.paid_at),
                  formatJam(r.paid_at),
                  r.receipt_no,
                  r.students?.name ?? "",
                  METODE[r.method],
                  r.voided_at ? 0 : r.total,
                  r.voided_at ? "Dibatalkan" : "",
                ]),
                ["", "", "", "", "Total", total, ""],
              ])
            }
          >
            <FileSpreadsheet /> Excel
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Dari tanggal" htmlFor="kas-start">
          <Input id="kas-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field
          label="Sampai tanggal"
          htmlFor="kas-end"
          error={start > end ? "Tanggal akhir harus sama atau setelah tanggal awal." : undefined}
        >
          <Input id="kas-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>

      {kas.isLoading ? (
        <Loading />
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Panel>
              <p className="text-sm font-semibold text-muted-foreground">Total pemasukan</p>
              <p className="text-2xl font-extrabold">{formatRupiah(total)}</p>
            </Panel>
            <Panel>
              <p className="text-sm font-semibold text-muted-foreground">Tunai</p>
              <p className="text-2xl font-extrabold">{formatRupiah(tunai)}</p>
            </Panel>
            <Panel>
              <p className="text-sm font-semibold text-muted-foreground">Transfer</p>
              <p className="text-2xl font-extrabold">{formatRupiah(total - tunai)}</p>
            </Panel>
          </div>

          {days.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="Belum ada pembayaran pada rentang tanggal ini" />
            </div>
          ) : (
            days.map(([day, group]) => (
              <section key={day} className="mt-5">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-extrabold">{formatTanggal(day)}</h2>
                  <p className="font-bold">{formatRupiah(group.total)}</p>
                </div>
                <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                  {group.rows.map((r) => (
                    <li key={r.id}>
                      <Link
                        to="/keuangan/kuitansi/$id"
                        params={{ id: r.id }}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-muted"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{r.students?.name}</span>
                          <span className="text-sm text-muted-foreground">
                            {r.receipt_no} · {formatJam(r.paid_at)} · {METODE[r.method]}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {r.voided_at ? <Pill tone="danger">Batal</Pill> : null}
                          <span className={r.voided_at ? "font-bold line-through" : "font-bold"}>
                            {formatRupiah(r.total)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </>
  );
}
