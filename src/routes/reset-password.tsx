import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ErrorNote, Field } from "@/components/app-ui";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Buat Kata Sandi Baru – SekolahKu" },
      { name: "description", content: "Buat kata sandi baru untuk akun SekolahKu Anda." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Buat Kata Sandi Baru – SekolahKu" },
      { property: "og:description", content: "Buat kata sandi baru untuk akun SekolahKu Anda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const recovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) setReady(true);
      else if (!recovery) setReady(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setError("Kata sandi minimal 8 karakter.");
    if (password !== confirm) return setError("Kedua kata sandi belum sama.");
    setError("");
    setBusy(true);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (failure) {
      return setError(
        /weak|password should/i.test(failure.message)
          ? "Kata sandi terlalu lemah. Gunakan yang lebih sulit ditebak."
          : "Kata sandi gagal diubah. Minta tautan baru lalu coba lagi.",
      );
    }
    toast.success("Kata sandi berhasil diubah.");
    await navigate({ to: "/beranda", replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-4 py-8">
      <Link to="/" className="mb-6">
        <Logo className="text-2xl" />
      </Link>
      <div className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-2xl font-extrabold">Buat Kata Sandi Baru</h1>
        {ready === false ? (
          <div className="mt-4 grid gap-4">
            <ErrorNote message="Tautan ini sudah tidak berlaku. Silakan minta tautan baru." />
            <Button asChild>
              <Link to="/auth" search={{ mode: "lupa" }}>
                Minta tautan baru
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-5 grid gap-4">
            <Field label="Kata sandi baru" htmlFor="password" hint="Minimal 8 karakter.">
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Field label="Ulangi kata sandi baru" htmlFor="confirm">
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
            {error ? <ErrorNote message={error} /> : null}
            <Button type="submit" size="lg" disabled={busy || ready === null}>
              {busy ? "Menyimpan…" : "Simpan kata sandi"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
