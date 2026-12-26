import { networkPseudonyms } from "../app/attendance/network";
import { evaluateBrowserSignals, evaluateNetworkSignals, explainStaleCode } from "../app/attendance/signals";
import { spawnSync } from "node:child_process";
import { expect, test, type APIResponse } from "@playwright/test";
import { createHmac, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { setup } from "./fixtures/course";

test.skip(Boolean(process.env.SMOKE_BASE_URL), "Local PostgreSQL required");
type Course = Parameters<Parameters<typeof setup>[0]>[0];

async function fixture({ db, course, group, accounts }: Course) {
  const id = randomUUID();
  await db.query(
    "insert into meetings(id,course_id,group_id,series_id,starts_at) values ($1,$2,$3,$1,now()-interval '11 minutes')",
    [id, course, group],
  );
  const start = "/api/meetings/" + id + "/attendance";
  const teacher = accounts.instructor.api;
  const student = accounts.student.api;
  const open = (minutes = 30) => teacher.post(start, { data: { minutes } });
  return { start, teacher, student, open };
}

async function active(c: Course) {
  const f = await fixture(c);
  const response = await f.open(25);
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  const path = "/api/attendance/" + id;
  const { code } = await (await f.teacher.get(path + "/code")).json();
  const submit = (value = code) => f.student.post(path + "/check-in", { data: { code: value } });
  return { ...f, id, path, code, submit };
}

test("restrict opening and reject invalid durations", async ({ request }) => {
  await setup(async (c) => {
    const { open, start, student } = await fixture(c);
    const foreign = await c.accounts.instructor.api.post(start, {
      data: { minutes: 30 },
      headers: { Origin: "https://other.invalid" },
    });
    expect(foreign.status()).toBe(403);
    expect((await request.post(start, { data: { minutes: 30 } })).status()).toBe(401);
    expect((await student.post(start, { data: { minutes: 30 } })).status()).toBe(403);
    for (const n of [0, -5, 1.5]) expect((await open(n)).status()).toBe(400);
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await open()).status()).toBe(403);
  });
});

test("parallel opens return one active session", async () => {
  await setup(async (c) => {
    const { open } = await fixture(c);
    const results = await Promise.all([open(), open()]);
    expect(results.map((r) => r.status()).sort()).toEqual([200, 201]);
    expect((await results[0].json()).id).toBe((await results[1].json()).id);
  });
});

test("custom duration, concurrent retries, late status and closed session", async () => {
  await setup(async (c) => {
    const { teacher, student, path, id, submit, code } = await active(c);
    expect(code).toMatch(/^\d{6}$/);
    for (const suffix of ["", "/code", "/roster"])
      expect((await student.get(path + suffix)).status()).toBe(403);
    expect((await student.post(path + "/close", { data: {} })).status()).toBe(403);
    const info = await (await teacher.get(path)).json();
    expect(Date.parse(info.expires_at) - Date.parse(info.opened_at)).toBe(1500000);
    expect(info).not.toHaveProperty("secret");
    const results = await Promise.all(Array.from({ length: 10 }, () => submit()));
    expect(results.filter((r) => r.status() === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status() === 200)).toHaveLength(9);
    expect(
      (await c.db.query("select status from attendance_records where session_id=$1", [id])).rows,
    ).toEqual([{ status: "late" }]);
    expect((await teacher.post(path + "/close", { data: {} })).ok()).toBe(true);
    expect((await teacher.get(path + "/code")).status()).toBe(410);
    expect((await submit()).status()).toBe(200);
  });
});

test("unregistered account and direct writes are blocked", async () => {
  await setup(
    async (c) => {
      const { id, submit } = await active(c);
      expect((await submit()).status()).toBe(403);
      const { error } = await c.accounts.student.data
        .from("attendance_records")
        .insert({ session_id: id, student_id: c.accounts.student.id, status: "present" });
      expect(error).toBeTruthy();
    },
    { enrollStudent: false },
  );
});

test("expiration and manual close stop new check-ins", async () => {
  await setup(async (c) => {
    const f = await active(c);
    await c.db.query(
      "update attendance_sessions set opened_at=opened_at-interval '1 hour',expires_at=expires_at-interval '1 hour' where id=$1",
      [f.id],
    );
    expect((await f.submit()).status()).toBe(410);
    const g = await active(c);
    await g.teacher.post(g.path + "/close", { data: {} });
    expect((await g.submit()).status()).toBe(410);
  });
});

test("teacher projects code and student confirms attendance on mobile", async ({ page, browser }) => {
  await setup(async (c) => {
    await fixture(c);
    await c.accounts.instructor.signIn(page);
    await page.goto("/orar");
    await page.getByText("Demo lab", { exact: true }).click();
    await page.getByText("31/1", { exact: true }).click();
    await expect(page.getByLabel("Durata (minute)")).toHaveValue("30");
    await page.getByText("Pornește prezența").click();
    await page.getByText("Proiectează QR").click();
    await expect(page.getByRole("img", { name: "Cod QR" })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.getByText(/Actualizare în/)).toBeInViewport();
    const mobile = await browser.newPage({ viewport: { width: 375, height: 720 } });
    try {
      await c.accounts.student.signIn(mobile);
      await mobile.goto("/orar");
      await mobile.getByText("Demo lab", { exact: true }).click();
      await mobile.getByText("31/1", { exact: true }).click();
      await mobile.getByText("Înregistrează prezența").click();
      await mobile.getByLabel("Cod de 6 cifre").fill(await page.locator("output").innerText());
      await mobile.getByRole("button", { name: "Confirmă" }).click();
      await expect(mobile.getByText(/Prezență înregistrată/)).toBeVisible();
    } finally {
      await mobile.close();
    }
  });
});

test("reject wrong session, ignore student clock, throttle guesses", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const g = await active(c);
    expect((await g.submit(f.code)).status()).toBe(400);
    for (let i = 0; i < 5; i++) await g.submit(f.code);
    expect((await g.submit(f.code)).status()).toBe(429);
    const result = await f.student.post(f.path + "/check-in", {
      data: { code: f.code, time: Date.now() - 40000 },
    });
    expect(result.status()).toBe(201);
    expect((await result.json()).status).toBe("late");
  });
});

test("race between closing and checking in has a consistent order", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const [result, closed] = await Promise.all([f.submit(), f.teacher.post(f.path + "/close", { data: {} })]);
    expect(closed.ok()).toBe(true);
    expect([201, 410]).toContain(result.status());
    const rows = await c.db.query(
      "select checked_in_at <= closed_at as ordered from attendance_records r join attendance_sessions s on s.id=r.session_id where s.id=$1",
      [f.id],
    );
    expect(rows.rows).toEqual(result.status() === 201 ? [{ ordered: true }] : []);
    expect((await journal(c, f.id)).map(r => r.outcome)).toEqual([
      result.status() === 201 ? "accepted" : "session_closed",
    ]);
  });
});

if (process.env.RUN_ATTENDANCE_LOAD === "1") {
  test("k6 sends 200 requests in ten seconds and persists exactly one record", async () => {
    await setup(async (c) => {
      const f = await active(c);
      const run = spawnSync("k6", ["run", "--quiet", "tests/load/attendance.js"], {
        stdio: "inherit",
        env: {
          NODE_ENV: "test",
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          K6_NO_USAGE_REPORT: "true",
          ENDPOINT: f.path + "/check-in",
          STUDENT_COOKIE: c.accounts.student.cookie,
          ATTENDANCE_CODE: f.code,
        },
      });
      expect(run.status).toBe(0);
      expect(
        (await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount,
      ).toBe(1);
    });
  });
}

test("camera reads the real projection, roster updates and closed results survive reload", async ({
  page,
  browser,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await c.db.query(
      "insert into roster_entries(course_id,group_id,matriculation_number,full_name,email,student_id) values ($1,$2,'A','Demo Student',$3,$4),($1,$2,'B','Pending Student','pending@ulbsibiu.ro',null)",
      [c.course, c.group, c.accounts.student.email, c.accounts.student.id],
    );
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id + "/proiectie");
    await expect(page.getByText("Demo Student")).toHaveCount(0);
    const mobile = await browser.newPage({ viewport: { width: 375, height: 720 } });
    try {
      await c.accounts.student.signIn(mobile);
      await mobile.clock.setFixedTime(new Date(Date.now() - 40_000));
      await mobile.goto("/scaneaza?session=" + f.id);
      const src = await page.getByRole("img", { name: "Cod QR" }).getAttribute("src");
      await mobile.evaluate(async (url) => {
        const img = new Image();
        img.src = url!;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 640;
        navigator.mediaDevices.getUserMedia = async () => {
          const stream = canvas.captureStream(10);
          setInterval(() => canvas.getContext("2d")!.drawImage(img, 0, 0), 100);
          return stream;
        };
      }, src);
      await mobile.getByText("Scanează QR").click();
      await expect(mobile.getByText(/Prezență înregistrată cu întârziere/)).toBeVisible();
      await page.goto("/prezenta/" + f.id);
      await expect(page.getByText("1 / 2 prezenți")).toBeVisible();
      await expect(page.getByText("Pending Student")).toBeVisible();
      await page.getByText("Închide sesiunea").click();
      await expect(page.getByText(/Sesiune închisă/)).toBeVisible();
      await page.reload();
      await expect(page.getByText("1 / 2 prezenți")).toBeVisible();
    } finally {
      await mobile.close();
    }
  });
});

test("the API validates neighboring windows and rejects two generations away", async () => {
  await setup(async (c) => {
    const { codeAt } = await import("../app/attendance/code");
    for (const offset of [-1, 1]) {
      const f = await active(c);
      const {
        rows: [{ secret }],
      } = await c.db.query("select secret from attendance_sessions where id=$1", [f.id]);
      if (Date.now() % 10000 > 8000) await new Promise((resolve) => setTimeout(resolve, 2100));
      const now = Date.now();
      for (const delta of [-2, 2]) {
        expect((await f.submit(codeAt(secret, now + delta * 10000))).status()).toBe(400);
      }
      expect((await f.submit(codeAt(secret, now + offset * 10000))).status()).toBe(201);
    }
  });
});

test("camera denial leaves manual entry available", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    await c.accounts.student.signIn(page);
    await page.goto("/scaneaza?session=" + f.id);
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new Error("Denied");
      };
    });
    await page.getByText("Scanează QR").click();
    await expect(page.getByText(/Camera nu este disponibilă/)).toBeVisible();
    await expect(page.getByLabel("Cod de 6 cifre")).toBeEnabled();
  });
});

test("students cannot read secrets or classmates' attendance and revoked teachers lose access", async () => {
  await setup(async (c) => {
    const f = await active(c);
    for (const who of [c.accounts.student, c.accounts.instructor]) {
      const { error } = await who.data.from("attendance_sessions").select("secret").eq("id", f.id);
      expect(error?.code).toBe("42501");
    }
    const { error } = await c.accounts.student.data.from("attendance_records").select("*");
    expect(error?.code).toBe("42501");
    for (const who of [c.accounts.admin, c.accounts.secretariat]) {
      expect((await who.api.get(f.path + "/roster")).status()).toBe(403);
      expect((await who.api.post(f.path + "/check-in", { data: { code: f.code } })).status()).toBe(403);
    }
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await f.teacher.get(f.path + "/code")).status()).toBe(403);
    expect((await f.teacher.get(f.path + "/roster")).status()).toBe(403);
  });
});

test("reopening an expired meeting starts a separate session with the default duration", async () => {
  await setup(async (c) => {
    const f = await active(c);
    await c.db.query(
      "update attendance_sessions set opened_at=opened_at-interval '1 hour',expires_at=expires_at-interval '1 hour' where id=$1",
      [f.id],
    );
    const opened = await f.teacher.post(f.start, { data: {} });
    expect(opened.status()).toBe(201);
    const { id } = await opened.json();
    expect(id).not.toBe(f.id);
    const info = await (await f.teacher.get("/api/attendance/" + id)).json();
    expect(Date.parse(info.expires_at) - Date.parse(info.opened_at)).toBe(1800000);
    expect((await f.teacher.get(f.path + "/code")).status()).toBe(410);
  });
});

test("the API stores on-time attendance and rejects malformed codes", async () => {
  await setup(async (c) => {
    const f = await active(c);
    await c.db.query("update meetings set starts_at=now() where course_id=$1", [c.course]);
    for (const bad of ["", "12345", "abcdef", "0000000", 123456, null]) {
      expect((await f.submit(bad)).status()).toBe(400);
    }
    const result = await f.submit();
    expect(result.status()).toBe(201);
    expect((await result.json()).status).toBe("present");
  });
});

test("student discovers a new session without selecting a course and sees closure automatically", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await fixture(c);
    await page.setViewportSize({ width: 375, height: 720 });
    await c.accounts.student.signIn(page);
    await page.goto("/orar");
    const scan = page.getByRole("navigation").getByRole("link", { name: "Scanare" });
    await expect(scan).toBeInViewport();
    await expect(page.getByRole("link", { name: "Lista studenților" })).toHaveCount(0);
    await scan.click();
    await expect(page).toHaveURL(/\/orar#sesiuni-active$/);
    await expect(page.getByText("Nu ai sesiuni active.")).toBeVisible();
    const { id } = await (await f.open()).json();
    const panel = page.getByRole("region", { name: "Sesiuni active" });
    await expect(panel.getByText("Demo lab · 31/1")).toBeVisible({ timeout: 8000 });
    await expect(panel.getByRole("link")).toHaveAttribute("href", "/scaneaza?session=" + id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();
    const navTop = await page.getByRole("navigation").evaluate(el => el.getBoundingClientRect().top);
    expect(await footer.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(navTop);
    await f.teacher.post("/api/attendance/" + id + "/close", { data: {} });
    await expect(page.getByText("Nu ai sesiuni active.")).toBeVisible({ timeout: 8000 });
  });
});

test("student sees saved attendance in the timetable and an explicit duplicate message on retry", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await c.accounts.student.signIn(page);
    await page.goto("/orar");
    await page.getByText("Demo lab", { exact: true }).click();
    await page.getByText("31/1", { exact: true }).click();
    const meetings = page.getByRole("region", { name: "Întâlniri" });
    await expect(meetings.getByRole("link")).toBeVisible();
    expect((await f.submit()).status()).toBe(201);
    await expect(meetings.getByText(/Prezent cu întârziere/)).toBeVisible({ timeout: 8000 });
    await expect(page.getByText("Înregistrează prezența")).toHaveCount(0);
    await page.goto("/scaneaza?session=" + f.id);
    await page.getByLabel("Cod de 6 cifre").fill(f.code);
    await page.getByRole("button", { name: "Confirmă" }).click();
    await expect(page.getByRole("status")).toContainText("Prezență deja înregistrată");
    await f.teacher.post(f.path + "/close", { data: {} });
    await page.goto("/orar");
    await page.getByText("Demo lab", { exact: true }).click();
    await page.getByText("31/1", { exact: true }).click();
    await expect(meetings.getByText(/Prezent cu întârziere/)).toBeVisible();
  });
});

test("student overview excludes unrelated groups and rejects other roles", async ({ request }) => {
  await setup(
    async (c) => {
      await active(c);
      const path = "/api/attendance/mine";
      expect((await request.get(path)).status()).toBe(401);
      expect((await c.accounts.instructor.api.get(path)).status()).toBe(403);
      const response = await c.accounts.student.api.get(path);
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual({ sessions: [] });
    },
    { enrollStudent: false },
  );
});

test("history groups attendance by subject and counts a reopened meeting once", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    expect((await f.submit()).status()).toBe(201);
    await f.teacher.post(f.path + "/close", { data: {} });
    const { id } = await (await f.open()).json();
    const path = "/api/attendance/" + id;
    const { code } = await (await f.teacher.get(path + "/code")).json();
    expect((await f.student.post(path + "/check-in", { data: { code } })).status()).toBe(201);

    const other = await active(c);
    await c.db.query(
      "update meetings set starts_at=now() where id=(select meeting_id from attendance_sessions where id=$1)",
      [other.id],
    );
    expect((await other.submit()).status()).toBe(201);
    await c.db.query("insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)", [
      c.otherCourse,
      c.otherGroup,
      c.accounts.student.id,
    ]);
    await page.setViewportSize({ width: 375, height: 720 });
    await c.accounts.student.signIn(page);
    await page.goto("/orar");
    const history = page.getByRole("region", { name: "Istoricul prezențelor" });
    const lab = history.locator("details").filter({ hasText: "Demo lab" });
    await expect(lab.locator("summary")).toContainText("2 prezențe");
    await expect(history.locator("summary").filter({ hasText: "Other lab" })).toContainText("0 prezențe");
    await lab.locator("summary").click();
    await expect(lab.getByRole("listitem")).toHaveCount(2);
    await expect(lab.getByRole("listitem").first()).toContainText("Prezent ·");
    await expect(lab.getByRole("listitem").last()).toContainText("Prezent cu întârziere");
    await expect(lab.getByRole("listitem").last()).toContainText("31/1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test("history updates after check-in and keeps the entry after closure", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    await c.accounts.student.signIn(page);
    await page.goto("/orar");
    const history = page.getByRole("region", { name: "Istoricul prezențelor" });
    await expect(history.locator("summary")).toContainText("0 prezențe");
    expect((await f.submit()).status()).toBe(201);
    await expect(history.locator("summary")).toContainText("1 prezență", { timeout: 8000 });
    await f.teacher.post(f.path + "/close", { data: {} });
    await page.reload();
    await history.locator("summary").click({ timeout: 5000 });
    await expect(history.getByRole("listitem")).toContainText("Prezent cu întârziere");
  });
});

async function journal(c: Course, id: string) {
  return (await c.db.query(
    `select outcome, code_classification, matched_window, received_at
     from private.attendance_attempts where session_id=$1 and student_id=$2 order by received_at, id`,
    [id, c.accounts.student.id],
  )).rows;
}

test("journal records classified code attempts and caps concurrent throttling per limit window", async () => {
  await setup(async (c) => {
    const { codeAt, rotation, classifyCode } = await import("../app/attendance/code");
    const f = await active(c);
    const { rows: [{ secret }] } = await c.db.query(
      "select secret from attendance_sessions where id=$1", [f.id],
    );
    // Choose a window with enough time left to submit the stale code.
    if (Date.now() % rotation > 7000) await new Promise(resolve => setTimeout(resolve, 3100));
    const time = Date.now();
    const stale = codeAt(secret, time - 2 * rotation);
    expect(classifyCode(secret, stale, time)).toBe("stale");
    const rejected = await f.submit(stale);
    expect(rejected.status()).toBe(400);
    expect(await rejected.json()).toEqual({ error: "Invalid input" });
    const nearby = [-3, -2, -1, 0, 1, 2, 3].map(offset => codeAt(secret, time + offset * rotation));
    const wrong = ["000000", "111111", "222222", "333333", "444444", "555555", "666666", "777777"]
      .find(code => !nearby.includes(code))!;
    for (let i = 0; i < 4; i++) expect((await f.submit(wrong)).status()).toBe(400);
    const burst = await Promise.all(Array.from({ length: 10 }, () => f.submit(wrong)));
    for (const response of burst) {
      expect(response.status()).toBe(429);
      expect(await response.json()).toEqual({ error: "Too many attempts" });
    }
    const rows = await journal(c, f.id);
    expect(rows.map(r => [r.outcome, r.code_classification, r.matched_window])).toEqual([
      ["stale_code", "stale", String(Math.floor(time / rotation) - 2)],
      ...Array(4).fill(["invalid_code", "invalid", null]),
      ["rate_limited", null, null],
    ]);
    expect(rows.map(r => explainStaleCode(r.outcome))).toEqual([
      expect.objectContaining({ observation: expect.stringContaining("două rotații") }),
      null, null, null, null, null,
    ]);
    // Simulate elapsed time for both the limiter and its journal entries.
    await c.db.query(
      "update private.attendance_attempts set received_at=received_at-interval '61 seconds' where session_id=$1",
      [f.id],
    );
    await c.db.query(
      "update private.attendance_limits set window_start=window_start-interval '61 seconds' where session_id=$1",
      [f.id],
    );
    for (let i = 0; i < 5; i++) expect((await f.submit(wrong)).status()).toBe(400);
    expect((await f.submit(wrong)).status()).toBe(429);
    expect((await journal(c, f.id)).filter(r => r.outcome === "rate_limited")).toHaveLength(2);
    expect((await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount).toBe(0);
  });
});

test("accepted journal generations agree with the code and duplicate requests keep the original response", async () => {
  await setup(async (c) => {
    const { codeAt, rotation } = await import("../app/attendance/code");
    for (const [offset, classification] of [[-1, "previous"], [0, "current"], [1, "next"]] as const) {
      const f = await active(c);
      const { rows: [{ secret }] } = await c.db.query(
        "select secret from attendance_sessions where id=$1", [f.id],
      );
      if (Date.now() % rotation > 7000) await new Promise(resolve => setTimeout(resolve, 3100));
      const time = Date.now();
      const code = codeAt(secret, time + offset * rotation);
      const responses = await Promise.all(Array.from({ length: 8 }, () => f.submit(code)));
      expect(responses.filter(r => r.status() === 201)).toHaveLength(1);
      expect(responses.filter(r => r.status() === 200)).toHaveLength(7);
      const original = await responses.find(r => r.status() === 201)!.json();
      for (const response of responses.filter(r => r.status() === 200)) expect(await response.json()).toEqual(original);
      const rows = await journal(c, f.id);
      expect(rows.map(r => explainStaleCode(r.outcome))).toEqual([null, null]);
      expect(rows).toEqual([
        { outcome: "accepted", code_classification: classification,
          matched_window: String(Math.floor(time / rotation) + offset),
          received_at: new Date(original.checked_in_at) },
        { outcome: "duplicate", code_classification: null, matched_window: null, received_at: expect.any(Date) },
      ]);
      await f.teacher.post(f.path + "/close", { data: {} });
      expect(await (await f.submit(code)).json()).toEqual(original);
      expect(await journal(c, f.id)).toHaveLength(2);
      await c.db.query(
        "update private.attendance_attempts set received_at=clock_timestamp()-interval '61 seconds' where session_id=$1 and outcome='duplicate'",
        [f.id],
      );
      expect(await (await f.submit(code)).json()).toEqual(original);
      expect((await journal(c, f.id)).filter(r => r.outcome === "duplicate")).toHaveLength(2);
    }
  });
});

test("journal distinguishes closure from expiry and bounds repeated closed-session requests", async () => {
  await setup(async (c) => {
    for (const kind of ["session_closed", "session_expired", "stored_expiry"]) {
      const f = await active(c);
      if (kind === "session_closed") {
        await f.teacher.post(f.path + "/close", { data: {} });
      } else {
        await c.db.query(
          "update attendance_sessions set opened_at=opened_at-interval '1 hour',expires_at=expires_at-interval '1 hour' where id=$1",
          [f.id],
        );
        if (kind === "stored_expiry") await f.teacher.post(f.path + "/close", { data: {} });
      }
      const responses = await Promise.all(Array.from({ length: 8 }, () => f.submit()));
      for (const response of responses) {
        expect(response.status()).toBe(410);
        expect(await response.json()).toEqual({ error: "Session closed" });
      }
      const outcome = kind === "stored_expiry" ? "session_expired" : kind;
      expect(await journal(c, f.id)).toEqual([
        { outcome, code_classification: null, matched_window: null, received_at: expect.any(Date) },
      ]);
      await c.db.query(
        "update private.attendance_attempts set received_at=clock_timestamp()-interval '61 seconds' where session_id=$1",
        [f.id],
      );
      expect((await f.submit()).status()).toBe(410);
      expect(await journal(c, f.id)).toHaveLength(2);
      expect((await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount).toBe(0);
    }
  });
});

test("unauthorized and malformed check-ins leave no journal entries or rate limit rows", async ({ request }) => {
  await setup(async (c) => {
    const f = await active(c);
    const endpoint = f.path + "/check-in";
    expect((await request.post(endpoint, { data: { code: f.code } })).status()).toBe(401);
    expect((await f.teacher.post(endpoint, { data: { code: f.code } })).status()).toBe(403);
    expect((await f.student.post(endpoint, {
      data: { code: f.code }, headers: { Origin: "https://other.invalid" },
    })).status()).toBe(403);
    expect((await f.submit("bad")).status()).toBe(400);
    expect((await f.student.post("/api/attendance/" + randomUUID() + "/check-in", { data: { code: f.code } })).status()).toBe(403);
    await c.db.query("delete from enrollments where group_id=$1", [c.group]);
    expect((await f.submit()).status()).toBe(403);
    expect(await journal(c, f.id)).toEqual([]);
    expect((await c.db.query("select 1 from private.attendance_limits where session_id=$1", [f.id])).rowCount).toBe(0);
  });
});

test("journal failure rolls back the accepted attendance and rate limit transaction", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const name = "test_attempt_failure_" + randomUUID().replaceAll("-", "");
    // Restrict the fault to this synthetic session so parallel tests remain independent.
    await c.db.query(`alter table private.attendance_attempts add constraint ${name}
      check (session_id <> '${f.id}'::uuid) not valid`);
    try {
      const result = await f.submit();
      expect(result.status()).toBe(503);
      expect(await result.json()).toEqual({ error: "Attendance unavailable" });
      expect(await journal(c, f.id)).toEqual([]);
      expect((await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount).toBe(0);
      expect((await c.db.query("select 1 from private.attendance_limits where session_id=$1", [f.id])).rowCount).toBe(0);
    } finally {
      await c.db.query(`alter table private.attendance_attempts drop constraint ${name}`);
    }
    const { code } = await (await f.teacher.get(f.path + "/code")).json();
    expect((await f.submit(code)).status()).toBe(201);
    expect((await journal(c, f.id)).map(r => r.outcome)).toEqual(["accepted"]);
  });
});

test("failed journal inserts preserve a student's previous attempts and rate limit", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const ids = [f.id, c.accounts.student.id];
    await c.db.query(
      "insert into private.attendance_limits values ($1,$2,clock_timestamp(),2)", ids,
    );
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification)
       select $1,$2,'invalid_code','invalid' from generate_series(1,2)`, ids,
    );
    const recorded = await journal(c, f.id);
    const limiter = () => c.db.query(
      "select * from private.attendance_limits where session_id=$1 and student_id=$2", ids,
    );
    const name = "test_attempt_failure_" + randomUUID().replaceAll("-", "");
    await c.db.query(`alter table private.attendance_attempts add constraint ${name}
      check (session_id <> '${f.id}'::uuid) not valid`);
    try {
      const before = (await limiter()).rows;
      const accepted = await f.submit();
      expect(accepted.status()).toBe(503);
      expect(await accepted.json()).toEqual({ error: "Attendance unavailable" });
      expect((await limiter()).rows).toEqual(before);
      expect(await journal(c, f.id)).toEqual(recorded);
      expect((await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount).toBe(0);

      await c.db.query(
        "update private.attendance_limits set attempts=5 where session_id=$1 and student_id=$2", ids,
      );
      const beforeThrottle = (await limiter()).rows;
      const throttled = await f.submit();
      expect(throttled.status()).toBe(503);
      expect(await throttled.json()).toEqual({ error: "Attendance unavailable" });
      expect((await limiter()).rows).toEqual(beforeThrottle);
      expect(await journal(c, f.id)).toEqual(recorded);
    } finally {
      await c.db.query(`alter table private.attendance_attempts drop constraint ${name}`);
    }

    expect((await f.submit()).status()).toBe(429);
    expect((await journal(c, f.id)).map(row => row.outcome)).toEqual([
      "invalid_code", "invalid_code", "rate_limited",
    ]);
    expect((await limiter()).rows[0].attempts).toBe(6);
    expect((await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount).toBe(0);
  });
});

test("check-in retries remain compatible with attendance records created before the journal", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const { rows: [original] } = await c.db.query(
      `insert into attendance_records(session_id,student_id,checked_in_at,status)
       values ($1,$2,clock_timestamp()-interval '2 minutes','present')
       returning status,checked_in_at`,
      [f.id, c.accounts.student.id],
    );
    expect(await journal(c, f.id)).toEqual([]);
    const expected = { status: original.status, checked_in_at: original.checked_in_at.toISOString() };
    for (const response of await Promise.all(Array.from({ length: 6 }, () => f.submit()))) {
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual(expected);
    }
    await f.teacher.post(f.path + "/close", { data: {} });
    const retry = await f.submit();
    expect(retry.status()).toBe(200);
    expect(await retry.json()).toEqual(expected);
    expect(await journal(c, f.id)).toEqual([
      { outcome: "duplicate", code_classification: null, matched_window: null, received_at: expect.any(Date) },
    ]);
    expect((await c.db.query(
      "select status,checked_in_at from attendance_records where session_id=$1", [f.id],
    )).rows).toEqual([original]);
  });
});

test("two students' attempt journals and limits remain isolated in the same session", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const first = c.accounts.student;
    await setup(async (other) => {
      const second = other.accounts.student;
      const endpoint = f.path + "/check-in";
      try {
        expect((await second.api.post(endpoint, { data: { code: f.code, student_id: first.id } })).status()).toBe(403);
        expect(await journal(c, f.id)).toEqual([]);
        await c.db.query(
          "insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)",
          [c.course, c.group, second.id],
        );
        await c.db.query(
          "insert into private.attendance_limits values ($1,$2,clock_timestamp(),5)", [f.id, first.id],
        );
        const { code } = await (await f.teacher.get(f.path + "/code")).json();
        const results = await Promise.all([
          first.api.post(endpoint, { data: { code, student_id: second.id } }),
          second.api.post(endpoint, { data: { code, student_id: first.id } }),
        ]);
        expect(results.map(response => response.status())).toEqual([429, 201]);
        expect(await results[0].json()).toEqual({ error: "Too many attempts" });
        const accepted = await results[1].json();
        expect(accepted).toEqual({ status: "late", checked_in_at: expect.any(String) });
        expect((await c.db.query(
          "select student_id,outcome from private.attendance_attempts where session_id=$1 order by outcome desc",
          [f.id],
        )).rows).toEqual([
          { student_id: first.id, outcome: "rate_limited" },
          { student_id: second.id, outcome: "accepted" },
        ]);
        expect((await c.db.query(
          "select student_id from attendance_records where session_id=$1", [f.id],
        )).rows).toEqual([{ student_id: second.id }]);
        expect((await c.db.query(
          "select student_id,attempts from private.attendance_limits where session_id=$1", [f.id],
        )).rows).toEqual([{ student_id: first.id, attempts: 6 }]);

        const sql = await c.db.connect();
        try {
          for (const account of [first, second]) {
            await sql.query("begin");
            try {
              await sql.query("set local role authenticated");
              await sql.query("select set_config('request.jwt.claim.sub',$1,true)", [account.id]);
              expect((await sql.query("select auth.uid() as user_id")).rows).toEqual([{ user_id: account.id }]);
              const otherId = account.id === first.id ? second.id : first.id;
              await expect(sql.query(
                "select * from private.attendance_attempts where session_id=$1 and student_id=$2",
                [f.id, otherId],
              )).rejects.toMatchObject({ code: "42501" });
            } finally {
              await sql.query("rollback");
            }
          }
        } finally {
          sql.release();
        }
      } finally {
        // Remove the session before the inner fixture deletes its student account.
        await c.db.query("delete from attendance_sessions where id=$1", [f.id]);
      }
    });
  });
});

async function waitForBlockedRequest(db: PoolClient, blocker: number, queryFragment: string) {
  let pid = 0;
  await expect.poll(async () => {
    await db.query("select pg_stat_clear_snapshot()");
    const { rows } = await db.query<{ pid: number }>(
      `select pid from pg_stat_activity
       where datname=current_database() and $1=any(pg_blocking_pids(pid)) and query like $2`,
      [blocker, "%" + queryFragment + "%"],
    );
    pid = rows[0]?.pid ?? 0;
    return pid;
  }, { timeout: 5000 }).toBeGreaterThan(0);
  return pid;
}

for (const first of ["check-in", "close"] as const) {
  test(`journal and attendance agree when concurrent ${first} acquires the session lock first`, async () => {
    await setup(async (c) => {
      const f = await active(c);
      const lock = await c.db.connect();
      let checkIn: Promise<APIResponse> | undefined;
      let close: Promise<APIResponse> | undefined;
      const closeSession = () => f.teacher.post(f.path + "/close", { data: {} });
      try {
        await lock.query("begin");
        const { rows: [{ pid }] } = await lock.query<{ pid: number }>("select pg_backend_pid() as pid");
        if (first === "check-in") {
          // Pause the check-in after its shared session lock, then queue closure behind it.
          await lock.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))", [f.id, c.accounts.student.id]);
          checkIn = f.submit();
          const checking = await waitForBlockedRequest(lock, pid, "pg_advisory_xact_lock");
          close = closeSession();
          await waitForBlockedRequest(lock, checking, "for update of s");
        } else {
          // Hold a conflicting row lock until closure and then check-in are queued.
          await lock.query("select id from attendance_sessions where id=$1 for update", [f.id]);
          close = closeSession();
          const closing = await waitForBlockedRequest(lock, pid, "for update of s");
          checkIn = f.submit();
          await waitForBlockedRequest(lock, closing, "for share of s,e,m");
        }
      } finally {
        await lock.query("rollback");
        lock.release();
        await Promise.allSettled([checkIn, close]);
      }

      const response = await checkIn!;
      expect((await close!).status()).toBe(200);
      const rows = await journal(c, f.id);
      if (first === "check-in") {
        expect(response.status()).toBe(201);
        const accepted = await response.json();
        expect(rows).toEqual([{
          outcome: "accepted", code_classification: expect.any(String),
          matched_window: expect.any(String), received_at: new Date(accepted.checked_in_at),
        }]);
      } else {
        expect(response.status()).toBe(410);
        expect(await response.json()).toEqual({ error: "Session closed" });
        expect(rows).toEqual([{
          outcome: "session_closed", code_classification: null, matched_window: null,
          received_at: expect.any(Date),
        }]);
      }
      const timing = await c.db.query(
        `select case when a.outcome='accepted' then a.received_at <= s.closed_at
                    else a.received_at >= date_trunc('milliseconds',s.closed_at) end as ordered,
           r.checked_in_at = a.received_at as same_time
         from private.attendance_attempts a join attendance_sessions s on s.id=a.session_id
         left join attendance_records r on r.session_id=a.session_id and r.student_id=a.student_id
         where a.session_id=$1`,
        [f.id],
      );
      expect(timing.rows).toEqual(first === "check-in"
        ? [{ ordered: true, same_time: true }]
        : [{ ordered: true, same_time: null }]);
    });
  });
}

test("a borrowed browser links accepted attempts only within one session", async ({ page, browser }) => {
  await setup(async (c) => {
    const f = await active(c);
    const second = await active(c);
    const endpoint = f.path + "/check-in";
    const scan = "/scaneaza?session=";
    const profile = async (target: typeof page, id: string) => {
      const ready = target.waitForResponse(r => r.url().endsWith("/" + id + "/check-in") && r.request().method() === "GET");
      await target.goto(scan + id);
      expect((await ready).status()).toBe(204);
      const cookie = (await target.context().cookies()).find(item => item.path === "/api/attendance/" + id + "/check-in");
      expect(cookie?.httpOnly).toBe(true);
      expect(cookie?.sameSite).toBe("Strict");
      expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000);
      return cookie!.value;
    };
    await c.accounts.student.signIn(page);
    const first = await profile(page, f.id);
    const submit = async () => {
      const { code } = await (await f.teacher.get(f.path + "/code")).json();
      return (await page.request.post(endpoint, { data: { code } })).status();
    };
    expect(await submit()).toBe(201);
    expect(await submit()).toBe(200);
    expect((await profile(page, second.id)) !== first).toBe(true);
    const isolated = await browser.newPage();
    try {
      await c.accounts.student.signIn(isolated);
      expect((await profile(isolated, f.id)) !== first).toBe(true);
    } finally {
      await isolated.close();
    }
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await setup(async other => {
      const account = other.accounts.student;
      await c.db.query("insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)",
        [c.course, c.group, account.id]);
      try {
        await account.signIn(page);
        expect((await profile(page, f.id)) === first).toBe(true);
        expect(await submit()).toBe(201);
        const { rows } = await c.db.query(
          `select count(distinct student_id)::int as students, count(distinct browser_pseudonym)::int as profiles,
           count(browser_pseudonym)::int as linked, count(*)::int as attempts
           from private.attendance_attempts where session_id=$1`, [f.id]);
        expect(rows).toEqual([{ students: 2, profiles: 1, linked: 2, attempts: 3 }]);
        const records = () => c.db.query(
          "select student_id,status,checked_in_at from attendance_records where session_id=$1 order by student_id",
          [f.id],
        );
        const before = await records();
        expect(before.rows).toHaveLength(2);
        const journal = await c.db.query(
          `select id,session_id,student_id,outcome,browser_pseudonym,received_at
           from private.attendance_attempts where session_id=$1`, [f.id],
        );
        const signals = evaluateBrowserSignals(journal.rows);
        expect(signals.filter(s => s.type === "shared_browser").map(s => s.student_id).sort())
          .toEqual([c.accounts.student.id, account.id].sort());
        const times = before.rows.map(row => row.checked_in_at.getTime());
        const interval = Math.abs(times[0] - times[1]);
        expect(signals.filter(s => s.type === "rapid_check_in").map(s => s.intervalMs))
          .toEqual(interval <= 1000 ? [interval, interval] : []);
        expect((await records()).rows).toEqual(before.rows);
      } finally {
        await c.db.query("delete from meetings where course_id=$1", [c.course]);
        await c.db.query("delete from enrollments where student_id=$1 and course_id=$2", [account.id, c.course]);
      }
    });
  });
});

test("missing or malformed profile cookies leave valid check-ins unlinked", async () => {
  await setup(async c => {
    for (const suffix of ["", "; attendance_profile=invalid"]) {
      const f = await active(c);
      const response = await f.student.post(f.path + "/check-in", {
        headers: { cookie: c.accounts.student.cookie + suffix }, data: { code: f.code },
      });
      expect(response.status()).toBe(201);
      expect((await c.db.query("select browser_pseudonym from private.attendance_attempts where session_id=$1",
        [f.id])).rows).toEqual([{ browser_pseudonym: null }]);
    }
  });
});

test("only the server network fixture reaches the private journal, even after switching networks", async () => {
  await setup(async c => {
    const f = await active(c);
    const submit = (ip: string) => f.student.post(f.path + "/check-in", {
      headers: { "x-vercel-forwarded-for": ip, "x-vercel-ip-country": "DE" },
      data: { code: f.code, ip, country: "DE", network_pseudonym: "client" },
    });
    const first = await submit("198.51.100.1");
    expect(first.status()).toBe(201);
    const saved = await first.json();
    expect(saved).toEqual({ status: "late", checked_in_at: expect.any(String) });
    const retry = await submit("203.0.113.1");
    expect(retry.status()).toBe(200);
    expect(await retry.json()).toEqual(saved);
    const { rows } = await c.db.query(
      `select outcome, network_pseudonym, network_country_pseudonym
       from private.attendance_attempts where session_id=$1 order by outcome`, [f.id],
    );
    const { rows: [session] } = await c.db.query("select secret from attendance_sessions where id=$1", [f.id]);
    const digest = (message: string) => createHmac("sha256", session.secret).update(message).digest();
    expect(rows).toEqual([
      { outcome: "accepted", network_pseudonym: digest("network:" + f.id + ":192.0.2.0/24"),
        network_country_pseudonym: digest("network-country:" + f.id + ":RO") },
      { outcome: "duplicate", network_pseudonym: null, network_country_pseudonym: null },
    ]);
  });
});

test("network divergence uses accepted journal rows without changing either attendance record", async () => {
  await setup(async c => {
    const f = await active(c);
    await setup(async other => {
      const second = other.accounts.student;
      try {
        await c.db.query("insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)",
          [c.course, c.group, second.id]);
        const { code } = await (await f.teacher.get(f.path + "/code")).json();
        const results = await Promise.all([f.submit(code), second.api.post(f.path + "/check-in", { data: { code } })]);
        expect(results.map(r => r.status())).toEqual([201, 201]);
        const records = async () => (await c.db.query(
          "select student_id,status,checked_in_at from attendance_records where session_id=$1 order by student_id",
          [f.id],
        )).rows;
        const before = await records();
        expect(before).toHaveLength(2);
        const attempts = async () => (await c.db.query(
          `select session_id,student_id,outcome,matched_window,network_pseudonym,network_country_pseudonym
           from private.attendance_attempts where session_id=$1`, [f.id],
        )).rows;
        const shared = await attempts();
        expect(shared).toHaveLength(2);
        expect(shared[0].matched_window).toEqual(shared[1].matched_window);
        expect(evaluateNetworkSignals(shared)).toEqual([]);

        // Only the isolated database fixture changes. Client headers cannot select evidence.
        const { rows: [{ secret }] } = await c.db.query("select secret from attendance_sessions where id=$1", [f.id]);
        for (const country of ["RO", "DE"]) {
          const values = networkPseudonyms(secret, f.id, new Headers({
            "x-vercel-forwarded-for": "198.51.100.1", "x-vercel-ip-country": country,
          }));
          await c.db.query(
            `update private.attendance_attempts set network_pseudonym=$1, network_country_pseudonym=$2
             where session_id=$3 and student_id=$4 and outcome='accepted'`,
            [values.network, values.country, f.id, second.id],
          );
          const signals = evaluateNetworkSignals(await attempts());
          if (country === "RO") expect(signals).toEqual([]);
          else expect(signals).toMatchObject([{
            type: "network_divergence", session_id: f.id, matched_window: shared[0].matched_window,
            accountCount: 2, countryCount: 2,
          }]);
        }
        expect(await records()).toEqual(before);
      } finally {
        await c.db.query("delete from attendance_sessions where id=$1", [f.id]);
        await c.db.query("delete from enrollments where course_id=$1 and student_id=$2", [c.course, second.id]);
      }
    });
  });
});
