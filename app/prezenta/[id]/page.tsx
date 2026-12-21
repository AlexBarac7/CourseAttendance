import { AppShell } from "../../components/layout/app-shell";
import { navigationRole } from "../../components/layout/role";
import Panel from "./panel";

export default async function SessionPage(props: PageProps<"/prezenta/[id]">) {
  const role = await navigationRole();
  return (
    <AppShell current="session" role={role}>
      <Panel {...props} />
    </AppShell>
  );
}
