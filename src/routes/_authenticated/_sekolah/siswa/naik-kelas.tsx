import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  NativeSelect,
  PageHeader,
  Panel,
} from "@/components/app-ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { pesanError, schoolDataQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/_sekolah/siswa/naik-kelas")({
  head: () => ({ meta: [{ title: "Naik Kelas – SekolahKu" }] }),
  component: NaikKelasPage,
});

function NaikKelasPage() {
  const { sekolah, peran } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const data = useQuery(schoolDataQuery(sekolah.id));
  const [from, setFrom] = useState("");
  const [target, setTarget] = useState("");
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const students = useMemo(
    () =>
      (data.data?.students ?? []).filter((s) => s.status === "aktif" && from && s.class_id === from),
    [data.data, from],
  );

  if (data.isLoading || !data.data) return <Loading />;
  if (peran === "bendahara") return <EmptyState title="Anda tidak punya akses ke halaman ini" />;

  const { year, years, classes, allClasses } = data.data;
  const nextClasses = allClasses.filter((c) => c.academic_year_id !== year?.id);
  const yearName = new Map(years.map((y) => [y.id, y.name]));
  const chosen = students.filter((s) => !skipped.has(s.id));
  const targetClass = nextClasses.find((c) => c.id === target);

  async function process() {
    setBusy(true);
    setError("");
    try {
      const ids = chosen.map((s) => s.id);
      if (target === "lulus") {
        const { error: failure } = await supabase
          .from("students")
          .update({ status: "lulus" })
          .in("id", ids);
        if (failure) throw new Error(failure.message);
      } else if (targetClass) {
        const { error: failure } = await supabase.from("enrollments").upsert(
          ids.map((id) => ({
            school_id: sekolah.id,
            student_id: id,
            class_id: targetClass.id,
            academic_year_id: targetClass.academic_year_id,
          })),
          { onConflict: "student_id,academic_year_id" },
        );
        if (failure) throw new Error(failure.message);
      }
      await queryClient.invalidateQueries({ queryKey: ["school-data"] });
      toast.success(
        target === "lulus"
          ? `${ids.length} siswa ditandai lulus.`
          : `${ids.length} siswa dimasukkan ke kelas ${targetClass?.name ?? ""}.`,
      );
      setFrom("");
      setTarget("");
      setSkipped(new Set());
    } catch (e) {
      setError(pesanError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Naik Kelas Massal"
        description="Pindahkan satu kelas sekaligus ke kelas barunya di tahun ajaran berikutnya."
        actions={
          <Button asChild variant="outline">
            <Link to="/siswa">Kembali</Link>
          </Button>
        }
      />

      <Panel className="mb-4 bg-info-soft text-info">
        <p className="font-semibold">Urutan di akhir tahun ajaran</p>
        <ol className="mt-1 list-decimal pl-5">
          <li>Di Pengaturan, tambahkan tahun ajaran baru beserta kelas-kelasnya.</li>
          <li>Di sini, pindahkan tiap kelas ke kelas barunya. Kelas akhir ditandai lulus.</li>
          <li>Kembali ke Pengaturan, jadikan tahun ajaran baru sebagai yang aktif.</li>
        </ol>
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kelas asal" htmlFor="from">
          <NativeSelect
            id="from"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setSkipped(new Set());
            }}
          >
            <option value="">Pilih kelas…</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label="Tujuan"
          htmlFor="target"
          {...(nextClasses.length === 0
            ? { hint: "Belum ada kelas di tahun ajaran lain. Tambahkan dulu di Pengaturan." }
            : {})}
        >
          <NativeSelect id="target" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Pilih tujuan…</option>
            {nextClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({yearName.get(c.academic_year_id) ?? ""})
              </option>
            ))}
            <option value="lulus">Lulus</option>
          </NativeSelect>
        </Field>
      </div>

      {from ? (
        <div className="mt-5">
          {students.length === 0 ? (
            <EmptyState title="Tidak ada siswa aktif di kelas ini" />
          ) : (
            <>
              <p className="mb-2 font-semibold">
                {chosen.length} dari {students.length} siswa dipilih. Hilangkan centang untuk siswa
                yang tinggal kelas.
              </p>
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                {students.map((s) => (
                  <li key={s.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                      <Checkbox
                        className="size-6"
                        checked={!skipped.has(s.id)}
                        onCheckedChange={(checked) =>
                          setSkipped((prev) => {
                            const next = new Set(prev);
                            if (checked) next.delete(s.id);
                            else next.add(s.id);
                            return next;
                          })
                        }
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-bold">{s.name}</span>
                        <span className="text-sm text-muted-foreground">NIS {s.nis}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {error ? (
                <div className="mt-3">
                  <ErrorNote message={error} />
                </div>
              ) : null}
              <Button
                size="lg"
                className="mt-4"
                disabled={busy || !target || chosen.length === 0}
                onClick={() => setConfirm(true)}
              >
                {busy ? "Memproses…" : "Proses"}
              </Button>
            </>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={target === "lulus" ? "Tandai lulus?" : "Pindahkan siswa?"}
        description={
          target === "lulus"
            ? `${chosen.length} siswa akan ditandai lulus.`
            : `${chosen.length} siswa akan dimasukkan ke kelas ${targetClass?.name ?? ""}.`
        }
        confirmLabel="Ya, proses"
        onConfirm={() => {
          setConfirm(false);
          void process();
        }}
      />
    </>
  );
}
