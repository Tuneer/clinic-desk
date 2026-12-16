"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { IconStethoscope } from "@/components/icons";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <div className="grid size-12 place-items-center rounded-2xl bg-brand-700 text-white">
            <IconStethoscope className="size-6" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink-900">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter the email you sign in with and we&apos;ll send a reset link.
          </p>
        </div>

        <div className="card p-6">
          {sent ? (
            <div className="space-y-4">
              <p className="rounded-xl bg-brand-50 px-3.5 py-3 text-sm leading-relaxed text-brand-800">
                If an account exists for <span className="font-semibold">{email}</span>,
                a reset link is on its way. Open it on this device to choose a new
                password.
              </p>
              <Link href="/login" className="btn-secondary w-full">
                Back to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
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
              {error && (
                <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}
        </div>

        {!sent && (
          <p className="mt-6 text-center text-xs text-slate-400">
            Remembered it?{" "}
            <Link href="/login" className="font-medium text-brand-700 hover:underline">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
