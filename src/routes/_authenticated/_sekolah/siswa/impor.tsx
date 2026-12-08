import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorNote, Loading, PageHeader, Panel, Pill } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { exportExcel, readSpreadsheet } from "@/lib/export";
import { formatTanggal } from "@/lib/format";
import { pesanError, schoolDataQuery } from "@/lib/queries";
import { TEMPLATE_HEADERS, validateImport, type ImportRow } from "@/lib/student-import";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_sekolah/siswa/impor")({
  head: () => ({ meta: [{ title: "Impor Siswa – SekolahKu" }] }),
  component: ImporPage,
});

function ImporPage() {
  const { sekolah, peran } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (data.isLoading || !data.data) return <Loading />;
  const { classes, year, students } = data.data;

  if (peran === "bendahara") {
    return <EmptyState title="Anda tidak punya akses untuk mengimpor siswa" />;
  }

  async function template() {
    const contoh = classes[0]?.name ?? "VII-A";
    await exportExcel("Template-Impor-Siswa.xlsx", "Siswa", [
      TEMPLATE_HEADERS,
      [
        "2026001",
        "0071234501",
        "Ahmad Fauzi",
        "L",
        "Bandung",
        "17/05/2013",
        "Jl. Melati No. 1",
        "Bapak Sutrisno",
        "081234567890",
        contoh,
      ],
    ]);
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    setRows(null);
    setFileName(file.name);
    try {
      const raw = await readSpreadsheet(file);
      const { data: all, error: failure } = await supabase
        .from("students")
        .select("nis")
        .eq("school_id", sekolah.id)
        .range(0, 9999);
      if (failure) throw new Error(failure.message);
      const checked = validateImport(raw, {
        existingNis: new Set((all ?? []).map((s) => s.nis)),
        classes,
      });
      if (checked.length === 0) {
        setError("Berkas itu kosong atau judul kolomnya tidak dikenali. Pakai template di atas.");
        return;
      }
      setRows(checked);
    } catch {
      setError("Berkas tidak bisa dibaca. Pastikan berupa Excel (.xlsx) atau CSV.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  async function save() {
    if (!rows || !year) return;
    const valid = rows.filter((r) => r.errors.length === 0);
    setBusy(true);
    setError("");
    try {
      for (let i = 0; i < valid.length; i += 200) {
        const chunk = valid.slice(i, i + 200);
        const { data: inserted, error: failure } = await supabase
          .from("students")
          .insert(
            chunk.map((r) => ({
              school_id: sekolah.id,
              nis: r.nis,
              nisn: r.nisn || null,
              name: r.name,
              gender: r.gender,
              birth_place: r.birth_place || null,
              birth_date: r.birth_date,
              address: r.address || null,
              guardian_name: r.guardian_name || null,
              guardian_whatsapp: r.guardian_whatsapp || null,
            })),
          )
          .select("id, nis");
        if (failure) throw new Error(failure.message);
        const idByNis = new Map(inserted.map((s) => [s.nis, s.id]));
        const enrollments = chunk.flatMap((r) => {
          const id = idByNis.get(r.nis);
          return id && r.classId
            ? [{ school_id: sekolah.id, student_id: id, class_id: r.classId, academic_year_id: year.id }]
            : [];
        });
        const { error: enrollFailure } = await supabase.from("enrollments").insert(enrollments);
        if (enrollFailure) throw new Error(enrollFailure.message);
      }
      await queryClient.invalidateQueries({ queryKey: ["school-data"] });
      toast.success(`${valid.length} siswa berhasil disimpan.`);
      await navigate({ to: "/siswa" });
    } catch (e) {
      setError(pesanError(e));
      await queryClient.invalidateQueries({ queryKey: ["school-data"] });
    } finally {
      setBusy(false);
    }
  }

  const valid = rows?.filter((r) => r.errors.length === 0).length ?? 0;
  const invalid = (rows?.length ?? 0) - valid;

  return (
    <>
      <PageHeader
        title="Impor Siswa dari Excel"
        description={`Saat ini ada ${students.length} siswa tersimpan.`}
        actions={
          <Button asChild variant="outline">
            <Link to="/siswa">Kembali</Link>
          </Button>
        }
      />

      {!year || classes.length === 0 ? (
        <EmptyState
          title="Buat kelas terlebih dahulu"
          description="Siswa yang diimpor perlu dimasukkan ke kelas. Tambahkan tahun ajaran dan kelas di Pengaturan."
          action={
            <Button asChild>
              <Link to="/pengaturan">Buka Pengaturan</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          <Panel>
            <p className="text-lg font-bold">1. Unduh template</p>
            <p className="mt-1 text-muted-foreground">
              Isi satu baris untuk setiap siswa. Kolom Kelas diisi nama kelas yang sudah ada:{" "}
              {classes.map((c) => c.name).join(", ")}.
            </p>
            <Button variant="outline" className="mt-3" onClick={template}>
              <Download /> Unduh Template Excel
            </Button>
          </Panel>

          <Panel>
            <p className="text-lg font-bold">2. Unggah berkas yang sudah diisi</p>
            <p className="mt-1 text-muted-foreground">Berkas Excel (.xlsx) atau CSV.</p>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.xls,.csv"
              aria-label="Berkas siswa"
              className="sr-only"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
            <Button className="mt-3" onClick={() => input.current?.click()}>
              <Upload /> Pilih Berkas
            </Button>
            {fileName ? <p className="mt-2 text-sm text-muted-foreground">{fileName}</p> : null}
          </Panel>

          {error ? <ErrorNote message={error} /> : null}

          {rows ? (
            <Panel>
              <p className="text-lg font-bold">3. Periksa lalu simpan</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Pill tone="success">{valid} baris siap disimpan</Pill>
                {invalid > 0 ? <Pill tone="danger">{invalid} baris bermasalah</Pill> : null}
              </div>
              {invalid > 0 ? (
                <p className="mt-2 text-muted-foreground">
                  Baris bermasalah (merah) tidak ikut disimpan. Perbaiki di Excel lalu unggah lagi,
                  atau simpan dulu yang sudah benar.
                </p>
              ) : null}
              <div className="mt-3 overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Baris</th>
                      <th className="px-3 py-2">NIS</th>
                      <th className="px-3 py-2">Nama</th>
                      <th className="px-3 py-2">L/P</th>
                      <th className="px-3 py-2">Tgl lahir</th>
                      <th className="px-3 py-2">Kelas</th>
                      <th className="px-3 py-2">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr
                        key={r.line}
                        className={cn("border-t", r.errors.length > 0 && "bg-danger-soft")}
                      >
                        <td className="px-3 py-2">{r.line}</td>
                        <td className="px-3 py-2">{r.nis}</td>
                        <td className="px-3 py-2 font-semibold">{r.name}</td>
                        <td className="px-3 py-2">{r.gender}</td>
                        <td className="px-3 py-2">{formatTanggal(r.birth_date)}</td>
                        <td className="px-3 py-2">{r.className}</td>
                        <td className="px-3 py-2 font-medium text-destructive">
                          {r.errors.join("; ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button size="lg" className="mt-4 w-full sm:w-auto" disabled={busy || valid === 0} onClick={save}>
                {busy ? "Menyimpan…" : `Simpan ${valid} Siswa`}
              </Button>
            </Panel>
          ) : null}
        </div>
      )}
    </>
  );
}
