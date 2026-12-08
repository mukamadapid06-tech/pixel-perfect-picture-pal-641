import { createFileRoute } from "@tanstack/react-router";

import { EmptyState, PageHeader } from "@/components/app-ui";

export const Route = createFileRoute("/_authenticated/_sekolah/nilai")({
  head: () => ({ meta: [{ title: "Nilai – SekolahKu" }] }),
  component: NilaiPage,
});

function NilaiPage() {
  return (
    <>
      <PageHeader title="Nilai" />
      <EmptyState
        title="Segera hadir"
        description="Input nilai, leger, dan rapor akan tersedia pada tahap berikutnya."
      />
    </>
  );
}
