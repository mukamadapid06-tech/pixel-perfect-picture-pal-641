import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { LogOut, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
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
import { formatTanggal, guessGradeLevel } from "@/lib/format";
import { pesanError, schoolDataQuery, type SchoolClass } from "@/lib/queries";
import { signOutEverywhere } from "@/lib/sign-out";

export const Route = createFileRoute("/_authenticated/_sekolah/pengaturan")({
  head: () => ({ meta: [{ title: "Pengaturan – SekolahKu" }] }),
  component: PengaturanPage,
});

const PERAN = { admin: "Admin Sekolah", guru: "Guru / Wali Kelas", bendahara: "Bendahara" } as const;

function PengaturanPage() {
  const { sekolah, peran, user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigate = useNavigate();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const admin = peran === "admin";

  const [profile, setProfile] = useState({
    name: sekolah.name,
    address: sekolah.address ?? "",
    phone: sekolah.phone ?? "",
  });
  const [profileError, setProfileError] = useState("");
  const [yearName, setYearName] = useState("");
  const [yearStart, setYearStart] = useState("");
  const [yearEnd, setYearEnd] = useState("");
  const [yearError, setYearError] = useState("");
  const [yearId, setYearId] = useState("");
  const [className, setClassName] = useState("");
  const [classError, setClassError] = useState("");
  const [removing, setRemoving] = useState<SchoolClass | null>(null);

  const activeYear = data.data?.year?.id ?? "";
  useEffect(() => {
    if (!yearId && activeYear) setYearId(activeYear);
  }, [yearId, activeYear]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["school-data"] });
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (profile.name.trim().length < 3) return setProfileError("Nama sekolah belum diisi.");
    setProfileError("");
    const { error } = await supabase
      .from("schools")
      .update({
        name: profile.name.trim(),
        address: profile.address.trim() || null,
        phone: profile.phone.trim() || null,
      })
      .eq("id", sekolah.id);
    if (error) return setProfileError(pesanError(error.message));
    await queryClient.invalidateQueries({ queryKey: ["membership"] });
    await router.invalidate();
    toast.success("Profil sekolah tersimpan.");
  }

  async function addYear(event: FormEvent) {
    event.preventDefault();
    if (!yearName.trim()) return setYearError("Nama tahun ajaran belum diisi. Contoh: 2027/2028");
    if (!yearStart || !yearEnd || yearStart >= yearEnd) {
      return setYearError("Tanggal selesai harus setelah tanggal mulai.");
    }
    setYearError("");
    const { data: created, error } = await supabase
      .from("academic_years")
      .insert({
        school_id: sekolah.id,
        name: yearName.trim(),
        start_date: yearStart,
        end_date: yearEnd,
        is_active: !activeYear,
      })
      .select("id")
      .single();
    if (error) return setYearError(pesanError(error.message));
    setYearName("");
    setYearStart("");
    setYearEnd("");
    setYearId(created.id);
    toast.success("Tahun ajaran ditambahkan. Sekarang tambahkan kelas-kelasnya.");
    await refresh();
  }

  async function activate(id: string) {
    const off = await supabase
      .from("academic_years")
      .update({ is_active: false })
      .eq("school_id", sekolah.id)
      .neq("id", id);
    if (off.error) return toast.error(pesanError(off.error.message));
    const on = await supabase.from("academic_years").update({ is_active: true }).eq("id", id);
    if (on.error) return toast.error(pesanError(on.error.message));
    toast.success("Tahun ajaran aktif diganti.");
    await refresh();
  }

  async function addClass(event: FormEvent) {
    event.preventDefault();
    const name = className.trim();
    if (!name) return setClassError("Nama kelas belum diisi.");
    if (!yearId) return setClassError("Pilih tahun ajaran terlebih dahulu.");
    setClassError("");
    const { error } = await supabase.from("classes").upsert(
      {
        school_id: sekolah.id,
        academic_year_id: yearId,
        name,
        grade_level: guessGradeLevel(name),
        deleted_at: null,
      },
      { onConflict: "academic_year_id,name" },
    );
    if (error) return setClassError(pesanError(error.message));
    setClassName("");
    await refresh();
  }

  async function removeClass(c: SchoolClass) {
    const { error } = await supabase
      .from("classes")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", c.id);
    if (error) return toast.error(pesanError(error.message));
    toast.success(`Kelas ${c.name} dihapus.`);
    await refresh();
  }

  async function keluar() {
    await signOutEverywhere(queryClient);
    await navigate({ to: "/auth", replace: true });
  }

  if (data.isLoading || !data.data) return <Loading />;

  const classes = data.data.allClasses.filter((c) => c.academic_year_id === yearId);
  const countIn = (classId: string) =>
    data.data.students.filter((s) => s.class_id === classId && s.status === "aktif").length;

  return (
    <>
      <PageHeader title="Pengaturan" />

      <div className="grid gap-5">
        <Panel>
          <p className="text-lg font-extrabold">Profil sekolah</p>
          <form onSubmit={saveProfile} noValidate className="mt-3 grid gap-3">
            <Field label="Nama sekolah" htmlFor="set-name">
              <Input
                id="set-name"
                disabled={!admin}
                value={profile.name}
                onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
              />
            </Field>
            <Field label="Alamat" htmlFor="set-address">
              <Input
                id="set-address"
                disabled={!admin}
                value={profile.address}
                onChange={(e) => setProfile((p) => ({ ...p, address: e.target.value }))}
              />
            </Field>
            <Field label="Nomor telepon" htmlFor="set-phone">
              <Input
                id="set-phone"
                inputMode="tel"
                disabled={!admin}
                value={profile.phone}
                onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
              />
            </Field>
            {profileError ? <ErrorNote message={profileError} /> : null}
            {admin ? (
              <div>
                <Button type="submit">Simpan Profil</Button>
              </div>
            ) : null}
          </form>
        </Panel>

        <Panel>
          <p className="text-lg font-extrabold">Tahun ajaran</p>
          <ul className="mt-3 divide-y rounded-xl border">
            {data.data.years.map((y) => (
              <li key={y.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="font-bold">{y.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatTanggal(y.start_date)} – {formatTanggal(y.end_date)}
                  </p>
                </div>
                {y.is_active ? (
                  <Pill tone="success">Aktif</Pill>
                ) : admin ? (
                  <Button size="sm" variant="outline" onClick={() => activate(y.id)}>
                    Jadikan Aktif
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {admin ? (
            <form onSubmit={addYear} noValidate className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end">
              <Field label="Tahun ajaran baru" htmlFor="new-year">
                <Input
                  id="new-year"
                  placeholder="2027/2028"
                  value={yearName}
                  onChange={(e) => setYearName(e.target.value)}
                />
              </Field>
              <Field label="Tanggal mulai" htmlFor="new-year-start">
                <Input
                  id="new-year-start"
                  type="date"
                  value={yearStart}
                  onChange={(e) => setYearStart(e.target.value)}
                />
              </Field>
              <Field label="Tanggal selesai" htmlFor="new-year-end">
                <Input
                  id="new-year-end"
                  type="date"
                  value={yearEnd}
                  onChange={(e) => setYearEnd(e.target.value)}
                />
              </Field>
              {yearError ? (
                <div className="sm:col-span-3">
                  <ErrorNote message={yearError} />
                </div>
              ) : null}
              <div>
                <Button type="submit" variant="outline">
                  <Plus /> Tambah Tahun Ajaran
                </Button>
              </div>
            </form>
          ) : null}
        </Panel>

        <Panel>
          <p className="text-lg font-extrabold">Kelas</p>
          <div className="mt-3 max-w-xs">
            <Field label="Tahun ajaran" htmlFor="class-year">
              <NativeSelect id="class-year" value={yearId} onChange={(e) => setYearId(e.target.value)}>
                {data.data.years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                    {y.is_active ? " (aktif)" : ""}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          {classes.length === 0 ? (
            <p className="mt-3 text-muted-foreground">Belum ada kelas di tahun ajaran ini.</p>
          ) : (
            <ul className="mt-3 divide-y rounded-xl border">
              {classes.map((c) => (
                <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <p className="font-bold">{c.name}</p>
                    <p className="text-sm text-muted-foreground">{countIn(c.id)} siswa aktif</p>
                  </div>
                  {admin ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus kelas ${c.name}`}
                      onClick={() => setRemoving(c)}
                    >
                      <Trash2 className="text-destructive" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {admin ? (
            <form
              onSubmit={addClass}
              noValidate
              className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
            >
              <Field label="Kelas baru" htmlFor="new-class" error={classError}>
                <Input
                  id="new-class"
                  placeholder="Contoh: IX-B"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                />
              </Field>
              <Button type="submit" variant="outline">
                <Plus /> Tambah Kelas
              </Button>
            </form>
          ) : null}
        </Panel>

        <Panel>
          <p className="text-lg font-extrabold">Akun Anda</p>
          <p className="mt-1 text-muted-foreground">
            {user.email} · {PERAN[peran]}
          </p>
          <Button variant="outline" className="mt-3" onClick={keluar}>
            <LogOut /> Keluar
          </Button>
        </Panel>
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Hapus kelas ini?"
        description={
          <>
            Kelas <strong>{removing?.name}</strong> tidak akan tampil lagi. Siswa di dalamnya tetap
            tersimpan, tetapi menjadi tanpa kelas sampai dipindahkan.
          </>
        }
        confirmLabel="Ya, hapus"
        onConfirm={() => {
          if (removing) void removeClass(removing);
          setRemoving(null);
        }}
      />
    </>
  );
}
