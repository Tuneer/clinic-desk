"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconCheck, IconStethoscope } from "@/components/icons";

const HIGHLIGHTS = [
  "Patients, appointments and billing in one desk",
  "Invoices with tax, part payments and dues",
  "Reminders so fewer patients miss visits",
];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(
    searchParams.get("mode") === "signup" ? "signup" : "signin",
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    try {
      const supabase = createClient();

      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) throw error;
        if (!data.session) {
          setInfo("Account created. Confirm your email, then sign in.");
          setMode("signin");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-brand-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(700px 400px at 85% -5%, rgba(67,193,164,0.35) 0%, transparent 60%), radial-gradient(600px 400px at -10% 105%, rgba(67,193,164,0.18) 0%, transparent 55%)",
          }}
        />
        <div className="relative flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
            <IconStethoscope className="size-5 text-brand-200" />
          </div>
          <span className="text-lg font-semibold tracking-tight">ClinicDesk</span>
        </div>

        <div className="relative max-w-md">
          <p className="eyebrow text-brand-300">Front desk, simplified</p>
          <h1 className="mt-3 text-[40px] font-semibold leading-[1.1] tracking-tight">
            Run the clinic day from one calm screen.
          </h1>
          <ul className="mt-8 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-brand-100">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-500/25 text-brand-200">
                  <IconCheck className="size-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-brand-300/70">
          Built for small clinics · Works on web and Android
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="grid size-12 place-items-center rounded-2xl bg-brand-700 text-white">
              <IconStethoscope className="size-6" />
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink-900">
              ClinicDesk
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Front desk, billing and reminders for small clinics
            </p>
          </div>

          <div className="hidden lg:mb-8 lg:block">
            <h2 className="text-xl font-semibold tracking-tight text-ink-900">
              {mode === "signin" ? "Welcome back" : "Create your clinic account"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === "signin"
                ? "Sign in to open today's desk."
                : "Set up your clinic in under a minute."}
            </p>
          </div>

          <div className="card p-6">
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-[13px] font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-lg px-3 py-2 transition ${
                  mode === "signin"
                    ? "bg-white text-ink-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-lg px-3 py-2 transition ${
                  mode === "signup"
                    ? "bg-white text-ink-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              {mode === "signup" && (
                <label className="block">
                  <span className="label">Full name</span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="input"
                    placeholder="Dr. Asha Mehta"
                  />
                </label>
              )}

              <label className="block">
                <span className="label">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input"
                  placeholder="you@clinic.com"
                />
              </label>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="text-[13px] font-medium text-slate-600"
                  >
                    Password
                  </label>
                  {mode === "signin" && (
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-brand-700 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                  placeholder="At least 8 characters"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
              {info && (
                <p className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-brand-800">
                  {info}
                </p>
              )}

              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy
                  ? "Please wait…"
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            Staff accounts are invited by the clinic owner.
          </p>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
