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

test("prepared check-ins are deferred and synchronized once at receipt time", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const teacher = accounts.instructor.api;
    const student = accounts.student.api;
    const prepare = async () => (await teacher.post("/api/meetings/" + meeting + "/offline",
      { data: { device: randomUUID() } })).json();
    const lab = await prepare();
    const id = lab.session;
    const { codeAt } = await import("../app/attendance/code");
    const code = codeAt(Buffer.from(lab.key, "base64"), Date.now());
    const data = { code, attemptId: randomUUID() };
    const path = "/api/attendance/" + id;
    const submit = () => student.post(path + "/check-in", { data });
    const results = await Promise.all([submit(), submit()]);
    for (const response of results) expect(await response.json()).toMatchObject({ status: "pending" });
    const { sessions } = await (await student.get("/api/attendance/mine")).json();
    const pending = sessions.find((row: { id: string }) => row.id === id);
    expect(pending.status).toBe("pending");
    const openedAt = Date.parse(lab.serverTime);
    const sync = (session: string, changes: object[] = []) => teacher.post("/api/attendance/" + session + "/sync",
      { data: { openedAt, expiresAt: openedAt + 1800000, closedAt: Date.now(), changes } });
    const other = await prepare();
    const changes = [{ id: randomUUID(), key: lab.roster[0].key, status: "late", reason: "other", note: "Verified", at: Date.now() }];
    const responses = await Promise.all([sync(id, changes), sync(id, changes)]);
    for (const response of responses) expect(response.ok()).toBe(true);
    expect((await sync(other.session)).status()).toBe(409);
    expect((await db.query("select status,checked_in_at from attendance_records where session_id=$1", [id])).rows)
      .toEqual([{ status: "late", checked_in_at: new Date(pending.checked_in_at) }]);
    expect((await db.query("select reason,note from private.attendance_corrections where session_id=$1", [id])).rows)
      .toEqual([{ reason: "other", note: "Verified" }]);
    expect((await db.query("select outcome from private.attendance_attempts where session_id=$1", [id])).rows)
      .toEqual([{ outcome: "accepted" }]);
  });
});

test("direct manual search rejects ambiguous codes and does not register attendance", async ({ page }) => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const prepare = () => accounts.instructor.api.post("/api/meetings/" + meeting + "/offline",
      { data: { device: randomUUID() } });
    const lab = await (await prepare()).json();
    await prepare();
    await db.query("update private.offline_preparations set secret=$2 where meeting_id=$1",
      [meeting, Buffer.from(lab.key, "base64")]);
    const { codeAt } = await import("../app/attendance/code");
    await accounts.student.signIn(page);
    await page.goto("/scaneaza");
    await page.getByLabel("Cod de 6 cifre").fill(codeAt(Buffer.from(lab.key, "base64"), Date.now()));
    await page.getByRole("button", { name: "Confirmă" }).click();
    await expect(page.getByText(/mai multe sesiuni/)).toBeVisible();
    expect((await db.query("select id from attendance_sessions where meeting_id=$1", [meeting])).rowCount).toBe(0);
  });
});

test("offline correction survives reopening and a lost synchronization response", async ({ page, context }) => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    await accounts.instructor.signIn(page);
    await preparePage(page);
    await context.setOffline(true);
    await page.goto("/orar");
    await page.getByText("Demo lab", { exact: true }).click();
    await page.getByText("Pornește prezența").click();
    await expect(page.locator("output")).toHaveText(/^\d{6}$/);
    await page.getByText("Înapoi la orar").click();
    await page.getByText("Demo lab", { exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Prezență" })).toBeVisible();
    await page.getByRole("combobox", { name: "Prezență" }).selectOption("present");
    await page.getByRole("combobox", { name: "Motiv" }).selectOption("other");
    await page.getByLabel("Note").fill("Confirmed");
    await page.getByText("Salvează").click();
    await expect(page.getByText(/Confirmed/)).toBeVisible();
    await expect(page.getByText(/1 modificare/)).toBeVisible();
    await page.reload();
    await page.getByText("Demo lab", { exact: true }).click();
    await expect(page.getByText(/Confirmed/)).toBeVisible();
    await page.route("**/attendance/*/sync", async route => {
      await route.fetch();
      await route.abort();
    }, { times: 1 });
    await context.setOffline(false);
    await expect.poll(async () => (await db.query(
      "select note from private.attendance_corrections c join attendance_sessions s on s.id=c.session_id where s.meeting_id=$1",
      [meeting])).rows).toEqual([{ note: "Confirmed" }]);
    await page.goto("/orar");
    await expect.poll(() => page.evaluate(() => new Promise<number>(resolve => {
      const request = indexedDB.open("eprezent");
      request.onsuccess = () => {
        const count = request.result.transaction("queue").objectStore("queue").count();
        count.onsuccess = () => resolve(count.result);
      };
    }))).toBe(0);
    await expect(page.getByText(/1 modificare/)).toHaveCount(0);
  });
});

test("review of pending scans is restricted and manual recovery preserves its reason", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const teacher = accounts.instructor.api;
    const student = accounts.student.api;
    const lab = await (await teacher.post("/api/meetings/" + meeting + "/offline",
      { data: { device: randomUUID() } })).json();
    const path = "/api/attendance/" + meeting + "/fallback";
    const { codeAt } = await import("../app/attendance/code");
    const code = codeAt(Buffer.from(lab.key, "base64"), Date.now());
    const check = "/api/attendance/" + lab.session + "/check-in";
    expect((await student.post(check, { data: { code } })).status()).toBe(202);
    expect((await student.get(path)).status()).toBe(403);
    const { attempts } = await (await teacher.get(path)).json();
    expect(attempts).toHaveLength(1);
    const data = { ...attempts[0], reason: "other", status: "present" };
    expect((await teacher.post(path, { data })).status()).toBe(400);
    expect((await teacher.post(path, { data: { ...data, note: "Reviewed" } })).status()).toBe(200);
    expect((await db.query("select reason,note from private.attendance_corrections where session_id=$1", [lab.session])).rows)
      .toEqual([{ reason: "other", note: "Reviewed" }]);
    expect((await (await student.get("/api/attendance/mine")).json()).sessions[0].status).toBe("present");
  });
});

test("prepared scans respect membership, retry limits and the original closing boundary", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const teacher = accounts.instructor.api;
    const student = accounts.student.api;
    const lab = await (await teacher.post("/api/meetings/" + meeting + "/offline",
      { data: { device: randomUUID() } })).json();
    const path = "/api/attendance/" + lab.session;
    const { codeAt, classifyCode } = await import("../app/attendance/code");
    const key = Buffer.from(lab.key, "base64");
    const code = codeAt(key, Date.now());
    const submit = (value: string, attemptId = randomUUID()) => student.post(path + "/check-in", { data: { code: value, attemptId } });
    await db.query("delete from enrollments where group_id=$1 and student_id=$2", [group, accounts.student.id]);
    expect((await submit(code)).status()).toBe(403);
    await db.query("insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)", [course, group, accounts.student.id]);
    const invalid = ["000000", "111111", "222222"].find(c => classifyCode(key,c,Date.now()) === "invalid")!;
    const attempt = randomUUID();
    for (let i = 0; i < 6; i++) expect((await submit(invalid, attempt)).status()).toBe(400);
    expect((await submit(code)).status()).toBe(202);
    const { sessions } = await (await student.get("/api/attendance/mine")).json();
    const closedAt = Date.parse(sessions[0].checked_in_at);
    const openedAt = Date.parse(lab.serverTime);
    const data = { openedAt, expiresAt: openedAt + 1800000, closedAt, changes: [] };
    expect((await student.post(path + "/sync", { data })).status()).toBe(403);
    expect((await teacher.post(path + "/sync", { data })).status()).toBe(200);
    expect((await (await student.get("/api/attendance/mine")).json()).sessions[0].status).toBe("rejected");
    expect((await db.query("select outcome from private.attendance_attempts where session_id=$1 order by received_at", [lab.session])).rows)
      .toEqual([{ outcome: "invalid_code" }, { outcome: "session_closed" }]);
    expect((await db.query("select * from attendance_records where session_id=$1", [lab.session])).rowCount).toBe(0);
  });
});

test("the direct scanner rejects unrelated QR content and stops its camera on exit", async ({ page }) => {
  await setup(async ({ accounts }) => {
    await accounts.student.signIn(page);
    await page.goto("/scaneaza");
    const QRCode = await import("qrcode");
    const src = await QRCode.toDataURL("https://example.com/product", { width: 640 });
    await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 640;
      const ctx = canvas.getContext("2d")!;
      navigator.mediaDevices.getUserMedia = async () => {
        const stream = canvas.captureStream(10);
        window.setInterval(() => ctx.drawImage(image, 0, 0), 100);
        return stream;
      };
    }, src);
    await page.getByText("Scanează QR").click();
    await expect(page.getByText(/Cod QR invalid/)).toBeVisible();
    await expect(page.getByLabel("Cod de 6 cifre")).toBeEnabled();
    await page.getByText("Scanează QR").click();
    await page.getByText("Înapoi la orar").click();
    await expect(page).toHaveURL(/\/orar#sesiuni-active$/);
    await expect(page.getByText("Nu ai sesiuni active.")).toBeVisible();
  });
});

test("an interrupted online session recovers only for its instructor after the local day changes", async ({ page, context }) => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const { id } = await (await accounts.instructor.api.post("/api/meetings/" + meeting + "/attendance", { data: {} })).json();
    await accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + id);
    await page.getByText("Proiectează QR").click();
    await expect(page.locator("output")).toHaveText(/^\d{6}$/);
    await context.setOffline(true);
    await page.goto("/orar");
    await page.getByText("Demo lab", { exact: true }).click();
    await page.getByRole("combobox", { name: "Prezență" }).selectOption("late");
    await page.getByRole("combobox", { name: "Motiv" }).selectOption("no_phone");
    await page.getByText("Salvează").click();
    await expect(page.getByText(/Student fără telefon/).filter({ visible: true }).last()).toBeVisible();
    await expect(page.getByText(/Neînregistrat → Întârziat/)).toBeVisible();
    await page.close();
    await context.setOffline(false);
    const reopened = await context.newPage();
    await accounts.student.signIn(reopened);
    await reopened.goto("/orar");
    await expect(reopened.getByText(/modificare în așteptare/)).toHaveCount(0);
    expect((await db.query("select * from private.attendance_corrections where session_id=$1", [id])).rowCount).toBe(0);
    await accounts.instructor.signIn(reopened);
    await reopened.clock.setFixedTime(new Date(Date.now() + 86400000));
    await reopened.goto("/orar");
    await expect.poll(async () => (await db.query("select status,reason from private.attendance_corrections where session_id=$1", [id])).rows)
      .toEqual([{ status: "late", reason: "no_phone" }]);
  });
});

test("the original receipt determines the late boundary and expiry even after class", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const { codeAt } = await import("../app/attendance/code");
    for (const offset of [600000, 600001, 1800000]) {
      const meeting = randomUUID();
      await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
      const teacher = accounts.instructor.api;
      const lab = await (await teacher.post("/api/meetings/" + meeting + "/offline",
        { data: { device: randomUUID() } })).json();
      const path = "/api/attendance/" + lab.session;
      const code = codeAt(Buffer.from(lab.key, "base64"), Date.now());
      const response = await accounts.student.api.post(path + "/check-in", { data: { code } });
      expect(response.status()).toBe(202);
      const received = Date.parse((await response.json()).checked_in_at);
      const openedAt = received - offset;
      await db.query("update meetings set starts_at=$2 where id=$1", [meeting, new Date(openedAt)]);
      const result = await teacher.post(path + "/sync", { data: { openedAt, expiresAt: openedAt + 1800000, changes: [] } });
      expect(result.status()).toBe(200);
      const records = await db.query("select status from attendance_records where session_id=$1", [lab.session]);
      expect(records.rows).toEqual(offset === 1800000 ? [] : [{ status: offset === 600000 ? "present" : "late" }]);
    }
  });
});

test("manual entry finds a prepared lab and the timetable updates after synchronization", async ({ page }) => {
  await setup(async ({ accounts, db, course, group }) => {
    const meeting = randomUUID();
    await db.query("insert into meetings values ($1,$2,$3,$1,now())", [meeting, course, group]);
    const teacher = accounts.instructor.api;
    const lab = await (await teacher.post("/api/meetings/" + meeting + "/offline",
      { data: { device: randomUUID() } })).json();
    const { codeAt } = await import("../app/attendance/code");
    await accounts.student.signIn(page);
    await page.goto("/orar");
    await page.getByRole("link", { name: "Scanează QR" }).click();
    await page.getByLabel("Cod de 6 cifre").fill(codeAt(Buffer.from(lab.key, "base64"), Date.now()));
    await page.getByRole("button", { name: "Confirmă" }).click();
    await expect(page).toHaveURL(/\/orar#sesiuni-active$/);
    const panel = page.getByRole("region", { name: "Sesiuni active" });
    await expect(panel).toContainText("Demo lab · 31/1");
    await expect(panel).toContainText("În curs de validare");
    const openedAt = Date.parse(lab.serverTime);
    const result = await teacher.post("/api/attendance/" + lab.session + "/sync",
      { data: { openedAt, expiresAt: openedAt + 1800000, changes: [] } });
    expect(result.ok()).toBe(true);
    await expect(panel).toContainText("Prezență înregistrată", { timeout: 8000 });
  });
});
