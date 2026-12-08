import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, FileSpreadsheet, Sparkles } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ErrorNote, Field, Loading, NativeSelect } from "@/components/app-ui";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { academicYearFor, guessGradeLevel, todayWib } from "@/lib/format";
import { membershipQuery, pesanError, schoolDataQuery } from "@/lib/queries";
import { signOutEverywhere } from "@/lib/sign-out";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/mulai")({
  head: () => ({ meta: [{ title: "Mulai – SekolahKu" }] }),
  component: MulaiPage,
});

const LANGKAH = ["Profil sekolah", "Tahun ajaran", "Kelas", "Siswa"];
const JENJANG = ["SD", "MI", "SMP", "MTs", "SMA", "MA", "SMK", "Lainnya"];

function MulaiPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const member = useQuery(membershipQuery);
  const school = member.data?.school ?? null;
  const data = useQuery({ ...schoolDataQuery(school?.id ?? "none"), enabled: !!school });
  const [manualStep, setManualStep] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const derived = !school ? 1 : !data.data?.year ? 2 : data.data.classes.length === 0 ? 3 : 4;
  const step = manualStep ?? derived;

  useEffect(() => {
    if (school?.onboarding_done) void navigate({ to: "/beranda", replace: true });
  }, [school?.onboarding_done, navigate]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(pesanError(e));
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["membership"] });
    await queryClient.invalidateQueries({ queryKey: ["school-data"] });
  }

  async function finish(to: "/beranda" | "/siswa/impor") {
    if (!school) return;
    const { error: failure } = await supabase
      .from("schools")
      .update({ onboarding_done: true })
      .eq("id", school.id);
    if (failure) throw new Error(failure.message);
    await refresh();
    await navigate({ to, replace: true });
  }

  async function seed() {
    if (!school) return;
    const { error: failure } = await supabase.rpc("seed_demo_data", { _school: school.id });
    if (failure) throw new Error(failure.message);
    await refresh();
    toast.success("Data contoh sudah diisi. Selamat mencoba!");
    await navigate({ to: "/beranda", replace: true });
  }

  async function keluar() {
    await signOutEverywhere(queryClient);
    await navigate({ to: "/auth", replace: true });
  }

  if (member.isLoading || (school && data.isLoading)) {
    return <Loading />;
  }

  return (
    <div className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between">
          <Logo className="text-xl" />
          <button type="button" onClick={keluar} className="font-semibold text-muted-foreground">
            Keluar
          </button>
        </div>

        <ol className="mt-6 grid grid-cols-4 gap-2">
          {LANGKAH.map((label, i) => (
            <li key={label} className="text-center">
              <span
                className={cn(
                  "mx-auto flex size-9 items-center justify-center rounded-full font-bold",
                  i + 1 < step && "bg-success text-primary-foreground",
                  i + 1 === step && "bg-primary text-primary-foreground",
                  i + 1 > step && "bg-muted text-muted-foreground",
                )}
              >
                {i + 1 < step ? <Check className="size-5" /> : i + 1}
              </span>
              <span className="mt-1 block text-sm font-semibold">{label}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
          {step === 1 ? (
            <StepSekolah
              busy={busy}
              initial={school}
              onSubmit={(v) =>
                run(async () => {
                  if (school) {
                    const { error: failure } = await supabase
                      .from("schools")
                      .update({ name: v.name, level: v.level, address: v.address, phone: v.phone })
                      .eq("id", school.id);
                    if (failure) throw new Error(failure.message);
                  } else {
                    const { error: failure } = await supabase.rpc("create_school", {
                      _name: v.name,
                      _level: v.level,
                      _address: v.address,
                      _phone: v.phone,
                    });
                    if (failure) throw new Error(failure.message);
                  }
                  await refresh();
                  setManualStep(null);
                })
              }
            />
          ) : null}

          {step === 2 && school ? (
            <StepTahun
              busy={busy}
              onSubmit={(v) =>
                run(async () => {
                  const { error: failure } = await supabase.from("academic_years").insert({
                    school_id: school.id,
                    name: v.name,
                    start_date: v.start,
                    end_date: v.end,
                    active_semester: v.semester,
                    is_active: true,
                  });
                  if (failure) throw new Error(failure.message);
                  await refresh();
                })
              }
            />
          ) : null}

          {step === 3 && school && data.data?.year ? (
            <StepKelas
              busy={busy}
              onSubmit={(names) =>
                run(async () => {
                  const year = data.data?.year;
                  if (!year) return;
                  const { error: failure } = await supabase.from("classes").insert(
                    names.map((name) => ({
                      school_id: school.id,
                      academic_year_id: year.id,
                      name,
                      grade_level: guessGradeLevel(name),
                    })),
                  );
                  if (failure) throw new Error(failure.message);
                  await refresh();
                })
              }
            />
          ) : null}

          {step === 4 && school ? (
            <div>
              <h1 className="text-2xl font-extrabold">Masukkan data siswa</h1>
              <p className="mt-1 text-muted-foreground">
                Pilih cara yang paling mudah untuk Anda. Semuanya bisa diubah nanti.
              </p>
              <div className="mt-5 grid gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => finish("/siswa/impor"))}
                  className="flex items-start gap-3 rounded-2xl border-2 border-primary p-4 text-left hover:bg-secondary disabled:opacity-50"
                >
                  <FileSpreadsheet className="mt-0.5 size-7 shrink-0 text-primary" />
                  <span>
                    <span className="block text-lg font-bold">Impor dari Excel</span>
                    <span className="text-muted-foreground">
                      Unduh contoh berkas, isi, lalu unggah. Cocok bila sudah punya daftar siswa.
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(seed)}
                  className="flex items-start gap-3 rounded-2xl border p-4 text-left hover:bg-muted disabled:opacity-50"
                >
                  <Sparkles className="mt-0.5 size-7 shrink-0 text-warning" />
                  <span>
                    <span className="block text-lg font-bold">Isi dengan data contoh</span>
                    <span className="text-muted-foreground">
                      30 siswa contoh, 3 kelas, tagihan SPP, dan beberapa pembayaran untuk dicoba.
                    </span>
                  </span>
                </button>
                <Button variant="ghost" disabled={busy} onClick={() => run(() => finish("/beranda"))}>
                  Nanti saja, langsung ke Beranda
                </Button>
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="mt-4">
              <ErrorNote message={error} />
            </div>
          ) : null}

          {(step === 2 || step === 3) && school ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(seed)}
              className="mt-5 w-full text-center font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
            >
              Lewati dan isi dengan data contoh
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StepSekolah({
  busy,
  initial,
  onSubmit,
}: {
  busy: boolean;
  initial: { name: string; level: string | null; address: string | null; phone: string | null } | null;
  onSubmit: (v: { name: string; level: string; address: string; phone: string }) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [level, setLevel] = useState(initial?.level ?? "MTs");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 3) return setError("Nama sekolah belum diisi.");
    setError("");
    onSubmit({ name: name.trim(), level, address: address.trim(), phone: phone.trim() });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div>
        <h1 className="text-2xl font-extrabold">Profil sekolah</h1>
        <p className="mt-1 text-muted-foreground">Nama dan alamat ini tampil di kuitansi.</p>
      </div>
      <Field label="Nama sekolah" htmlFor="school-name" error={error}>
        <Input
          id="school-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Contoh: MTs Al-Hidayah"
        />
      </Field>
      <Field label="Jenjang" htmlFor="school-level">
        <NativeSelect id="school-level" value={level} onChange={(e) => setLevel(e.target.value)}>
          {JENJANG.map((j) => (
            <option key={j}>{j}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Alamat" htmlFor="school-address">
        <Textarea
          id="school-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          rows={2}
          className="text-base"
        />
      </Field>
      <Field label="Nomor telepon sekolah" htmlFor="school-phone">
        <Input
          id="school-phone"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </Field>
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Menyimpan…" : "Lanjut"}
      </Button>
    </form>
  );
}

function StepTahun({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (v: { name: string; start: string; end: string; semester: number }) => void;
}) {
  const guess = academicYearFor(todayWib());
  const [name, setName] = useState(guess.name);
  const [start, setStart] = useState(guess.start);
  const [end, setEnd] = useState(guess.end);
  const [semester, setSemester] = useState(Number(todayWib().slice(5, 7)) >= 7 ? 1 : 2);
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Nama tahun ajaran belum diisi.");
    if (!start || !end || start >= end) {
      return setError("Tanggal selesai harus setelah tanggal mulai.");
    }
    setError("");
    onSubmit({ name: name.trim(), start, end, semester });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div>
        <h1 className="text-2xl font-extrabold">Tahun ajaran</h1>
        <p className="mt-1 text-muted-foreground">Tahun ajaran yang sedang berjalan saat ini.</p>
      </div>
      <Field label="Tahun ajaran" htmlFor="year-name">
        <Input id="year-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tanggal mulai" htmlFor="year-start">
          <Input id="year-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Tanggal selesai" htmlFor="year-end">
          <Input id="year-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <Field label="Semester berjalan" htmlFor="year-semester">
        <NativeSelect
          id="year-semester"
          value={semester}
          onChange={(e) => setSemester(Number(e.target.value))}
        >
          <option value={1}>Semester 1 (Ganjil)</option>
          <option value={2}>Semester 2 (Genap)</option>
        </NativeSelect>
      </Field>
      {error ? <ErrorNote message={error} /> : null}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Menyimpan…" : "Lanjut"}
      </Button>
    </form>
  );
}

function StepKelas({ busy, onSubmit }: { busy: boolean; onSubmit: (names: string[]) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const names = [...new Set(text.split(/[\n,]/).map((t) => t.trim()).filter(Boolean))];
    if (names.length === 0) return setError("Tulis minimal satu kelas.");
    setError("");
    onSubmit(names);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div>
        <h1 className="text-2xl font-extrabold">Daftar kelas</h1>
        <p className="mt-1 text-muted-foreground">Tulis satu kelas per baris.</p>
      </div>
      <Field label="Nama kelas" htmlFor="class-names" error={error}>
        <Textarea
          id="class-names"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          className="text-base"
          placeholder={"VII-A\nVII-B\nVIII-A\nIX-A"}
        />
      </Field>
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Menyimpan…" : "Lanjut"}
      </Button>
    </form>
  );
}
