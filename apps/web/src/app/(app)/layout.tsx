import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/clinic";
import { getPlanInfo } from "@/lib/plan";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, membership } = await getSession();

  if (!membership) return <>{children}</>;

  const locked = !getPlanInfo(membership.clinics).hasAccess;

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email}
      role={membership.role}
      locked={locked}
    >
      {children}
    </AppShell>
  );
}
