import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { ErrorNote, Field } from "@/components/app-ui";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Mode = "masuk" | "daftar" | "lupa";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { mode?: Mode } => {
    const mode = search["mode"];
    return mode === "daftar" || mode === "lupa" || mode === "masuk" ? { mode } : {};
  },
  head: () => ({
    meta: [
      { title: "Masuk – SekolahKu" },
      { name: "description", content: "Masuk atau daftarkan sekolah Anda di SekolahKu." },
      { property: "og:title", content: "Masuk – SekolahKu" },
      { property: "og:description", content: "Masuk atau daftarkan sekolah Anda di SekolahKu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function pesanAuth(message: string): string {
  if (/invalid login credentials/i.test(message)) return "Email atau kata sandi salah.";
  if (/email not confirmed/i.test(message)) {
    return "Email belum dikonfirmasi. Silakan buka email dari kami dan ketuk tautannya.";
  }
  if (/already registered|already been registered/i.test(message)) {
    return "Email ini sudah terdaftar. Silakan masuk.";
  }
  if (/password should be|weak/i.test(message)) {
    return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter yang sulit ditebak.";
  }
  if (/rate limit|too many/i.test(message)) return "Terlalu sering mencoba. Tunggu sebentar lalu coba lagi.";
  if (/failed to fetch|network/i.test(message)) return "Koneksi internet terputus. Silakan coba lagi.";
  return "Terjadi kesalahan. Silakan coba lagi.";
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const mode: Mode = search.mode ?? "masuk";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState<"" | "daftar" | "lupa">("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/beranda", replace: true });
    });
  }, [navigate]);

  function setMode(next: Mode) {
    setErrors({});
    setFailure("");
    setSent("");
    void navigate({ to: "/auth", search: { mode: next }, replace: true });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (mode === "daftar" && !name.trim()) found["name"] = "Nama Anda belum diisi.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found["email"] = "Tulis alamat email yang benar.";
    if (mode !== "lupa" && password.length < 8) {
      found["password"] = "Kata sandi minimal 8 karakter.";
    }
    setErrors(found);
    setFailure("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      if (mode === "masuk") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) return setFailure(pesanAuth(error.message));
        await navigate({ to: "/beranda", replace: true });
      } else if (mode === "daftar") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name.trim() },
          },
        });
        if (error) return setFailure(pesanAuth(error.message));
        if (data.session) await navigate({ to: "/beranda", replace: true });
        else setSent("daftar");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) return setFailure(pesanAuth(error.message));
        setSent("lupa");
      }
    } finally {
      setBusy(false);
    }
  }

  const judul =
    mode === "masuk" ? "Masuk" : mode === "daftar" ? "Daftarkan Sekolah" : "Lupa Kata Sandi";

  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-4 py-8">
      <Link to="/" className="mb-6">
        <Logo className="text-2xl" />
      </Link>
      <div className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-soft sm:p-8">
        {sent ? (
          <div className="text-center">
            <MailCheck className="mx-auto size-12 text-success" />
            <h1 className="mt-3 text-2xl font-extrabold">Cek email Anda</h1>
            <p className="mt-2 text-muted-foreground">
              {sent === "daftar"
                ? `Kami mengirim tautan konfirmasi ke ${email.trim()}. Ketuk tautan itu, lalu masuk di sini.`
                : `Jika ${email.trim()} terdaftar, kami sudah mengirim tautan untuk membuat kata sandi baru.`}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Tidak ada di kotak masuk? Periksa juga folder spam.
            </p>
            <Button className="mt-5 w-full" onClick={() => setMode("masuk")}>
              Kembali ke halaman masuk
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold">{judul}</h1>
            <p className="mt-1 text-muted-foreground">
              {mode === "masuk" && "Masuk dengan email dan kata sandi Anda."}
              {mode === "daftar" && "Gratis 30 hari. Profil sekolah diisi setelah ini."}
              {mode === "lupa" && "Kami akan mengirim tautan untuk membuat kata sandi baru."}
            </p>
            <form onSubmit={submit} noValidate className="mt-5 grid gap-4">
              {mode === "daftar" ? (
                <Field label="Nama Anda" htmlFor="name" error={errors["name"]}>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Contoh: Siti Rahmawati"
                  />
                </Field>
              ) : null}
              <Field label="Email" htmlFor="email" error={errors["email"]}>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="nama@sekolah.sch.id"
                />
              </Field>
              {mode !== "lupa" ? (
                <Field
                  label="Kata sandi"
                  htmlFor="password"
                  error={errors["password"]}
                  {...(mode === "daftar" ? { hint: "Minimal 8 karakter." } : {})}
                >
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === "daftar" ? "new-password" : "current-password"}
                  />
                </Field>
              ) : null}
              {failure ? <ErrorNote message={failure} /> : null}
              <Button type="submit" size="lg" disabled={busy}>
                {busy
                  ? "Mohon tunggu…"
                  : mode === "masuk"
                    ? "Masuk"
                    : mode === "daftar"
                      ? "Daftar"
                      : "Kirim tautan"}
              </Button>
            </form>
            <div className="mt-5 grid gap-2 text-center">
              {mode === "masuk" ? (
                <>
                  <button
                    type="button"
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                    onClick={() => setMode("lupa")}
                  >
                    Lupa kata sandi?
                  </button>
                  <p>
                    Sekolah belum terdaftar?{" "}
                    <button
                      type="button"
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                      onClick={() => setMode("daftar")}
                    >
                      Daftar gratis
                    </button>
                  </p>
                </>
              ) : (
                <p>
                  Sudah punya akun?{" "}
                  <button
                    type="button"
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                    onClick={() => setMode("masuk")}
                  >
                    Masuk
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
