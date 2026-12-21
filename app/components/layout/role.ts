import { cookies } from "next/headers";
import { createAuthClient } from "../../auth/server";

export async function navigationRole() {
  const store = await cookies();
  const client = createAuthClient({ getAll: () => store.getAll() });
  const result = await client?.from("account_roles").select("role").maybeSingle();
  return result?.data?.role;
}
