import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/clinic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, membership } = await getSession();

  if (!membership) return <>{children}</>;

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email}
      role={membership.role}
    >
      {children}
    </AppShell>
  );
}
