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

async function qrValue(page: Page) {
  const { png, code } = await page.getByRole("img", { name: "Cod QR" }).evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, 320, 320);
    return { png: Array.from(ctx.getImageData(0, 0, 320, 320).data), code: document.querySelector("output")!.textContent };
  });
  const value = jsQR(new Uint8ClampedArray(png), 320, 320)!.data;
  expect(value.split(":")[1]).toBe(code);
  return value;
}

test("offline start rotates locally and survives reload, duplicate starts and closing", async ({ page, context }) => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    await accounts.instructor.signIn(page);
    await preparePage(page);
    const { rows: [prepared] } = await db.query("select id from private.offline_preparations where meeting_id=$1", [meeting]);
    await page.close();
    await context.setOffline(true);
    const first = await context.newPage();
    const second = await context.newPage();
    for (const tab of [first, second]) {
      await tab.clock.install();
      await tab.goto("/orar");
      await tab.getByText("Demo lab", { exact: true }).click();
    }
    await Promise.all([first, second].map(tab => tab.getByText("Pornește prezența").click()));
    for (const tab of [first, second]) {
      await expect(tab.locator("output")).toHaveText(/^\d{6}$/);
      await expect(tab.getByText(/^Student /)).toHaveCount(0);
      expect((await qrValue(tab)).split(":")[0]).toBe(prepared.id);
    }
    for (let i = 0; i < 2; i++) {
      const code = await first.locator("output").innerText();
      await first.clock.fastForward(10000);
      await expect(first.locator("output")).not.toHaveText(code);
    }
    await first.reload();
    await expect(first.locator("output")).toHaveText(/^\d{6}$/);
    await first.getByText("Închide sesiunea").click();
    await expect(first.locator("output")).toHaveCount(0);
    await second.reload();
    await expect(second.getByText("Sesiune închisă")).toBeVisible();
    await context.setOffline(false);
    await accounts.student.signIn(second);
    await context.setOffline(true);
    await second.goto("/prezenta/" + prepared.id + "/proiectie");
    await expect(second.getByText("Sesiune indisponibilă")).toBeVisible();
    await expect(second.locator("output")).toHaveCount(0);
    await context.setOffline(false);
  });
});

test("offline projection respects expiry and rejects a backwards clock on recovery", async ({ page, context }) => {
  await setup(async ({ accounts, db, course, group }) => {
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [randomUUID(), course, group]);
    await accounts.instructor.signIn(page);
    await preparePage(page);
    await page.clock.install();
    await context.setOffline(true);
    await page.goto("/orar");
    await page.getByText("Demo lab", { exact: true }).click();
    await page.getByLabel("Durata (minute)").fill("1");
    await page.getByText("Pornește prezența").click();
    await expect(page.locator("output")).toHaveText(/^\d{6}$/);
    const now = await page.evaluate(() => Date.now());
    await page.clock.setSystemTime(now - 40000);
    await page.clock.fastForward(10000);
    await expect(page.locator("output")).toHaveText(/^\d{6}$/);
    await page.reload();
    await expect(page.getByText(/Reconectează-te la internet/)).toBeVisible();
    await expect(page.locator("output")).toHaveCount(0);
    await page.clock.setSystemTime(now + 10000);
    await page.reload();
    await expect(page.locator("output")).toHaveText(/^\d{6}$/);
    await page.clock.fastForward(60000);
    await expect(page.getByText("Sesiune închisă")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Sesiune închisă")).toBeVisible();
    await expect(page.locator("output")).toHaveCount(0);
    await context.setOffline(false);
  });
});

test("online projection keeps the same session through an outage and stops on server closure", async ({ page, context }) => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const { id } = await (await accounts.instructor.api.post("/api/meetings/" + meeting + "/attendance", { data: {} })).json();
    const path = "/api/attendance/" + id;
    expect((await accounts.student.api.get(path + "/offline")).status()).toBe(403);
    const response = await accounts.instructor.api.get(path + "/offline");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    await accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + id);
    await page.getByText("Proiectează QR").click();
    await expect(page.locator("output")).toHaveText(/^\d{6}$/);
    await context.setOffline(true);
    const previous = await page.locator("output").innerText();
    await expect(page.locator("output")).not.toHaveText(previous, { timeout: 15000 });
    const value = await qrValue(page);
    expect(value.split(":")[0]).toBe(id);
    const submit = () => accounts.student.api.post(path + "/check-in", { data: { code: value.split(":")[1] } });
    expect((await submit()).ok()).toBe(true);
    expect((await submit()).ok()).toBe(true);
    expect((await db.query("select * from attendance_records where session_id=$1", [id])).rowCount).toBe(1);
    await accounts.instructor.api.post(path + "/close", { data: {} });
    await context.setOffline(false);
    await expect(page.getByText("Sesiune închisă")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("output")).toHaveCount(0);
    expect((await accounts.instructor.api.get(path + "/offline")).status()).toBe(410);
    await db.query("delete from course_instructors where course_id=$1", [course]);
    expect((await accounts.instructor.api.get(path + "/offline")).status()).toBe(403);
  });
});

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
