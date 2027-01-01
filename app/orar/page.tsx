import type { Metadata } from "next";
import { AppShell } from "../components/layout/app-shell";
import { navigationRole } from "../components/layout/role";
import { Schedule } from "./schedule";

export const metadata: Metadata = { title: "Orar | ePrezent" };

export default async function SchedulePage() {
  const role = await navigationRole();
  return (
    <AppShell current="schedule" role={role}>
      <h1>Orar</h1>
      <Schedule instructor={role === "instructor"} student={role === "student"} />
    </AppShell>
  );
}
