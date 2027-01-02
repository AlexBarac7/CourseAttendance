"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { authClientForRequest } from "./server";

export async function signIn(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    redirect("/login?error=credentials");
  }

  const client = await authClientForRequest();
  if (!client) redirect("/login?error=unavailable");

  const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error?.code === "invalid_credentials") redirect("/login?error=credentials");
  if (error) redirect("/login?error=unavailable");
  // A new sign-in must never inherit the previous browser session's offline roster.
  (await cookies()).set("offlineScope", crypto.randomUUID(), {
    path: "/", sameSite: "strict", secure: process.env.NODE_ENV === "production",
  });
  redirect("/account");
}

export async function signOut() {
  const client = await authClientForRequest();
  if (!client) redirect("/account?error=logout");
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) redirect("/account?error=logout");
  (await cookies()).delete("offlineScope");
  redirect("/login");
}
