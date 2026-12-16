import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Clinic = {
  name: string;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  invoice_prefix: string;
  default_tax_rate: string;
  reminder_hours_before: number;
};

export type Membership = {
  clinic_id: string;
  role: "owner" | "doctor" | "receptionist";
  clinics: Clinic | null;
};

export type SessionUser = {
  id: string;
  email: string;
};

// getClaims() verifies the JWT locally (JWKS) instead of calling the Auth
// server on every request, and the membership lookup is cached per request so
// the layout and the page don't both query it.
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = error ? null : data?.claims;
  if (!claims?.sub) redirect("/login");

  const user: SessionUser = {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
  };

  const { data: membership } = await supabase
    .from("clinic_members")
    .select(
      "clinic_id, role, clinics(name, phone, address, gstin, invoice_prefix, default_tax_rate, reminder_hours_before)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  return {
    supabase,
    user,
    membership: (membership as unknown as Membership | null) ?? null,
  };
});

export const requireClinic = cache(async () => {
  const session = await getSession();
  if (!session.membership) redirect("/dashboard");
  return {
    supabase: session.supabase,
    user: session.user,
    membership: session.membership,
  };
});
