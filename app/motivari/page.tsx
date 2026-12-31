import type { Metadata } from "next";
import { AppShell } from "../components/layout/app-shell";
import { navigationRole } from "../components/layout/role";
import { Excuses } from "./requests";

export const metadata: Metadata = { title: "Motivări | ePrezent" };

export default async function ExcusesPage({ searchParams }: {
  searchParams: Promise<{ course?: string; meeting?: string }>;
}) {
  const [role, selection] = await Promise.all([navigationRole(), searchParams]);
  return (
    <AppShell role={role} current="excuses">
      <h1>Motivări</h1>
      {role === "student" || role === "instructor"
        ? <Excuses initialCourse={selection.course} initialMeeting={selection.meeting} />
        : <p>Motivările sunt disponibile studenților și profesorilor de laborator.</p>}
    </AppShell>
  );
}
