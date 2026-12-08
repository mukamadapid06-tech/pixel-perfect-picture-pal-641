import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileDown, Receipt } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorNote, Field, Loading, PageHeader, Panel, Pill } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { exportReceipt, type ReceiptData } from "@/lib/export";
import { labelTagihan, METODE } from "@/lib/finance";
import { formatJam, formatRupiah, formatTanggal, terbilang } from "@/lib/format";
import { pesanError, schoolDataQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/_sekolah/keuangan/kuitansi/$id")({
  head: () => ({ meta: [{ title: "Kuitansi – SekolahKu" }] }),
  component: KuitansiPage,
});

function KuitansiPage() {
  const { sekolah } = Route.useRouteContext();
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const payment = useQuery({
    queryKey: ["finance", "payment", id],
    queryFn: async () => {
      const { data: row, error: failure } = await supabase
        .from("payments")
        .select(
          "*, students(name, nis), payment_items(id, amount, invoices(period, fee_types(name)))",
        )
        .eq("id", id)
        .maybeSingle();
      if (failure) throw new Error(failure.message);
      if (!row) return null;
      let cashier = "";
      if (row.received_by) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", row.received_by)
          .maybeSingle();
        cashier = profile?.full_name ?? "";
      }
      return { ...row, cashier };
    },
  });

  if (payment.isLoading || data.isLoading) return <Loading />;
  const p = payment.data;
  if (!p) {
    return (
      <EmptyState
        title="Kuitansi tidak ditemukan"
        action={
          <Button asChild>
            <Link to="/keuangan/kas">Lihat Kas Masuk</Link>
          </Button>
        }
      />
    );
  }

  const className = data.data?.students.find((s) => s.id === p.student_id)?.class_name ?? "";
  const receipt: ReceiptData = {
    kop: sekolah,
    receiptNo: p.receipt_no,
    paidAt: p.paid_at,
    studentName: p.students?.name ?? "",
    nis: p.students?.nis ?? "",
    className,
    method: METODE[p.method],
    cashier: p.cashier || "Petugas",
    note: p.note,
    voided: !!p.voided_at,
    items: p.payment_items.map((i) => ({
      label: labelTagihan(i.invoices?.fee_types?.name, i.invoices?.period ?? null),
      amount: i.amount,
    })),
    total: p.total,
  };

  async function batalkan() {
    if (!reason.trim()) return setError("Tulis alasan pembatalan.");
    setBusy(true);
    const { error: failure } = await supabase.rpc("void_payment", {
      _payment: id,
      _reason: reason.trim(),
    });
    setBusy(false);
    if (failure) return setError(pesanError(failure.message));
    setVoiding(false);
    setReason("");
    toast.success("Pembayaran dibatalkan. Tagihannya kembali belum lunas.");
    await queryClient.invalidateQueries({ queryKey: ["finance"] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard-finance"] });
  }

  return (
    <>
      <PageHeader
        title="Kuitansi"
        actions={
          <Button asChild variant="outline">
            <Link to="/keuangan/bayar">Pembayaran Baru</Link>
          </Button>
        }
      />

      <Panel className="mx-auto max-w-2xl">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b pb-3">
          <div className="min-w-0">
            <p className="text-lg font-extrabold">{sekolah.name}</p>
            {sekolah.address ? <p className="text-sm text-muted-foreground">{sekolah.address}</p> : null}
          </div>
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 font-extrabold">
              <Receipt className="size-5" /> KUITANSI
            </p>
            <p className="text-sm font-semibold">{p.receipt_no}</p>
          </div>
        </div>

        {p.voided_at ? (
          <div className="mt-3 rounded-xl bg-danger-soft px-4 py-3 text-destructive">
            <p className="font-bold">Pembayaran ini dibatalkan</p>
            <p className="text-sm">
              {formatTanggal(p.voided_at)} · Alasan: {p.void_reason}
            </p>
          </div>
        ) : null}

        <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
          <dt className="text-muted-foreground">Sudah terima dari</dt>
          <dd className="font-semibold">
            {receipt.studentName} (NIS {receipt.nis})
          </dd>
          <dt className="text-muted-foreground">Kelas</dt>
          <dd className="font-semibold">{className || "-"}</dd>
          <dt className="text-muted-foreground">Tanggal</dt>
          <dd className="font-semibold">
            {formatTanggal(p.paid_at)}, {formatJam(p.paid_at)} WIB
          </dd>
          <dt className="text-muted-foreground">Cara bayar</dt>
          <dd className="font-semibold">{receipt.method}</dd>
          {p.note ? (
            <>
              <dt className="text-muted-foreground">Catatan</dt>
              <dd className="font-semibold">{p.note}</dd>
            </>
          ) : null}
        </dl>

        <ul className="mt-4 divide-y rounded-xl border">
          {receipt.items.map((item, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-2.5">
              <span>{item.label}</span>
              <span className="font-semibold">{formatRupiah(item.amount)}</span>
            </li>
          ))}
          <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 bg-muted px-4 py-3 text-lg font-extrabold">
            <span>Total</span>
            <span>{formatRupiah(p.total)}</span>
          </li>
        </ul>
        <p className="mt-2 italic text-muted-foreground">Terbilang: {terbilang(p.total)}</p>
        <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <span>Petugas: {receipt.cashier}</span>
          {p.voided_at ? <Pill tone="danger">Dibatalkan</Pill> : <Pill tone="success">Sah</Pill>}
        </div>
      </Panel>

      <div className="mx-auto mt-4 flex max-w-2xl flex-wrap gap-2">
        <Button onClick={() => exportReceipt(receipt, "a5")}>
          <FileDown /> Unduh PDF A5
        </Button>
        <Button variant="outline" onClick={() => exportReceipt(receipt, "58mm")}>
          <FileDown /> Unduh Struk 58 mm
        </Button>
        {!p.voided_at ? (
          <Button
            variant="ghost"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              setError("");
              setVoiding(true);
            }}
          >
            Batalkan Pembayaran
          </Button>
        ) : null}
      </div>

      <Dialog open={voiding} onOpenChange={setVoiding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-xl">Batalkan pembayaran ini?</DialogTitle>
            <DialogDescription className="text-base">
              Kuitansi {p.receipt_no} sebesar {formatRupiah(p.total)} akan ditandai batal dan
              tagihannya kembali belum lunas. Kuitansi tidak dihapus.
            </DialogDescription>
          </DialogHeader>
          <Field label="Alasan pembatalan" htmlFor="void-reason">
            <Input
              id="void-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: salah input nominal"
            />
          </Field>
          {error ? <ErrorNote message={error} /> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setVoiding(false)}>
              Tidak jadi
            </Button>
            <Button variant="destructive" disabled={busy} onClick={batalkan}>
              {busy ? "Membatalkan…" : "Ya, batalkan"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
