import { accountForRequest, forbidden, json } from "@/app/api/courses/access";

export async function GET() {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  return account.role === "instructor" ? json({ instructor: account.id }) : forbidden();
}
