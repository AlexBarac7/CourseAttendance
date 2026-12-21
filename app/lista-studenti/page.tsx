import type { Metadata } from "next";
import { AppShell } from "../components/layout/app-shell";
import { navigationRole } from "../components/layout/role";
import { RosterImport } from "./roster-import";

export const metadata: Metadata = { title: "Lista studenților | ePrezent" };

export default async function RosterPage() {
  const role = await navigationRole();
  return (
    <AppShell current="roster" role={role}>
      <h1>Lista studenților</h1>
      <RosterImport />
    </AppShell>
  );
}
