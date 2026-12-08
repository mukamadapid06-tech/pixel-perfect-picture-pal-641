import { createFileRoute, Link } from "@tanstack/react-router";

import { EmptyState, PageHeader, Panel } from "@/components/app-ui";

export const Route = createFileRoute("/_authenticated/_sekolah/laporan")({
  head: () => ({ meta: [{ title: "Laporan – SekolahKu" }] }),
  component: LaporanPage,
});

function LaporanPage() {
  return (
    <>
      <PageHeader title="Laporan" description="Laporan yang sudah bisa dipakai saat ini." />
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Link to="/absensi/rekap">
          <Panel className="hover:border-primary">
            <p className="text-lg font-bold">Rekap Absensi</p>
            <p className="text-muted-foreground">Per kelas per bulan, bisa diunduh PDF atau Excel.</p>
          </Panel>
        </Link>
        <Link to="/keuangan/kas">
          <Panel className="hover:border-primary">
            <p className="text-lg font-bold">Kas Masuk</p>
            <p className="text-muted-foreground">Pemasukan harian dan bulanan, bisa diunduh Excel.</p>
          </Panel>
        </Link>
      </div>
      <EmptyState
        title="Laporan lengkap segera hadir"
        description="Daftar siswa, rekap nilai, dan laporan dengan kop sekolah akan tersedia pada tahap berikutnya."
      />
    </>
  );
}
