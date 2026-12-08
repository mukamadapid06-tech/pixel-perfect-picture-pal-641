import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

import { EmptyState, PageHeader } from "@/components/app-ui";

export const Route = createFileRoute("/_authenticated/_sekolah/keuangan")({
  head: () => ({ meta: [{ title: "Keuangan – SekolahKu" }] }),
  component: KeuanganLayout,
});

const TABS = [
  { to: "/keuangan", label: "Tunggakan", exact: true },
  { to: "/keuangan/bayar", label: "Terima Pembayaran", exact: false },
  { to: "/keuangan/kas", label: "Kas Masuk", exact: false },
  { to: "/keuangan/tagihan", label: "Jenis Tagihan", exact: false },
] as const;

function KeuanganLayout() {
  const { peran } = Route.useRouteContext();

  if (peran === "guru") {
    return (
      <>
        <PageHeader title="Keuangan" />
        <EmptyState
          title="Halaman ini khusus admin dan bendahara"
          description="Akun Anda tidak punya akses ke data keuangan."
        />
      </>
    );
  }

  return (
    <>
      <nav
        aria-label="Menu keuangan"
        className="no-print -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            activeOptions={{ exact: tab.exact }}
            className="shrink-0 rounded-full border bg-card px-4 py-2 font-semibold"
            activeProps={{ className: "border-primary bg-primary text-primary-foreground" }}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
