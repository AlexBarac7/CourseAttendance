import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";

export function offlineScopeCookie() {
  return {
    name: "offlineScope",
    value: crypto.randomUUID(),
    path: "/",
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
  };
}

export function createAuthClient(cookieMethods: CookieMethodsServer) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    },
    cookies: cookieMethods,
  });
}

export async function authClientForRequest() {
  const store = await cookies();
  return createAuthClient({
    getAll: () => store.getAll(),
    setAll: (updates) => {
      for (const { name, value, options } of updates) {
        store.set(name, value, options);
      }
    },
  });
}
