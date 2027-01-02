import { NextResponse, type NextRequest } from "next/server";
import { createAuthClient, offlineScopeCookie } from "./app/auth/server";

export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const client = createAuthClient({
    getAll: () => request.cookies.getAll(),
    setAll: (updates) => {
      for (const { name, value, options } of updates) {
        response.cookies.set(name, value, options);
      }
    },
  });

  // The pages use the proxy for sign-in redirects. The API verifies its own requests.
  if (request.method === "POST") return response;
  const result = await client?.auth.getUser();
  if (!client || !result?.data.user || result.error) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  const path = request.nextUrl.pathname;
  if (!request.cookies.has("offlineScope") && (path === "/orar" || path.startsWith("/prezenta/"))) {
    const role = await client.from("account_roles").select("role").eq("user_id", result.data.user.id).maybeSingle();
    if (!role.error && role.data?.role === "instructor") response.cookies.set(offlineScopeCookie());
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/account", "/orar", "/motivari", "/lista-studenti", "/prezenta/:path*", "/scaneaza"] };
