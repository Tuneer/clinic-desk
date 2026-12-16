import { NextResponse } from "next/server";

export const preferredRegion = "syd1";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return NextResponse.json({ ok: false, error: "missing env" }, { status: 500 });
  }

  const started = Date.now();
  try {
    // A PostgREST read goes through Postgres, so Supabase counts this as project activity.
    const res = await fetch(`${url}/rest/v1/patients?select=id&limit=1`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    return NextResponse.json({
      ok: res.ok,
      status: res.status,
      ms: Date.now() - started,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "fetch failed" },
      { status: 502 },
    );
  }
}
