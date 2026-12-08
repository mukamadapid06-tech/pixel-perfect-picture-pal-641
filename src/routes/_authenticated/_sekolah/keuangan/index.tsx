import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileSpreadsheet, MessageCircle, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  EmptyState,
  Field,
  Loading,
  NativeSelect,
  PageHeader,
  Panel,
} from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { exportExcel } from "@/lib/export";
import { feeTypesQuery, labelTagihan, openInvoicesQuery, sisa } from "@/lib/finance";
import { currentMonthWib, formatBulan, formatRupiah, todayWib, waLink } from "@/lib/format";
import { pesanError, schoolDataQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/_sekolah/keuangan/")({
  component: TunggakanPage,
});

function TunggakanPage() {
  const { sekolah } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const feeTypes = useQuery(feeTypesQuery(sekolah.id));
  const open = useQuery(openInvoicesQuery(sekolah.id));
  const [feeType, setFeeType] = useState("");
  const [month, setMonth] = useState(currentMonthWib());
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [kelas, setKelas] = useState("");

  const firstFee = feeTypes.data?.[0]?.id ?? "";
  useEffect(() => {
    if (!feeType && firstFee) setFeeType(firstFee);
  }, [feeType, firstFee]);
  const selectedFee = feeTypes.data?.find((f) => f.id === feeType);

  const groups = useMemo(() => {
    const byStudent = new Map((data.data?.students ?? []).map((s) => [s.id, s]));
    const map = new Map<string, { total: number; labels: string[] }>();
    for (const inv of open.data ?? []) {
      const g = map.get(inv.student_id) ?? { total: 0, labels: [] };
      g.total += sisa(inv);
      g.labels.push(labelTagihan(inv.fee_types?.name, inv.period));
      map.set(inv.student_id, g);
    }
    const needle = q.trim().toLowerCase();
    return [...map.entries()]
      .flatMap(([id, g]) => {
        const student = byStudent.get(id);
        return student ? [{ student, ...g }] : [];
      })
      .filter(
        (g) =>
          (!kelas || g.student.class_id === kelas) &&
          (!needle ||
            g.student.name.toLowerCase().includes(needle) ||
            g.student.nis.toLowerCase().includes(needle)),
      )
      .sort((a, b) => b.total - a.total);
  }, [open.data, data.data, q, kelas]);

  async function generate() {
    if (!selectedFee) return;
    setBusy(true);
    const period = selectedFee.period === "bulanan" ? `${month}-01` : todayWib();
    const { data: created, error } = await supabase.rpc("generate_invoices", {
      _school: sekolah.id,
      _fee_type: selectedFee.id,
      _period: period,
    });
    setBusy(false);
    if (error) return toast.error(pesanError(error.message));
    if (created === 0) {
      toast.info("Tidak ada tagihan baru. Tagihan itu sudah dibuat, atau nominal per kelas belum diisi.");
    } else {
      toast.success(`${created} tagihan ${labelTagihan(selectedFee.name, selectedFee.period === "bulanan" ? period : null)} dibuat.`);
    }
    await queryClient.invalidateQueries({ queryKey: ["finance"] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard-finance"] });
  }

  if (data.isLoading || feeTypes.isLoading || open.isLoading || !data.data) return <Loading />;

  const total = groups.reduce((sum, g) => sum + g.total, 0);

  return (
    <>
      <PageHeader title="Keuangan" description="Buat tagihan dan pantau siapa yang belum bayar." />

      <Panel className="mb-6">
        <p className="text-lg font-bold">Buat tagihan untuk semua siswa</p>
        {(feeTypes.data ?? []).length === 0 ? (
          <p className="mt-1 text-muted-foreground">
            Belum ada jenis tagihan.{" "}
            <Link to="/keuangan/tagihan" className="font-semibold text-primary underline">
              Tambahkan SPP dan nominalnya
            </Link>{" "}
            terlebih dahulu.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <Field label="Jenis tagihan" htmlFor="gen-fee">
              <NativeSelect id="gen-fee" value={feeType} onChange={(e) => setFeeType(e.target.value)}>
                {(feeTypes.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {selectedFee?.period === "bulanan" ? (
              <Field label="Untuk bulan" htmlFor="gen-month">
                <Input
                  id="gen-month"
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value || currentMonthWib())}
                />
              </Field>
            ) : (
              <p className="pb-2.5 text-muted-foreground">Tagihan sekali bayar.</p>
            )}
            <Button size="lg" disabled={busy || !selectedFee} onClick={generate}>
              {busy
                ? "Membuat…"
                : selectedFee?.period === "bulanan"
                  ? `Buat Tagihan ${formatBulan(`${month}-01`)}`
                  : "Buat Tagihan"}
            </Button>
          </div>
        )}
        <p className="mt-2 text-sm text-muted-foreground">
          Aman ditekan lebih dari sekali: siswa yang sudah punya tagihan itu tidak ditagih dua kali.
        </p>
      </Panel>

      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold">Tunggakan</h2>
          <p className="text-muted-foreground">
            {groups.length} siswa · {formatRupiah(total)}
          </p>
        </div>
        <Button
          variant="outline"
          disabled={groups.length === 0}
          onClick={() =>
            exportExcel(`Tunggakan-${todayWib()}.xlsx`, "Tunggakan", [
              ["NIS", "Nama", "Kelas", "Wali", "No WhatsApp", "Tagihan", "Jumlah"],
              ...groups.map((g) => [
                g.student.nis,
                g.student.name,
                g.student.class_name,
                g.student.guardian_name ?? "",
                g.student.guardian_whatsapp ?? "",
                g.labels.join(", "),
                g.total,
              ]),
            ])
          }
        >
          <FileSpreadsheet /> Excel
        </Button>
      </div>

      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 size-5 text-muted-foreground" />
          <Input
            aria-label="Cari siswa menunggak"
            placeholder="Cari nama atau NIS…"
            className="pl-10"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <NativeSelect aria-label="Saring kelas" value={kelas} onChange={(e) => setKelas(e.target.value)}>
          <option value="">Semua kelas</option>
          {data.data.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          title="Tidak ada tunggakan"
          description="Semua tagihan yang sudah dibuat sudah lunas, atau tidak ada yang cocok dengan pencarian."
        />
      ) : (
        <ul className="grid gap-2">
          {groups.map((g) => {
            const wa = g.student.guardian_whatsapp;
            const pesan = `Assalamu'alaikum ${g.student.guardian_name ?? "Bapak/Ibu"}. Kami dari ${sekolah.name} ingin mengingatkan tagihan ananda ${g.student.name}${g.student.class_name ? ` (kelas ${g.student.class_name})` : ""} sebesar ${formatRupiah(g.total)} untuk: ${g.labels.join(", ")}. Mohon dapat segera diselesaikan. Terima kasih.`;
            return (
              <li key={g.student.id} className="rounded-2xl border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{g.student.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {g.student.class_name || "Tanpa kelas"} · NIS {g.student.nis}
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-extrabold text-destructive">
                    {formatRupiah(g.total)}
                  </p>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{g.labels.join(", ")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link to="/keuangan/bayar" search={{ siswa: g.student.id }}>
                      Terima Pembayaran
                    </Link>
                  </Button>
                  {wa ? (
                    <Button asChild size="sm" variant="outline">
                      <a href={waLink(wa, pesan)} target="_blank" rel="noreferrer">
                        <MessageCircle /> Kirim Pengingat WhatsApp
                      </a>
                    </Button>
                  ) : (
                    <span className="self-center text-sm text-muted-foreground">
                      No. WhatsApp wali belum diisi
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
