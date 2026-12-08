import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  NativeSelect,
  PageHeader,
  Panel,
  Pill,
} from "@/components/app-ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { feeTypesQuery } from "@/lib/finance";
import { formatRupiah, parseRupiah } from "@/lib/format";
import { pesanError, schoolDataQuery, type FeeType, type SchoolClass } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/_sekolah/keuangan/tagihan")({
  component: JenisTagihanPage,
});

function JenisTagihanPage() {
  const { sekolah } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const feeTypes = useQuery(feeTypesQuery(sekolah.id));
  const [name, setName] = useState("");
  const [period, setPeriod] = useState<Enums<"fee_period">>("bulanan");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<FeeType | null>(null);

  const rates = useQuery({
    queryKey: ["finance", "rates", sekolah.id],
    queryFn: async () => {
      const { data: rows, error: failure } = await supabase
        .from("fee_rates")
        .select("fee_type_id, class_id, amount")
        .eq("school_id", sekolah.id);
      if (failure) throw new Error(failure.message);
      return rows;
    },
  });

  const discounts = useQuery({
    queryKey: ["finance", "discounts", sekolah.id],
    queryFn: async () => {
      const { data: rows, error: failure } = await supabase
        .from("student_discounts")
        .select("id, student_id, fee_type_id, amount, reason")
        .eq("school_id", sekolah.id);
      if (failure) throw new Error(failure.message);
      return rows;
    },
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["finance"] });
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Nama tagihan belum diisi.");
    setError("");
    const { error: failure } = await supabase
      .from("fee_types")
      .insert({ school_id: sekolah.id, name: name.trim(), period });
    if (failure) return setError(pesanError(failure.message));
    setName("");
    toast.success("Jenis tagihan ditambahkan. Sekarang isi nominal per kelas.");
    await refresh();
  }

  async function remove(fee: FeeType) {
    const { error: failure } = await supabase
      .from("fee_types")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", fee.id);
    if (failure) return toast.error(pesanError(failure.message));
    toast.success(`${fee.name} dihapus dari daftar.`);
    await refresh();
  }

  if (data.isLoading || feeTypes.isLoading || rates.isLoading || discounts.isLoading || !data.data) {
    return <Loading />;
  }

  const fees = feeTypes.data ?? [];
  const students = data.data.students.filter((s) => s.status === "aktif");

  return (
    <>
      <PageHeader
        title="Jenis Tagihan"
        description="Atur tagihan apa saja yang ada di sekolah dan berapa nominalnya untuk tiap kelas."
      />

      <Panel className="mb-5">
        <p className="text-lg font-bold">Tambah jenis tagihan</p>
        <form
          onSubmit={add}
          noValidate
          className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
        >
          <Field label="Nama tagihan" htmlFor="fee-name" error={error}>
            <Input
              id="fee-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: SPP, Uang Gedung, Seragam"
            />
          </Field>
          <Field label="Ditagih" htmlFor="fee-period">
            <NativeSelect
              id="fee-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as Enums<"fee_period">)}
            >
              <option value="bulanan">Setiap bulan</option>
              <option value="sekali">Sekali saja</option>
            </NativeSelect>
          </Field>
          <Button type="submit">
            <Plus /> Tambah
          </Button>
        </form>
      </Panel>

      {fees.length === 0 ? (
        <EmptyState
          title="Belum ada jenis tagihan"
          description="Mulai dengan menambahkan SPP di atas."
        />
      ) : (
        <div className="grid gap-4">
          {fees.map((fee) => (
            <RatesCard
              key={fee.id}
              fee={fee}
              schoolId={sekolah.id}
              classes={data.data.classes}
              rates={(rates.data ?? []).filter((r) => r.fee_type_id === fee.id)}
              onSaved={refresh}
              onRemove={() => setRemoving(fee)}
            />
          ))}
        </div>
      )}

      {fees.length > 0 ? (
        <DiscountPanel
          schoolId={sekolah.id}
          fees={fees}
          students={students.map((s) => ({ id: s.id, label: `${s.name} (${s.class_name || "tanpa kelas"})` }))}
          discounts={discounts.data ?? []}
          onChanged={refresh}
        />
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Hapus jenis tagihan ini?"
        description={
          <>
            <strong>{removing?.name}</strong> tidak bisa dipakai lagi untuk membuat tagihan baru.
            Tagihan dan pembayaran yang sudah ada tetap tersimpan.
          </>
        }
        confirmLabel="Ya, hapus"
        onConfirm={() => {
          if (removing) void remove(removing);
          setRemoving(null);
        }}
      />
    </>
  );
}

function RatesCard({
  fee,
  schoolId,
  classes,
  rates,
  onSaved,
  onRemove,
}: {
  fee: FeeType;
  schoolId: string;
  classes: SchoolClass[];
  rates: { class_id: string; amount: number }[];
  onSaved: () => Promise<void>;
  onRemove: () => void;
}) {
  const [values, setValues] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const signature = rates.map((r) => `${r.class_id}:${r.amount}`).join(",");

  useEffect(() => {
    setValues(Object.fromEntries(rates.map((r) => [r.class_id, r.amount])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  async function save() {
    setBusy(true);
    const { error } = await supabase.from("fee_rates").upsert(
      classes.map((c) => ({
        school_id: schoolId,
        fee_type_id: fee.id,
        class_id: c.id,
        amount: values[c.id] ?? 0,
      })),
      { onConflict: "fee_type_id,class_id" },
    );
    setBusy(false);
    if (error) return toast.error(pesanError(error.message));
    toast.success(`Nominal ${fee.name} tersimpan.`);
    await onSaved();
  }

  function samakan() {
    const first = classes[0] ? (values[classes[0].id] ?? 0) : 0;
    setValues(Object.fromEntries(classes.map((c) => [c.id, first])));
  }

  return (
    <Panel>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="text-lg font-extrabold">{fee.name}</p>
          <Pill tone={fee.period === "bulanan" ? "info" : "neutral"}>
            {fee.period === "bulanan" ? "Setiap bulan" : "Sekali saja"}
          </Pill>
        </div>
        <Button variant="ghost" size="icon" aria-label={`Hapus ${fee.name}`} onClick={onRemove}>
          <Trash2 className="text-destructive" />
        </Button>
      </div>
      {classes.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Belum ada kelas di tahun ajaran aktif.</p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((c) => (
              <Field key={c.id} label={`Kelas ${c.name}`} htmlFor={`rate-${fee.id}-${c.id}`}>
                <Input
                  id={`rate-${fee.id}-${c.id}`}
                  inputMode="numeric"
                  value={formatRupiah(values[c.id] ?? 0)}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [c.id]: parseRupiah(e.target.value) }))
                  }
                />
              </Field>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={save}>
              {busy ? "Menyimpan…" : "Simpan Nominal"}
            </Button>
            {classes.length > 1 ? (
              <Button variant="outline" onClick={samakan}>
                Samakan dengan {classes[0]?.name}
              </Button>
            ) : null}
          </div>
        </>
      )}
    </Panel>
  );
}

function DiscountPanel({
  schoolId,
  fees,
  students,
  discounts,
  onChanged,
}: {
  schoolId: string;
  fees: FeeType[];
  students: { id: string; label: string }[];
  discounts: { id: string; student_id: string; fee_type_id: string; amount: number; reason: string | null }[];
  onChanged: () => Promise<void>;
}) {
  const [student, setStudent] = useState("");
  const [fee, setFee] = useState(fees[0]?.id ?? "");
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const studentLabel = new Map(students.map((s) => [s.id, s.label]));
  const feeName = new Map(fees.map((f) => [f.id, f.name]));

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!student) return setError("Pilih siswa yang mendapat diskon.");
    if (amount <= 0) return setError("Jumlah diskon belum diisi.");
    setError("");
    const { error: failure } = await supabase.from("student_discounts").upsert(
      {
        school_id: schoolId,
        student_id: student,
        fee_type_id: fee,
        amount,
        reason: reason.trim() || null,
      },
      { onConflict: "student_id,fee_type_id" },
    );
    if (failure) return setError(pesanError(failure.message));
    setStudent("");
    setAmount(0);
    setReason("");
    toast.success("Diskon tersimpan. Berlaku untuk tagihan yang dibuat setelah ini.");
    await onChanged();
  }

  async function remove(id: string) {
    const { error: failure } = await supabase.from("student_discounts").delete().eq("id", id);
    if (failure) return toast.error(pesanError(failure.message));
    await onChanged();
  }

  return (
    <Panel className="mt-6">
      <p className="text-lg font-extrabold">Diskon dan beasiswa</p>
      <p className="text-muted-foreground">
        Potongan tetap untuk siswa tertentu. Otomatis dipakai saat tagihan berikutnya dibuat.
      </p>
      <form onSubmit={add} noValidate className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Siswa" htmlFor="disc-student">
          <NativeSelect id="disc-student" value={student} onChange={(e) => setStudent(e.target.value)}>
            <option value="">Pilih siswa…</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Untuk tagihan" htmlFor="disc-fee">
          <NativeSelect id="disc-fee" value={fee} onChange={(e) => setFee(e.target.value)}>
            {fees.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Jumlah potongan" htmlFor="disc-amount">
          <Input
            id="disc-amount"
            inputMode="numeric"
            value={formatRupiah(amount)}
            onChange={(e) => setAmount(parseRupiah(e.target.value))}
          />
        </Field>
        <Field label="Keterangan (boleh kosong)" htmlFor="disc-reason">
          <Input
            id="disc-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: beasiswa yatim"
          />
        </Field>
        {error ? (
          <div className="sm:col-span-2">
            <ErrorNote message={error} />
          </div>
        ) : null}
        <div>
          <Button type="submit">
            <Plus /> Simpan Diskon
          </Button>
        </div>
      </form>

      {discounts.length > 0 ? (
        <ul className="mt-4 divide-y rounded-xl border">
          {discounts.map((d) => (
            <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-bold">{studentLabel.get(d.student_id) ?? "Siswa"}</p>
                <p className="text-sm text-muted-foreground">
                  {feeName.get(d.fee_type_id) ?? "Tagihan"} · potongan {formatRupiah(d.amount)}
                  {d.reason ? ` · ${d.reason}` : ""}
                </p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Hapus diskon" onClick={() => remove(d.id)}>
                <Trash2 className="text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}
