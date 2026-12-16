"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconStethoscope } from "@/components/icons";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hash.get("error_description")) {
      setLinkError(hash.get("error_description"));
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setReady(true);
    });
    const timer = window.setTimeout(() => {
      if (active) {
        setReady((r) => {
          if (!r) setLinkError("This reset link is invalid or has expired.");
          return r;
        });
      }
    }, 2500);

    return () => {
      active = false;
      sub.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the password.");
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
            Choose a new password
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            You&apos;ll be signed in right after saving.
          </p>
        </div>

        <div className="card p-6">
          {linkError ? (
            <div className="space-y-4">
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {linkError}
              </p>
              <Link href="/forgot-password" className="btn-primary w-full">
                Request a new link
              </Link>
            </div>
          ) : !ready ? (
            <p className="py-2 text-center text-sm text-slate-500">
              Verifying reset link…
            </p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <label className="block">
                <span className="label">New password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                  placeholder="At least 8 characters"
                />
              </label>
              <label className="block">
                <span className="label">Confirm password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="input"
                  placeholder="Repeat the password"
                />
              </label>
              {error && (
                <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? "Saving…" : "Save password"}
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
