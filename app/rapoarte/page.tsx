import { redirect } from "next/navigation";
import { AppShell } from "../components/layout/app-shell";
import { navigationRole } from "../components/layout/role";
import { Reports } from "./report";

export const metadata = { title: "Rapoarte | ePrezent" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const role = await navigationRole();
  if (role !== "instructor") redirect(role ? "/account" : "/login");
  const { course } = await searchParams;
  return (
    <AppShell current="reports" role={role}>
      <h1>Rapoarte</h1>
      <Reports initialCourse={typeof course === "string" ? course : ""} />
    </AppShell>
  );
}
