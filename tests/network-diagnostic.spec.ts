import { expect, test } from "@playwright/test";

test("the temporary diagnostic rejects unauthenticated requests and cross-site submissions", async ({request}) => {
  const endpoint = "/api/diagnostics/network";
  for (const data of [{}, {code:"invalid"}]) {
    const response = await request.post(endpoint, {data});
    expect(response.status()).toBe(403);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({error:"Forbidden"});
  }
  expect((await request.post(endpoint, { headers:{origin:"https://other.invalid"}, data:{} })).status()).toBe(403);
  expect((await request.get(endpoint)).status()).toBe(405);
});
