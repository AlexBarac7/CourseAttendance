import { AppShell } from "../components/layout/app-shell";
import { navigationRole } from "../components/layout/role";

export default async function ScanLayout({ children }: { children: React.ReactNode }) {
  const role = await navigationRole();
  return <AppShell current="scan" role={role}>{children}</AppShell>;
}
