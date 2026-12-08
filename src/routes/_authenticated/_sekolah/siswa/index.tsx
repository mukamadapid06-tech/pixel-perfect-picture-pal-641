import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpCircle, FileSpreadsheet, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  NativeSelect,
  PageHeader,
  Pill,
} from "@/components/app-ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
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
import type { Enums } from "@/integrations/supabase/types";
import { normalizeWhatsapp } from "@/lib/format";
import {
  pesanError,
  schoolDataQuery,
  type SchoolClass,
  type StudentWithClass,
} from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/_sekolah/siswa/")({
  head: () => ({ meta: [{ title: "Siswa – SekolahKu" }] }),
  component: SiswaPage,
});

type Status = Enums<"student_status">;

const STATUS: Record<Status, { label: string; tone: "success" | "info" | "warning" | "neutral" }> = {
  aktif: { label: "Aktif", tone: "success" },
  lulus: { label: "Lulus", tone: "info" },
  pindah: { label: "Pindah", tone: "warning" },
  keluar: { label: "Keluar", tone: "neutral" },
};

function SiswaPage() {
  const { sekolah, peran } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const [q, setQ] = useState("");
  const [kelas, setKelas] = useState("");
  const [status, setStatus] = useState<Status | "">("aktif");
  const [editing, setEditing] = useState<StudentWithClass | "new" | null>(null);
  const [removing, setRemoving] = useState<StudentWithClass | null>(null);
  const bisaUbah = peran !== "bendahara";

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data.data?.students ?? []).filter(
      (s) =>
        (!status || s.status === status) &&
        (!kelas || (kelas === "none" ? !s.class_id : s.class_id === kelas)) &&
        (!needle ||
          s.name.toLowerCase().includes(needle) ||
          s.nis.toLowerCase().includes(needle) ||
          (s.nisn ?? "").includes(needle)),
    );
  }, [data.data, q, kelas, status]);

  async function remove(student: StudentWithClass) {
    const { error } = await supabase
      .from("students")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", student.id);
    if (error) return toast.error(pesanError(error.message));
    toast.success(`${student.name} sudah dihapus.`);
    await queryClient.invalidateQueries({ queryKey: ["school-data"] });
  }

  if (data.isLoading || !data.data) return <Loading />;

  return (
    <>
      <PageHeader
        title="Siswa"
        description={`${data.data.students.filter((s) => s.status === "aktif").length} siswa aktif${
          data.data.year ? ` · Tahun ajaran ${data.data.year.name}` : ""
        }`}
        actions={
          bisaUbah ? (
            <>
              <Button onClick={() => setEditing("new")}>
                <Plus /> Tambah Siswa
              </Button>
              <Button asChild variant="outline">
                <Link to="/siswa/impor">
                  <FileSpreadsheet /> Impor Excel
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/siswa/naik-kelas">
                  <ArrowUpCircle /> Naik Kelas
                </Link>
              </Button>
            </>
          ) : null
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 size-5 text-muted-foreground" />
          <Input
            aria-label="Cari siswa"
            placeholder="Cari nama atau NIS…"
            className="pl-10"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <NativeSelect
          aria-label="Saring kelas"
          value={kelas}
          onChange={(e) => setKelas(e.target.value)}
        >
          <option value="">Semua kelas</option>
          {data.data.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="none">Belum punya kelas</option>
        </NativeSelect>
        <NativeSelect
          aria-label="Saring status"
          value={status}
          onChange={(e) => setStatus(e.target.value as Status | "")}
        >
          <option value="">Semua status</option>
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <option key={s} value={s}>
              {STATUS[s].label}
            </option>
          ))}
        </NativeSelect>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={data.data.students.length === 0 ? "Belum ada siswa" : "Tidak ada yang cocok"}
          description={
            data.data.students.length === 0
              ? "Tambahkan satu per satu, atau impor sekaligus dari Excel."
              : "Coba ubah kata pencarian atau saringannya."
          }
        />
      ) : (
        <>
          <p className="mb-2 text-sm text-muted-foreground">{rows.length} siswa ditampilkan</p>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {rows.map((s) => (
              <li
                key={s.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">{s.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    NIS {s.nis} · {s.class_name || "Belum punya kelas"} ·{" "}
                    {s.gender === "L" ? "Laki-laki" : "Perempuan"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Pill tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Pill>
                  {bisaUbah ? (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Ubah ${s.name}`}
                        onClick={() => setEditing(s)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Hapus ${s.name}`}
                        onClick={() => setRemoving(s)}
                      >
                        <Trash2 className="text-destructive" />
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {editing === "new" ? "Tambah Siswa" : "Ubah Data Siswa"}
            </DialogTitle>
            <DialogDescription>Kolom bertanda * wajib diisi.</DialogDescription>
          </DialogHeader>
          {editing !== null ? (
            <StudentForm
              key={editing === "new" ? "new" : editing.id}
              schoolId={sekolah.id}
              yearId={data.data.year?.id ?? null}
              classes={data.data.classes}
              student={editing === "new" ? null : editing}
              onDone={async () => {
                setEditing(null);
                await queryClient.invalidateQueries({ queryKey: ["school-data"] });
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Hapus siswa ini?"
        description={
          <>
            <strong>{removing?.name}</strong> tidak akan tampil lagi di daftar siswa. Catatan
            pembayaran dan absensinya tetap tersimpan.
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

function StudentForm({
  schoolId,
  yearId,
  classes,
  student,
  onDone,
}: {
  schoolId: string;
  yearId: string | null;
  classes: SchoolClass[];
  student: StudentWithClass | null;
  onDone: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    nis: student?.nis ?? "",
    nisn: student?.nisn ?? "",
    name: student?.name ?? "",
    gender: student?.gender ?? "L",
    birth_place: student?.birth_place ?? "",
    birth_date: student?.birth_date ?? "",
    address: student?.address ?? "",
    guardian_name: student?.guardian_name ?? "",
    guardian_whatsapp: student?.guardian_whatsapp ?? "",
    class_id: student?.class_id ?? "",
    status: (student?.status ?? "aktif") as Status,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  function set<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!form.nis.trim()) found["nis"] = "NIS belum diisi.";
    if (!form.name.trim()) found["name"] = "Nama belum diisi.";
    const wa = normalizeWhatsapp(form.guardian_whatsapp);
    if (form.guardian_whatsapp.trim() && !wa) {
      found["guardian_whatsapp"] = "Nomor WhatsApp tidak wajar. Contoh: 081234567890";
    }
    setErrors(found);
    setFailure("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const values = {
        school_id: schoolId,
        nis: form.nis.trim(),
        nisn: form.nisn.trim() || null,
        name: form.name.trim(),
        gender: form.gender,
        birth_place: form.birth_place.trim() || null,
        birth_date: form.birth_date || null,
        address: form.address.trim() || null,
        guardian_name: form.guardian_name.trim() || null,
        guardian_whatsapp: wa || null,
        status: form.status,
      };
      let id = student?.id;
      if (id) {
        const { error } = await supabase.from("students").update(values).eq("id", id);
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await supabase.from("students").insert(values).select("id").single();
        if (error) throw new Error(error.message);
        id = data.id;
      }
      if (yearId) {
        if (form.class_id) {
          const { error } = await supabase.from("enrollments").upsert(
            {
              school_id: schoolId,
              student_id: id,
              class_id: form.class_id,
              academic_year_id: yearId,
            },
            { onConflict: "student_id,academic_year_id" },
          );
          if (error) throw new Error(error.message);
        } else if (student?.class_id) {
          const { error } = await supabase
            .from("enrollments")
            .delete()
            .eq("student_id", id)
            .eq("academic_year_id", yearId);
          if (error) throw new Error(error.message);
        }
      }
      toast.success("Data siswa tersimpan.");
      await onDone();
    } catch (e) {
      setFailure(pesanError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="NIS *" htmlFor="s-nis" error={errors["nis"]}>
          <Input id="s-nis" value={form.nis} onChange={(e) => set("nis", e.target.value)} />
        </Field>
        <Field label="NISN" htmlFor="s-nisn">
          <Input id="s-nisn" value={form.nisn} onChange={(e) => set("nisn", e.target.value)} />
        </Field>
      </div>
      <Field label="Nama lengkap *" htmlFor="s-name" error={errors["name"]}>
        <Input id="s-name" value={form.name} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Jenis kelamin *" htmlFor="s-gender">
          <NativeSelect
            id="s-gender"
            value={form.gender}
            onChange={(e) => set("gender", e.target.value)}
          >
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </NativeSelect>
        </Field>
        <Field label="Kelas" htmlFor="s-class">
          <NativeSelect
            id="s-class"
            value={form.class_id}
            onChange={(e) => set("class_id", e.target.value)}
          >
            <option value="">Belum punya kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Tempat lahir" htmlFor="s-bplace">
          <Input
            id="s-bplace"
            value={form.birth_place}
            onChange={(e) => set("birth_place", e.target.value)}
          />
        </Field>
        <Field label="Tanggal lahir" htmlFor="s-bdate">
          <Input
            id="s-bdate"
            type="date"
            value={form.birth_date}
            onChange={(e) => set("birth_date", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Alamat" htmlFor="s-address">
        <Input id="s-address" value={form.address} onChange={(e) => set("address", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama wali" htmlFor="s-guardian">
          <Input
            id="s-guardian"
            value={form.guardian_name}
            onChange={(e) => set("guardian_name", e.target.value)}
          />
        </Field>
        <Field
          label="No. WhatsApp wali"
          htmlFor="s-wa"
          error={errors["guardian_whatsapp"]}
        >
          <Input
            id="s-wa"
            inputMode="tel"
            placeholder="081234567890"
            value={form.guardian_whatsapp}
            onChange={(e) => set("guardian_whatsapp", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Status" htmlFor="s-status">
        <NativeSelect
          id="s-status"
          value={form.status}
          onChange={(e) => set("status", e.target.value as Status)}
        >
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <option key={s} value={s}>
              {STATUS[s].label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {failure ? <ErrorNote message={failure} /> : null}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Menyimpan…" : "Simpan"}
      </Button>
    </form>
  );
}
