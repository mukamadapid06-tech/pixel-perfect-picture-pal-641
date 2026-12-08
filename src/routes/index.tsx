import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ClipboardCheck, FileSpreadsheet, Receipt, Users } from "lucide-react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

const DESCRIPTION =
  "Data siswa, absensi, dan pembayaran SPP untuk sekolah swasta kecil, MI, dan MTs. Mudah dipakai guru dan staf TU, langsung dari HP.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SekolahKu – Administrasi Sekolah Sederhana" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "SekolahKu – Administrasi Sekolah Sederhana" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FITUR = [
  {
    icon: FileSpreadsheet,
    title: "Impor siswa dari Excel",
    text: "Unggah satu berkas, periksa pratinjaunya, lalu simpan ratusan siswa sekaligus.",
  },
  {
    icon: ClipboardCheck,
    title: "Absen sekali ketuk",
    text: "Semua siswa otomatis hadir. Cukup ketuk yang sakit, izin, atau alpa.",
  },
  {
    icon: Receipt,
    title: "SPP dan kuitansi",
    text: "Buat tagihan sebulan dengan satu tombol, terima cicilan, cetak kuitansi bernomor.",
  },
  {
    icon: Users,
    title: "Tunggakan terpantau",
    text: "Lihat siapa yang belum bayar dan kirim pengingat ke WhatsApp wali murid.",
  },
];

const PAKET = [
  {
    name: "Dasar",
    price: "Rp 100.000",
    points: ["Maksimal 100 siswa", "Data siswa dan absensi", "Pembayaran SPP dan kuitansi"],
  },
  {
    name: "Standar",
    price: "Rp 200.000",
    points: ["Maksimal 300 siswa", "Pengingat WhatsApp", "Rapor siswa"],
    unggulan: true,
  },
  {
    name: "Pro",
    price: "Rp 300.000",
    points: ["Siswa tak terbatas", "Pengguna tak terbatas", "Dukungan prioritas"],
  },
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Logo className="text-xl" />
        <Button asChild variant="outline">
          <Link to="/auth">Masuk</Link>
        </Button>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-8 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:pt-16">
          <div>
            <p className="inline-block rounded-full bg-accent px-3 py-1 text-sm font-bold text-accent-foreground">
              Untuk sekolah swasta kecil, MI, dan MTs
            </p>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Buku absen, kas SPP, dan data siswa dalam satu tempat.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">
              SekolahKu menggantikan catatan manual dan Excel yang berserakan. Dibuat untuk guru dan
              staf TU, nyaman dipakai di HP.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to="/auth" search={{ mode: "daftar" }}>
                  Coba Gratis 30 Hari
                </Link>
              </Button>
              <span className="text-muted-foreground">Tanpa kartu kredit</span>
            </div>
          </div>

          <div className="rounded-3xl bg-sidebar p-5 text-sidebar-foreground shadow-soft sm:p-7">
            <p className="font-bold text-sidebar-primary">Absensi · Kelas VII-A</p>
            <p className="text-sm opacity-80">Senin, 08 Desember 2026</p>
            <ul className="mt-4 grid gap-2">
              {[
                ["Ahmad Fauzi", "Hadir"],
                ["Aisyah Putri", "Sakit"],
                ["Bagus Prasetyo", "Hadir"],
                ["Citra Lestari", "Izin"],
                ["Dimas Saputra", "Hadir"],
              ].map(([nama, status]) => (
                <li
                  key={nama}
                  className="flex items-center justify-between rounded-xl bg-sidebar-accent px-4 py-3"
                >
                  <span className="font-semibold">{nama}</span>
                  <span
                    className={
                      status === "Hadir"
                        ? "rounded-full bg-success-soft px-3 py-0.5 text-sm font-bold text-success"
                        : "rounded-full bg-warning-soft px-3 py-0.5 text-sm font-bold text-warning"
                    }
                  >
                    {status}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm opacity-80">28 hadir · 1 sakit · 1 izin · 0 alpa</p>
          </div>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
            {FITUR.map((f) => (
              <div key={f.title}>
                <span className="inline-flex size-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <f.icon className="size-6" />
                </span>
                <h2 className="mt-3 text-lg font-bold">{f.title}</h2>
                <p className="mt-1 text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-3xl font-extrabold tracking-tight">Pilih paket sesuai jumlah siswa</h2>
          <p className="mt-2 text-muted-foreground">
            Semua paket bisa dicoba gratis selama 30 hari.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {PAKET.map((p) => (
              <div
                key={p.name}
                className={
                  p.unggulan
                    ? "rounded-3xl border-2 border-primary bg-card p-6 shadow-soft"
                    : "rounded-3xl border bg-card p-6"
                }
              >
                <h3 className="text-xl font-extrabold">{p.name}</h3>
                <p className="mt-2">
                  <span className="text-3xl font-extrabold">{p.price}</span>
                  <span className="text-muted-foreground"> / bulan</span>
                </p>
                <ul className="mt-5 grid gap-2">
                  {p.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-5 shrink-0 text-success" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t px-4 py-8 text-center text-muted-foreground">
        SekolahKu – Administrasi Sekolah Sederhana
      </footer>
    </div>
  );
}
