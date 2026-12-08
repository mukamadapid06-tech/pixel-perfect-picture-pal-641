import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import {
  BookOpen,
  ClipboardCheck,
  FileText,
  Home,
  LogOut,
  Settings,
  Users,
  Wallet,
} from "lucide-react";

import { Logo } from "@/components/logo";
import { membershipQuery } from "@/lib/queries";
import { signOutEverywhere } from "@/lib/sign-out";

export const Route = createFileRoute("/_authenticated/_sekolah")({
  beforeLoad: async ({ context }) => {
    const member = await context.queryClient.fetchQuery(membershipQuery);
    if (!member?.school || !member.role || !member.school.onboarding_done) {
      throw redirect({ to: "/mulai" });
    }
    return { sekolah: member.school, peran: member.role };
  },
  component: SchoolLayout,
});

const NAV = [
  { to: "/beranda", label: "Beranda", icon: Home },
  { to: "/siswa", label: "Siswa", icon: Users },
  { to: "/absensi", label: "Absensi", icon: ClipboardCheck },
  { to: "/keuangan", label: "Keuangan", icon: Wallet },
  { to: "/nilai", label: "Nilai", icon: BookOpen },
  { to: "/laporan", label: "Laporan", icon: FileText },
] as const;

function SchoolLayout() {
  const { sekolah } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function keluar() {
    await signOutEverywhere(queryClient);
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background lg:pl-64">
      <aside className="no-print fixed inset-y-0 left-0 hidden w-64 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="px-5 pb-2 pt-6">
          <Logo light className="text-xl" />
          <p className="mt-3 truncate font-semibold opacity-90">{sekolah.name}</p>
        </div>
        <nav aria-label="Menu utama" className="mt-3 grid gap-1 px-3">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-xl px-3 py-3 font-semibold hover:bg-sidebar-accent"
              activeProps={{
                className: "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary",
              }}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-1 border-t border-sidebar-border px-3 py-4">
          <Link
            to="/pengaturan"
            className="flex items-center gap-3 rounded-xl px-3 py-3 font-semibold hover:bg-sidebar-accent"
            activeProps={{ className: "bg-sidebar-accent" }}
          >
            <Settings className="size-5" />
            Pengaturan
          </Link>
          <button
            type="button"
            onClick={keluar}
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-left font-semibold hover:bg-sidebar-accent"
          >
            <LogOut className="size-5" />
            Keluar
          </button>
        </div>
      </aside>

      <header className="no-print sticky top-0 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-card px-4 py-2 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <img src="/favicon.svg" alt="" width={32} height={32} className="size-8 shrink-0 rounded-lg" />
          <span className="truncate font-bold">{sekolah.name}</span>
        </div>
        <Link
          to="/pengaturan"
          aria-label="Pengaturan"
          className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted"
        >
          <Settings className="size-6" />
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-28 pt-5 lg:px-8 lg:pb-12 lg:pt-8">
        <Outlet />
      </main>

      <nav
        aria-label="Menu utama"
        className="no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t bg-card lg:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex min-w-0 flex-col items-center gap-0.5 px-0.5 pb-2 pt-2 text-[0.68rem] font-semibold text-muted-foreground"
            activeProps={{ className: "text-primary" }}
          >
            <item.icon className="size-6" />
            <span className="truncate">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
