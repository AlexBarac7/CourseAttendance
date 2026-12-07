import { authClientForRequest } from "../../auth/server";

export async function GET() {
  const client = await authClientForRequest();
  const result = await client?.auth.getUser();
  const authenticated = Boolean(result?.data.user && !result.error);

  return Response.json({ authenticated }, {
    status: authenticated ? 200 : 401,
    headers: { "Cache-Control": "private, no-store" },
  });
}
