import { cn } from "@/lib/utils";

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-extrabold tracking-tight", className)}>
      <img src="/favicon.svg" alt="" width={32} height={32} className="size-8 rounded-lg" />
      <span className={light ? "text-sidebar-foreground" : "text-foreground"}>SekolahKu</span>
    </span>
  );
}
