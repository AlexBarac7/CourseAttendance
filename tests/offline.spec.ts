import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { setup } from "./fixtures/course";
import jsQR from "jsqr";
import type { Page } from "@playwright/test";

test.skip(Boolean(process.env.SMOKE_BASE_URL), "Local PostgreSQL required");

async function preparePage(page: Page) {
  await page.goto("/orar");
  await page.getByRole("button", { name: "Demo lab" }).click();
  await page.getByRole("button", { name: "31/1" }).click();
  await expect(page.getByText("Disponibil offline", { exact: true })).toHaveCount(1);
}

test("the web app launches the timetable with both installation icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.start_url).toBe("/orar");
  expect(manifest.display).toBe("standalone");
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((item: { sizes: string }) => item.sizes === `${size}x${size}`);
    const image = await request.get(icon.src);
    expect(image.headers()["content-type"]).toContain("image/png");
    const png = await image.body();
    expect(png.readUInt32BE(16)).toBe(size);
    expect(png.readUInt32BE(20)).toBe(size);
  }
});

test("offline preparation is scoped to the instructor, device and local day", async () => {
  await setup(async ({ accounts, db, course, group, otherCourse, otherGroup }) => {
    const today = randomUUID();
    const future = randomUUID();
    const other = randomUUID();
    await db.query(
      `insert into meetings(id,course_id,group_id,series_id,starts_at) values
        ($1,$2,$3,$1,now()), ($4,$2,$3,$4,now()+interval '2 days'), ($5,$6,$7,$5,now())`,
      [today, course, group, future, other, otherCourse, otherGroup],
    );
    const device = randomUUID();
    const prepare = (id: string, browser: string = device) =>
      accounts.instructor.api.post(`/api/meetings/${id}/offline`, { data: { device: browser } });
    expect((await prepare(future)).status()).toBe(403);
    expect((await prepare(other)).status()).toBe(403);
    expect((await prepare(today, "invalid")).status()).toBe(400);
    expect((await accounts.student.api.post(`/api/meetings/${today}/offline`, { data: { device } })).status()).toBe(403);
    const response = await prepare(today);
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const first = await response.json();
    expect(first.roster).toHaveLength(1);
    expect(first.roster[0].name).toBeTruthy();
    const retry = await (await prepare(today)).json();
    expect(retry.session).toBe(first.session);
    expect(retry.key).toBe(first.key);
    const second = await (await prepare(today, randomUUID())).json();
    expect(second.session).not.toBe(first.session);
    expect(second.key).not.toBe(first.key);
    expect((await db.query("select id from attendance_sessions where meeting_id=$1", [today])).rowCount).toBe(0);
  });
});

test("the instructor can reopen today's prepared roster without a network", async ({ page, context }) => {
  await setup(async ({ accounts, db, course, group }) => {
    await db.query(
      `insert into meetings(id,course_id,group_id,series_id,starts_at)
       select id,$1,$2,id,starts_at from (values
         (gen_random_uuid(),now()), (gen_random_uuid(),now()+interval '2 days')) as m(id,starts_at)`,
      [course, group],
    );
    await accounts.instructor.signIn(page);
    await page.goto("/orar");
    await page.getByRole("button", { name: "Demo lab" }).click();
    await page.getByRole("button", { name: "31/1" }).click();
    await expect(page.getByText("Disponibil offline", { exact: true })).toHaveCount(1);
    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto("/orar");
    await expect(reopened.getByText("Demo lab", { exact: true })).toBeVisible();
    await reopened.getByText("Demo lab", { exact: true }).click();
    await expect(reopened.getByRole("listitem")).toHaveCount(1);
    await expect(reopened.getByText(/^Student /)).toBeVisible();
    await context.setOffline(false);
    await accounts.student.signIn(reopened);
    await context.setOffline(true);
    await reopened.goto("/orar");
    await expect(reopened.getByText("Nu ai laboratoare pregătite pentru astăzi.")).toBeVisible();
    await expect(reopened.getByText("Demo lab", { exact: true })).toHaveCount(0);
    await context.setOffline(false);
  });
});
