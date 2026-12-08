import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorNote, Field, Loading, PageHeader, Panel, Pill } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { labelTagihan, METODE, sisa, type OpenInvoice } from "@/lib/finance";
import { formatRupiah, formatTanggal, parseRupiah } from "@/lib/format";
import { pesanError, schoolDataQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_sekolah/keuangan/bayar")({
  validateSearch: (search: Record<string, unknown>): { siswa?: string } => {
    const siswa = search["siswa"];
    return typeof siswa === "string" && siswa ? { siswa } : {};
  },
  component: BayarPage,
});

function BayarPage() {
  const { sekolah } = Route.useRouteContext();
  const { siswa } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const [q, setQ] = useState("");
  const [amounts, setAmounts] = useState<Map<string, number>>(new Map());
  const [method, setMethod] = useState<Enums<"payment_method">>("tunai");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const student = data.data?.students.find((s) => s.id === siswa) ?? null;

  const invoices = useQuery({
    queryKey: ["finance", "student-invoices", siswa],
    enabled: !!siswa,
    queryFn: async (): Promise<OpenInvoice[]> => {
      const { data: rows, error: failure } = await supabase
        .from("invoices")
        .select("id, student_id, fee_type_id, period, amount, discount, paid_amount, fee_types(name)")
        .eq("student_id", siswa ?? "")
        .in("status", ["belum", "sebagian"])
        .order("period", { nullsFirst: true });
      if (failure) throw new Error(failure.message);
      return rows;
    },
  });

  const history = useQuery({
    queryKey: ["finance", "student-payments", siswa],
    enabled: !!siswa,
    queryFn: async () => {
      const { data: rows, error: failure } = await supabase
        .from("payments")
        .select("id, receipt_no, paid_at, total, voided_at")
        .eq("student_id", siswa ?? "")
        .order("paid_at", { ascending: false })
        .limit(10);
      if (failure) throw new Error(failure.message);
      return rows;
    },
  });

  useEffect(() => {
    setAmounts(new Map((invoices.data ?? []).map((i) => [i.id, sisa(i)])));
    setError("");
  }, [invoices.data]);

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return (data.data?.students ?? [])
      .filter((s) => s.name.toLowerCase().includes(needle) || s.nis.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [data.data, q]);

  if (data.isLoading || !data.data) return <Loading />;

  const total = [...amounts.values()].reduce((sum, v) => sum + v, 0);

  async function submit() {
    if (!student) return;
    const items = (invoices.data ?? []).flatMap((inv) => {
      const amount = amounts.get(inv.id);
      return amount === undefined ? [] : [{ invoice: inv, amount }];
    });
    if (items.length === 0) return setError("Centang minimal satu tagihan yang dibayar.");
    for (const item of items) {
      const label = labelTagihan(item.invoice.fee_types?.name, item.invoice.period);
      if (item.amount <= 0) return setError(`Jumlah bayar ${label} belum diisi.`);
      if (item.amount > sisa(item.invoice)) {
        return setError(`Jumlah bayar ${label} melebihi sisa tagihan ${formatRupiah(sisa(item.invoice))}.`);
      }
    }
    setError("");
    setBusy(true);
    const { data: paymentId, error: failure } = await supabase.rpc("record_payment", {
      _school: sekolah.id,
      _student: student.id,
      _method: method,
      _items: items.map((i) => ({ invoice_id: i.invoice.id, amount: i.amount })),
      _note: note,
    });
    setBusy(false);
    if (failure) return setError(pesanError(failure.message));
    toast.success("Pembayaran tersimpan.");
    await queryClient.invalidateQueries({ queryKey: ["finance"] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard-finance"] });
    await navigate({ to: "/keuangan/kuitansi/$id", params: { id: paymentId } });
  }

  return (
    <>
      <PageHeader title="Terima Pembayaran" description="Cari siswa, centang tagihan, lalu simpan." />

      {!student ? (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3.5 size-5 text-muted-foreground" />
            <Input
              aria-label="Cari siswa"
              autoFocus
              placeholder="Ketik nama atau NIS siswa…"
              className="h-12 pl-10"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {q.trim() && matches.length === 0 ? (
            <p className="mt-3 text-muted-foreground">Tidak ada siswa dengan nama atau NIS itu.</p>
          ) : null}
          <ul className="mt-3 grid gap-2">
            {matches.map((s) => (
              <li key={s.id}>
                <Link
                  to="/keuangan/bayar"
                  search={{ siswa: s.id }}
                  className="block rounded-2xl border bg-card px-4 py-3 hover:border-primary"
                >
                  <span className="block font-bold">{s.name}</span>
                  <span className="text-sm text-muted-foreground">
                    NIS {s.nis} · {s.class_name || "Tanpa kelas"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="grid gap-4">
          <Panel className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold">{student.name}</p>
              <p className="text-muted-foreground">
                NIS {student.nis} · {student.class_name || "Tanpa kelas"}
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/keuangan/bayar">Ganti Siswa</Link>
            </Button>
          </Panel>

          {invoices.isLoading ? (
            <Loading />
          ) : (invoices.data ?? []).length === 0 ? (
            <EmptyState
              title="Tidak ada tagihan yang belum lunas"
              description="Siswa ini sudah melunasi semua tagihannya."
            />
          ) : (
            <Panel>
              <p className="text-lg font-bold">Tagihan yang dibayar</p>
              <ul className="mt-3 grid gap-2">
                {(invoices.data ?? []).map((inv) => {
                  const checked = amounts.has(inv.id);
                  const label = labelTagihan(inv.fee_types?.name, inv.period);
                  return (
                    <li
                      key={inv.id}
                      className={cn("rounded-xl border p-3", checked && "border-primary bg-secondary")}
                    >
                      <label className="flex cursor-pointer items-center gap-3">
                        <Checkbox
                          className="size-6"
                          checked={checked}
                          onCheckedChange={(value) =>
                            setAmounts((prev) => {
                              const next = new Map(prev);
                              if (value) next.set(inv.id, sisa(inv));
                              else next.delete(inv.id);
                              return next;
                            })
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">{label}</span>
                          <span className="text-sm text-muted-foreground">
                            Sisa {formatRupiah(sisa(inv))}
                            {inv.paid_amount > 0 ? ` · sudah dicicil ${formatRupiah(inv.paid_amount)}` : ""}
                            {inv.discount > 0 ? ` · diskon ${formatRupiah(inv.discount)}` : ""}
                          </span>
                        </span>
                      </label>
                      {checked ? (
                        <div className="mt-2 pl-9">
                          <label htmlFor={`amt-${inv.id}`} className="text-sm font-semibold">
                            Dibayar sekarang (boleh sebagian)
                          </label>
                          <Input
                            id={`amt-${inv.id}`}
                            inputMode="numeric"
                            value={formatRupiah(amounts.get(inv.id) ?? 0)}
                            onChange={(e) =>
                              setAmounts((prev) => new Map(prev).set(inv.id, parseRupiah(e.target.value)))
                            }
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Cara bayar">
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Cara bayar">
                    {(["tunai", "transfer"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={method === m}
                        onClick={() => setMethod(m)}
                        className={cn(
                          "h-11 rounded-lg border-2 font-bold",
                          method === m ? "border-primary bg-primary text-primary-foreground" : "bg-card",
                        )}
                      >
                        {METODE[m]}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Catatan (boleh kosong)" htmlFor="pay-note">
                  <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
              </div>

              {error ? (
                <div className="mt-4">
                  <ErrorNote message={error} />
                </div>
              ) : null}

              <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <p className="text-lg">
                  Total dibayar: <strong className="text-2xl">{formatRupiah(total)}</strong>
                </p>
                <Button size="lg" disabled={busy || total <= 0} onClick={submit}>
                  {busy ? "Menyimpan…" : "Simpan & Buat Kuitansi"}
                </Button>
              </div>
            </Panel>
          )}

          {(history.data ?? []).length > 0 ? (
            <Panel>
              <p className="text-lg font-bold">Pembayaran sebelumnya</p>
              <ul className="mt-2 divide-y">
                {(history.data ?? []).map((p) => (
                  <li key={p.id}>
                    <Link
                      to="/keuangan/kuitansi/$id"
                      params={{ id: p.id }}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{p.receipt_no}</span>
                        <span className="text-sm text-muted-foreground">{formatTanggal(p.paid_at)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {p.voided_at ? <Pill tone="danger">Dibatalkan</Pill> : null}
                        <span className="font-bold">{formatRupiah(p.total)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      )}
    </>
  );
}
