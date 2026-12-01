import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Membership = {
  clinic_id: string;
  role: "owner" | "doctor" | "receptionist";
  clinics: { name: string } | null;
};

export const requireClinic = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("clinic_members")
    .select("clinic_id, role, clinics(name)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!data) redirect("/dashboard");

  return {
    supabase,
    user,
    membership: data as unknown as Membership,
  };
});
