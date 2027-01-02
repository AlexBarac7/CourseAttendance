import ExcelJS from "exceljs";
import { networkPseudonyms } from "../app/attendance/network";
import { evaluateBrowserSignals, evaluateNetworkSignals, explainStaleCode } from "../app/attendance/signals";
import { spawnSync } from "node:child_process";
import { expect, test, type APIResponse } from "@playwright/test";
import { createHmac, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { setup } from "./fixtures/course";
import { courseReport } from "../app/attendance/course-report";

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

async function reviewRoster(f: Awaited<ReturnType<typeof active>>) {
  const response = await f.teacher.get(f.path + "/roster");
  expect(response.status()).toBe(200);
  const roster = await response.json();
  expect(roster.enabled).toBe(true);
  return roster;
}

async function finalRoster(f: Awaited<ReturnType<typeof active>>) {
  const roster = await reviewRoster(f);
  expect(roster.active).toBe(false);
  expect(await reviewRoster(f)).toEqual(roster);
  return roster.rows;
}

test("course report counts closed meetings once and retains an unlinked late addition", async () => {
  await setup(async (c) => {
    const { db, course, group, accounts } = c;
    const f = await active(c);
    expect((await f.submit()).ok()).toBe(true);
    await f.teacher.post(f.path + "/close", { data: {} });
    const reopened = await f.open();
    const { id } = await reopened.json();
    await f.teacher.post("/api/attendance/" + id + "/close", { data: {} });
    await db.query(
      "insert into roster_entries(course_id,group_id,matriculation_number,full_name,email) values($1,$2,'001','Demo','demo@ulbsibiu.ro')",
      [course, group],
    );
    const { rows: [period] } = await db.query(
      `insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences)
       values($1,current_date-2,current_date+2,0)
       returning starts_on::text as start,ends_on::text as "end"`, [course],
    );
    const report = await courseReport(db, accounts.instructor.id, course, period);
    expect(report?.groups).toHaveLength(2);
    const students = report!.groups.find((g) => g.id === group)!.students;
    expect(students).toHaveLength(2);
    expect(students.find((s) => s.matriculation === "001")?.totals)
      .toMatchObject({ held: 1, unregistered: 1, absent: 0, situation: "undetermined" });
    expect(students.find((s) => s.studentId === accounts.student.id)?.totals)
      .toMatchObject({ held: 1, recognized: 1, minimum: 1, situation: "current" });
    const roster = await finalRoster(f);
    for (const student of students) {
      const row = roster.find((r: { unregistered: boolean }) => r.unregistered === !student.studentId);
      const response = await f.teacher.post(f.path + "/history", { data: { key: row.key } });
      expect(response.ok()).toBe(true);
      const history = await response.json();
      expect(history.totals).toMatchObject(student.totals);
      expect(history.meetings).toHaveLength(1);
      expect(history.meetings[0].status).toBe(student.entries[0].status);
    }
    const summary = await (await accounts.student.api.get("/api/attendance/summary")).json();
    expect(summary.courses.find((item: { id: string }) => item.id === course))
      .toMatchObject(students.find((s) => s.studentId === accounts.student.id)!.totals);
    const file = await accounts.instructor.api.get("/api/courses/" + course + "/report/export?" + new URLSearchParams(period));
    expect(file.ok()).toBe(true);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(await file.body()).buffer);
    const [summarySheet, detail] = workbook.worksheets;
    const pending = summarySheet.getCell("B7").text === "001" ? 7 : 8;
    expect(summarySheet.getCell("I" + pending).value).toBe(1);
    expect(summarySheet.getCell("H" + pending).value).toBe(0);
    expect(summarySheet.getCell("L" + pending).value).toBe("De verificat");
    expect(detail.getCell("D" + (pending - 2)).value).toBe("N");
    expect(detail.getCell("D" + (pending === 7 ? 6 : 5)).value).toBe("Î");
    expect(await courseReport(db, accounts.instructor.id, c.otherCourse, period)).toBeNull();
    expect(await courseReport(db, accounts.secretariat.id, course, period)).toBeNull();
  });
});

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
      await expect(mobile).toHaveURL(/\/orar#sesiuni-active$/);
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
      const attemptId = randomUUID();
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
          ATTEMPT_ID: attemptId,
        },
      });
      expect(run.status).toBe(0);
      const attempts = await c.db.query(
        "select outcome,submission_id from private.attendance_attempts where session_id=$1 order by received_at,id",
        [f.id],
      );
      expect(attempts.rows).toEqual([
        { outcome: "accepted", submission_id: attemptId },
        { outcome: "duplicate", submission_id: attemptId },
      ]);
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
      await configureLocation(c, f.id, "boundary");
      await mobile.goto("/scaneaza?session=" + f.id);
      await mobile.getByRole("checkbox", { name: /localizarea simulată/i }).check();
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
      await expect(mobile).toHaveURL(/\/orar#sesiuni-active$/);
      await expect(mobile.getByText(/Prezență înregistrată cu întârziere/)).toBeVisible();
      expect((await reviewRoster(f)).rows[0].review.total).toBe(20);
      await page.goto("/prezenta/" + f.id);
      await expect(page.getByText("1 / 2 prezenți")).toBeVisible();
      await expect(page.getByText("Pending Student")).toBeVisible();
      await page.getByRole("button", { name: /Detalii pentru Demo Student/ }).click();
      await expect(page.getByText(/poziție incertă față de campus · \+20/)).toBeVisible();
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
    await expect(page).toHaveURL(/\/scaneaza$/);
    await expect(page.getByLabel("Cod de 6 cifre")).toBeVisible();
    await page.getByText("Înapoi la orar").click();
    await expect(page).toHaveURL(/\/orar#sesiuni-active$/);
    await expect(page.getByRole("link", { name: "Scanează QR" })).toHaveAttribute("href", "/scaneaza");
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
    await expect(page.getByRole("region", { name: "Sesiuni active" })).toContainText("Prezență deja înregistrată");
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
      expect(await finalRoster(f)).toMatchObject([{
        status: first === "check-in" ? "late" : null,
        review: { total: 0, contributions: [], pending: false, band: { label: "Redusă" } },
      }]);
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

test("review counts submissions once and preserves attendance on dismissal", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    const roster = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
    const { codeAt } = await import("../app/attendance/code");
    const { secret } = (await c.db.query("select secret from attendance_sessions where id=$1", [f.id])).rows[0];
    const windows = [-2, -1, 0, 1, 2, 3].map((offset) => codeAt(secret, Date.now() + offset * 10000));
    const code = Array.from({ length: 7 }, (_, i) => String(i).padStart(6, "0")).find(
      (value) => !windows.includes(value),
    );
    const invalid = (attemptId = randomUUID()) =>
      f.student.post(f.path + "/check-in", { data: { code, attemptId } });
    const id = randomUUID();
    const copies = await Promise.all([invalid(id), invalid(id), invalid(id)]);
    expect(copies.map(r => r.status())).toEqual([400, 400, 400]);
    expect((await journal(c, f.id)).map(r => r.outcome)).toEqual(Array(3).fill("invalid_code"));
    expect((await roster()).review.total).toBe(0);
    const separate = await Promise.all([invalid(), invalid()]);
    expect(separate.map(r => r.status())).toEqual([400, 400]);
    expect((await roster()).review).toMatchObject({
      total: 15, pending: false, contributions: [{ key: "invalid_code", points: 15 }],
    });
    await c.db.query("delete from private.attendance_limits where session_id=$1", [f.id]);
    expect((await f.submit()).status()).toBe(201);
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window)
      values ($1,$2,'stale_code','stale',1)`,
      [f.id, c.accounts.student.id],
    );
    const before = await roster();
    expect(before.review).toMatchObject({ total: 25, pending: true });
    const data = {
      token: before.review.token,
      outcome: "dismiss",
      reason: "Verificat",
      falsePositives: ["invalid_code"],
    };
    const endpoint = f.path + "/review";
    expect((await f.student.post(endpoint, { data })).status()).toBe(403);
    expect((await f.teacher.post(endpoint, { data: { ...data, reason: " " } })).status()).toBe(400);
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: "De verificat (1)" }).click();
    await page.getByRole("button", { name: /Detalii/ }).click();
    await expect(page.getByText(/25 \/ 100/).first()).toBeVisible();
    const results = await Promise.all([1, 2].map(() => f.teacher.post(endpoint, { data })));
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
    const after = await roster();
    expect(after.status).toBe("late");
    expect(after.review.pending).toBe(false);
    expect(after.review.history[0].falsePositives).toEqual(["invalid_code"]);
    expect(JSON.stringify(await (await f.student.get("/api/attendance/mine")).json())).not.toContain("Verificat");
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await f.teacher.post(endpoint, { data })).status()).toBe(403);
  });
});

test("explicit confirmation alone records an absence and exposes only the official reason", async () => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window)
      values ($1,$2,'stale_code','stale',2)`,
      [f.id, c.accounts.student.id],
    );
    const roster = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
    const decide = async (outcome: string) =>
      f.teacher.post(f.path + "/review", {
        data: {
          token: (await roster()).review.token,
          outcome,
          reason: "Confirmare în sală",
          note: "Intern",
        },
      });
    expect((await decide("defer")).status()).toBe(200);
    expect((await roster()).status).toBe("late");
    await f.teacher.post(f.path + "/close", { data: {} });
    expect((await decide("confirm")).status()).toBe(200);
    expect((await roster()).status).toBe("absent");
    const mine = await (await f.student.get("/api/attendance/mine")).json();
    expect(mine.sessions[0]).toMatchObject({ status: "absent", reason: "Confirmare în sală" });
    expect(JSON.stringify(mine)).not.toMatch(/Intern|stale_code|review/);
  });
});

test("late evidence reopens only new signals and survives expiry without changing records", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const second = await c.addStudent();
    const roster = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows;
    const headers = { Cookie: c.accounts.student.cookie + "; attendance_profile=" + "a".repeat(64) };
    await second.get(f.path + "/check-in");
    await Promise.all([
      f.student.post(f.path + "/check-in", { headers, data: { code: f.code } }),
      second.post(f.path + "/check-in", { data: { code: f.code } }),
    ]);
    // Model synchronized evidence arriving after two successful check-ins.
    await c.db.query(
      "update private.attendance_attempts set browser_pseudonym=decode(repeat('aa',32),'hex'),received_at=statement_timestamp() where session_id=$1",
      [f.id],
    );
    const both = await roster();
    expect(both.map((row: { review: { total: number } }) => row.review.total)).toEqual([60, 60]);
    expect(JSON.stringify(both)).not.toContain("pseudonym");
    const decision = { token: both[0].review.token, outcome: "dismiss", reason: "În sală" };
    expect((await f.teacher.post(f.path + "/review", { data: decision })).status()).toBe(200);
    expect((await roster()).filter((r: { review: { resolved: boolean } }) => r.review.resolved)).toHaveLength(1);
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window)
      select session_id,student_id,'stale_code','stale',1 from private.attendance_reviews where session_id=$1`,
      [f.id],
    );
    await c.db.query(
      "update attendance_sessions set opened_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' where id=$1",
      [f.id],
    );
    const final = await roster();
    expect(final.find((r: { review: { reopened: boolean } }) => r.review.reopened).review).toMatchObject({
      total: 10,
      pending: false,
    });
    expect(await roster()).toEqual(final);
    expect(
      (await c.db.query("select 1 from attendance_records where session_id=$1 and status='late'", [f.id]))
        .rowCount,
    ).toBe(2);
  });
});

test("#27 expiry separates accepted scans from queued submissions and preserves a manual correction", async () => {
  await setup(async (c) => {
    const waiting = await c.addStudentAccount();
    const f = await active(c);
    const endpoint = f.path + "/check-in";
    expect((await f.submit()).status()).toBe(201);
    const original = (await reviewRoster(f)).rows.find((r: { status: string }) => r.status === "late");
    const data = { version: original.version, status: "present", reason: "technical" };
    expect((await f.teacher.post(f.path + "/correct", { data })).status()).toBe(200);
    const before = (await reviewRoster(f)).rows.find((r: { key: string }) => r.key === original.key);
    expect(before.status).toBe("present");
    const lock = await c.db.connect();
    let queued: Promise<APIResponse> | undefined;
    let expiredRoster: Promise<APIResponse> | undefined;
    try {
      await lock.query(
        "update attendance_sessions set expires_at=clock_timestamp()+interval '1 second' where id=$1",
        [f.id],
      );
      await lock.query("begin");
      const {
        rows: [{ pid }],
      } = await lock.query<{ pid: number }>("select pg_backend_pid() as pid");
      await lock.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))", [f.id, waiting.id]);
      queued = waiting.api.post(endpoint, { data: { code: f.code, attemptId: randomUUID() } });
      const checking = await waitForBlockedRequest(lock, pid, "pg_advisory_xact_lock");
      await lock.query(
        "select pg_sleep(greatest(0,extract(epoch from expires_at-clock_timestamp()))+0.01) from attendance_sessions where id=$1",
        [f.id],
      );
      expiredRoster = f.teacher.get(f.path + "/roster");
      await waitForBlockedRequest(lock, checking, "for update");
    } finally {
      await lock.query("rollback");
      lock.release();
      await Promise.allSettled([queued, expiredRoster]);
    }
    expect((await queued!).status()).toBe(410);
    const { rows } = await c.db.query(
      `select a.outcome, a.received_at < s.expires_at as before_expiry, r.status
       from private.attendance_attempts a join attendance_sessions s on s.id=a.session_id
       left join attendance_records r on r.session_id=a.session_id and r.student_id=a.student_id
       where a.session_id=$1 order by a.received_at`,
      [f.id],
    );
    expect(rows).toEqual([
      { outcome: "accepted", before_expiry: true, status: "present" },
      { outcome: "session_expired", before_expiry: false, status: null },
    ]);
    const final = await finalRoster(f);
    expect(await (await expiredRoster!).json()).toMatchObject({ active: false, rows: final });
    expect(final.find((r: { key: string }) => r.key === original.key)).toMatchObject({
      status: "present",
      checked_in_at: before.checked_in_at,
      corrections: before.corrections,
      review: { total: 0, pending: false, contributions: [] },
    });
  });
});

for (const rapid of [false, true]) {
  test(`#27 shared profile with ${rapid ? "rapid" : "separated"} scans and concurrent retries`, async () => {
    await setup(async (c) => {
      const second = await c.addStudentAccount();
      const control = await c.addStudentAccount();
      const f = await active(c);
      const endpoint = f.path + "/check-in";
      const sharedHeaders = (cookie: string) => ({ Cookie: cookie + "; attendance_profile=" + "a".repeat(64) });
      const headers = sharedHeaders(c.accounts.student.cookie);
      const data = { code: f.code, attemptId: randomUUID() };
      const first = await Promise.all([
        f.student.post(endpoint, { headers, data }),
        f.student.post(endpoint, { headers, data }),
      ]);
      expect(first.map((r) => r.status()).sort()).toEqual([200, 201]);
      expect((await journal(c, f.id)).map((r) => r.outcome)).toEqual(["accepted", "duplicate"]);
      const initial = await reviewRoster(f);
      expect(initial.rows).toHaveLength(3);
      for (const row of initial.rows) expect(row.review.total).toBe(0);
      if (!rapid) await new Promise((resolve) => setTimeout(resolve, 1100));
      const other = { code: f.code, attemptId: randomUUID() };
      const responses = await Promise.all([
        second.api.post(endpoint, { headers: sharedHeaders(second.cookie), data: other }),
        second.api.post(endpoint, { headers: sharedHeaders(second.cookie), data: other }),
        control.api.post(endpoint, {
          headers: { Cookie: control.cookie + "; attendance_profile=" + "b".repeat(64) },
          data: { code: f.code, attemptId: randomUUID() },
        }),
      ]);
      expect(responses.map((r) => r.status()).sort()).toEqual([200, 201, 201]);
      const scans = await c.db.query(
        `select a.received_at, a.browser_pseudonym, r.status, r.checked_in_at, r.student_id
         from private.attendance_attempts a join attendance_records r using(session_id,student_id)
         where a.session_id=$1 and a.outcome='accepted' order by a.received_at`,
        [f.id],
      );
      expect(scans.rows).toHaveLength(3);
      expect((await c.db.query("select 1 from attendance_records where session_id=$1", [f.id])).rowCount).toBe(3);
      expect(
        (
          await c.db.query(
            "select outcome,count(*)::int as count from private.attendance_attempts where session_id=$1 group by outcome order by outcome",
            [f.id],
          )
        ).rows,
      ).toEqual([
        { outcome: "accepted", count: 3 },
        { outcome: "duplicate", count: 2 },
      ]);
      const firstScan = scans.rows.find((r) => r.student_id === c.accounts.student.id);
      const secondScan = scans.rows.find((r) => r.student_id === second.id);
      const independentScan = scans.rows.find((r) => r.student_id === control.id);
      expect(firstScan.browser_pseudonym).toBeInstanceOf(Buffer);
      expect(secondScan.browser_pseudonym).toBeInstanceOf(Buffer);
      expect(independentScan.browser_pseudonym).toBeInstanceOf(Buffer);
      expect(secondScan.browser_pseudonym.equals(firstScan.browser_pseudonym)).toBe(true);
      expect(independentScan.browser_pseudonym.equals(firstScan.browser_pseudonym)).toBe(false);
      expect(secondScan.received_at - firstScan.received_at <= 1000).toBe(rapid);
      const live = await reviewRoster(f);
      const contributions = [{ key: "shared_browser", points: 40 }];
      if (rapid) contributions.push({ key: "rapid_check_in", points: 20 });
      for (const row of live.rows) {
        const scan = scans.rows.find((r) => row.name === "Student " + r.student_id.slice(0, 8));
        expect(row).toMatchObject({ status: "late", checked_in_at: scan.checked_in_at.toISOString() });
        const independent = row.name === "Student " + control.id.slice(0, 8);
        expect(row.review).toMatchObject(
          independent
            ? { total: 0, pending: false, contributions: [], band: { label: "Redusă" } }
            : {
                total: rapid ? 60 : 40,
                pending: true,
                contributions,
                band: { label: rapid ? "Ridicată" : "Medie" },
              },
        );
      }
      expect((await f.teacher.post(f.path + "/close", { data: {} })).status()).toBe(200);
      const final = await finalRoster(f);
      for (const row of live.rows) {
        expect(final.find((r: { key: string }) => r.key === row.key)).toMatchObject({
          status: row.status,
          checked_in_at: row.checked_in_at,
          review: {
            total: row.review.total,
            band: row.review.band,
            contributions: row.review.contributions,
            pending: row.review.pending,
          },
        });
      }
    });
  });
}

if (process.env.RUN_SCORING_LOAD === "1") {
  test("scoring under 200 submissions in ten seconds, retries and distinct accounts", async () => {
    test.setTimeout(240000);
    await setup(async (c) => {
      const students: { api: typeof c.accounts.student.api; cookie: string }[] = [c.accounts.student];
      while (students.length < 200) {
        students.push(
          ...(await Promise.all(
            Array.from({ length: Math.min(5, 200 - students.length) }, () => c.addStudentAccount()),
          )),
        );
      }
      for (const distinct of [false, true]) {
        const f = await active(c);
        // A known positive control makes a roster that returns only zero scores fail.
        await c.db.query(
          "insert into private.synthetic_review_inputs(session_id,student_id,classification) values ($1,$2,'outside')",
          [f.id, c.accounts.student.id],
        );
        const flagged = "Student " + c.accounts.student.id.slice(0, 8);
        const checkScores = (rows: { name: string; review: unknown }[]) => {
          expect(rows).toHaveLength(200);
          let matches = 0;
          for (const row of rows) {
            const positive = row.name === flagged;
            if (positive) matches++;
            expect(row.review).toMatchObject({
              total: positive ? 50 : 0,
              pending: positive,
              band: { label: positive ? "Ridicată" : "Redusă" },
              contributions: positive ? [{ key: "outside", points: 50 }] : [],
            });
          }
          expect(matches).toBe(1);
        };
        const attempt = randomUUID();
        const profiles = students.map(() => randomUUID().replaceAll("-", "").repeat(2));
        const started = performance.now();
        const requests = Array.from({ length: 200 }, async (_, i) => {
          await new Promise((resolve) => setTimeout(resolve, started + i * 50 - performance.now()));
          const before = performance.now();
          const index = distinct ? i : 0;
          const student = students[index];
          const response = await student.api.post(f.path + "/check-in", {
            headers: { Cookie: student.cookie + "; attendance_profile=" + profiles[index] },
            data: { code: f.code, attemptId: distinct ? randomUUID() : attempt },
          });
          return { status: response.status(), sent: before - started, ms: performance.now() - before };
        });
        const reads = [1000, 5000, 9000].map(async (delay) => {
          await new Promise((resolve) => setTimeout(resolve, delay));
          const roster = await reviewRoster(f);
          expect(roster.active).toBe(true);
          checkScores(roster.rows);
          return roster.rows.filter((row: { status: string }) => row.status).length;
        });
        const results = await Promise.all(requests);
        const elapsed = performance.now() - started;
        const liveCounts = await Promise.all(reads);
        const lastDispatch = Math.max(...results.map((r) => r.sent));
        const times = results.map((r) => r.ms).sort((a, b) => a - b);
        const created = results.filter((r) => r.status === 201).length;
        const retries = results.filter((r) => r.status === 200).length;
        const saved = await c.db.query(
          `select 'Student ' || left(student_id::text,8) as name, status, checked_in_at
           from attendance_records where session_id=$1`,
          [f.id],
        );
        const persisted = saved.rows.length;
        const attempts = await c.db.query(
          `select outcome, count(*)::int as count, count(distinct submission_id)::int as submissions,
                  count(distinct browser_pseudonym)::int as profiles
           from private.attendance_attempts where session_id=$1 group by outcome order by outcome`,
          [f.id],
        );
        console.log({
          distinct,
          created,
          retries,
          persisted,
          failures: 200 - created - retries,
          p95: times[189],
          max: times[199],
          lastDispatch,
          elapsed,
          liveCounts,
          attempts: attempts.rows,
        });
        expect(lastDispatch).toBeLessThanOrEqual(10000);
        expect(created).toBe(distinct ? 200 : 1);
        expect(retries).toBe(200 - created);
        expect(persisted).toBe(created);
        expect(attempts.rows).toEqual([
          { outcome: "accepted", count: created, submissions: created, profiles: created },
          ...(distinct ? [] : [{ outcome: "duplicate", count: 1, submissions: 1, profiles: 0 }]),
        ]);
        expect((await f.teacher.post(f.path + "/close", { data: {} })).status()).toBe(200);
        const rows = await finalRoster(f);
        checkScores(rows);
        expect(rows.filter((row: { status: string }) => row.status)).toHaveLength(created);
        for (const record of saved.rows) {
          expect(rows.find((row: { name: string }) => row.name === record.name)).toMatchObject({
            status: record.status,
            checked_in_at: record.checked_in_at.toISOString(),
          });
        }
      }
    });
  });
}

test("mobile review allows independent expansion, preselects signals and keeps projection private", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    const second = await c.addStudent();
    const data = { code: f.code };
    await Promise.all([
      f.student.post(f.path + "/check-in", { data }),
      second.post(f.path + "/check-in", { data }),
    ]);
    await c.db.query(
      `update private.attendance_attempts set browser_pseudonym=decode(repeat('aa',32),'hex'),
      received_at=statement_timestamp() where session_id=$1`,
      [f.id],
    );
    await page.setViewportSize({ width: 375, height: 812 });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: "De verificat (2)" }).click();
    const details = page.getByRole("button", { name: /Detalii pentru/ });
    await details.first().click();
    await details.last().click();
    await expect(page.getByText("Cum a identificat aplicația această situație?")).toHaveCount(2);
    await page.getByLabel("Decizie").first().selectOption("dismiss");
    const checks = page.getByRole("checkbox");
    await expect(checks).toHaveCount(2);
    await expect(checks.first()).toBeChecked();
    await expect(checks.last()).toBeChecked();
    await checks.last().uncheck();
    const save = page.getByRole("button", { name: "Salvează decizia" }).first();
    await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
    await save.hover();
    await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
    await page.getByLabel("Motivul respingerii").fill("Verificat în sală");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Salvează decizia" }).first().click();
    await expect(page.getByRole("button", { name: "De verificat (1)" })).toBeVisible();
    await page.goto("/prezenta/" + f.id + "/proiectie");
    await expect(page.locator("output")).toBeVisible();
    await expect(page.getByText(/Verificat în sală|Prioritate de verificare|Profil de browser/)).toHaveCount(0);
  });
});

test("instructor sees inactive controls hidden and no simulated scores when checks are disabled", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await c.accounts.instructor.signIn(page);
    await page.route("**" + f.path + "/roster", (route) =>
      route.fulfill({
        json: {
          enabled: false,
          active: true,
          rows: [{ name: "Demo", checked_in_at: null, status: null }],
        },
      }),
    );
    await page.goto("/prezenta/" + f.id);
    await expect(page.getByText("Verificările antifraudă nu sunt active pentru această sesiune.")).toBeVisible();
    await expect(page.getByText(/De verificat|Prioritate de verificare/)).toHaveCount(0);
  });
});

test("late membership stays unresolved until an audited correction, independent of review", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    await f.teacher.post(f.path + "/close", { data: {} });
    const second = await c.addStudent();
    const roster = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows;
    const rows = await roster();
    const row = rows.find((r: { unregistered: boolean }) => r.unregistered);
    expect(row).toBeDefined();
    expect(row.review).toBeUndefined();
    const mine = async () => (await (await second.get("/api/attendance/mine")).json()).sessions[0];
    expect((await mine()).unregistered).toBe(true);
    await page.setViewportSize({ width: 375, height: 812 });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: "Neînregistrați (1)" }).click();
    await page.getByRole("button", { name: /Detalii pentru/ }).click();
    await expect(page.getByText(/adăugat în grupă după/)).toBeVisible();
    const endpoint = f.path + "/correct";
    const data = { version: row.version, status: "present", reason: "other", note: "Clarificare internă" };
    expect((await second.post(endpoint, { data })).status()).toBe(403);
    for (const bad of [{ reason: "" }, { reason: "other", note: " " }, { status: "invented" }])
      expect((await f.teacher.post(endpoint, { data: { ...data, ...bad } })).status()).toBe(400);
    const results = await Promise.all([1, 2].map(() => f.teacher.post(endpoint, { data })));
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
    const entry = await mine();
    expect(entry).toMatchObject({ status: "present", checked_in_at: null, unregistered: false });
    expect(JSON.stringify(entry)).not.toContain(data.note);
    const current = async () => (await roster()).find((r: { key: string }) => r.key === row.key);
    for (const status of ["late", "absent", "present"]) {
      const version = (await current()).version;
      expect((await f.teacher.post(endpoint, { data: { status, version, reason: "technical" } })).status()).toBe(
        200,
      );
      expect((await mine()).status).toBe(status);
    }
    const updated = await current();
    expect(updated.corrections).toHaveLength(4);
    expect(updated.corrections[0]).toMatchObject({ previous: "unregistered", status: "present", note: data.note });
    expect(await journal(c, f.id)).toHaveLength(0);
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await f.teacher.post(endpoint, { data })).status()).toBe(403);
  });
});

test("correction races with check-in safely and preserves the original scan and score", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const current = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
    const correct = (version: string, status: string) =>
      f.teacher.post(f.path + "/correct", { data: { version, status, reason: "no_phone" } });
    const before = await current();
    const [scan, edit] = await Promise.all([f.submit(), correct(before.version, "present")]);
    expect([
      [201, 409],
      [200, 200],
    ]).toContainEqual([scan.status(), edit.status()]);
    const original = await current();
    const status = original.status === "late" ? "present" : "late";
    expect((await correct(original.version, status)).status()).toBe(200);
    const after = await current();
    expect(after.checked_in_at).toBe(original.checked_in_at);
    expect(after.review.total).toBe(original.review.total);
    expect(after.status).toBe(status);
  });
});

test("pending roster corrections and membership survive account linking and repeat import", async () => {
  await setup(
    async (c) => {
      const f = await active(c);
      const args = [c.course, c.group, c.accounts.student.email];
      await c.db.query(
        "insert into roster_entries(course_id,group_id,matriculation_number,full_name,email) values($1,$2,'A','Pending',$3)",
        args,
      );
      await f.teacher.post(f.path + "/close", { data: {} });
      const current = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
      const before = await current();
      expect(before.unregistered).toBe(false);
      expect(
        (
          await f.teacher.post(f.path + "/correct", {
            data: { version: before.version, status: "late", reason: "no_internet" },
          })
        ).status(),
      ).toBe(200);
      for (let i = 0; i < 2; i++) {
        await c.db.query("select set_config('request.jwt.claim.sub',$1,false)", [c.accounts.instructor.id]);
        await c.db.query("select public.import_course_roster($1,$2::jsonb)", [
          c.course,
          JSON.stringify([
            { source_row: 2, matriculation_number: "A", full_name: "Pending", email: args[2], subgroup: 1 },
          ]),
        ]);
      }
      const row = await current();
      expect(row).toMatchObject({ status: "late", unregistered: false, checked_in_at: null });
      expect(row.corrections).toHaveLength(1);
      expect((await (await f.student.get("/api/attendance/mine")).json()).sessions[0].status).toBe("late");
    },
    { enrollStudent: false },
  );
});

test("expiry distinguishes legacy, active and subsequent enrollments", async () => {
  await setup(async (c) => {
    const f = await active(c);
    const during = await c.addStudent();
    const submit = await during.post(f.path + "/check-in", { data: { code: f.code } });
    expect(submit.status()).toBe(201);
    await c.db.query("update enrollments set joined_at=null where course_id=$1 and student_id=$2", [
      c.course,
      c.accounts.student.id,
    ]);
    await c.db.query("update attendance_sessions set expires_at=clock_timestamp() where id=$1", [f.id]);
    const after = await c.addStudent();
    const rows = (await (await f.teacher.get(f.path + "/roster")).json()).rows;
    expect(rows.filter((r: { unregistered: boolean }) => r.unregistered)).toHaveLength(1);
    const future = await active(c);
    expect((await after.post(future.path + "/check-in", { data: { code: future.code } })).status()).toBe(201);
  });
});

test("mobile correction records a reason without creating a scan or revealing internal notes", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await f.teacher.post(f.path + "/close", { data: {} });
    await page.setViewportSize({ width: 375, height: 812 });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: /Detalii pentru/ }).click();
    await page.getByText("Modifică prezența", { exact: true }).click();
    await page.getByLabel("Stare nouă").selectOption("present");
    await page.getByLabel("Motiv vizibil studentului").selectOption("other");
    const notes = page.getByLabel(/Observații interne/);
    await expect(notes).toHaveAttribute("required", "");
    await notes.fill("Notă privată de test");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Salvează modificarea" }).click();
    await expect(page.getByText("1 / 1 prezenți")).toBeVisible();
    await expect(page.getByText(/Absent → Prezent/)).toBeVisible();
    await page.context().clearCookies();
    await c.accounts.student.signIn(page);
    await page.goto("/orar");
    const history = page.getByRole("region", { name: "Istoricul prezențelor" });
    await history.locator("summary").click();
    await expect(history).toContainText("1 prezență");
    await expect(history).toContainText("Absent → Prezent");
    await expect(history).toContainText("Alt motiv");
    await expect(history).not.toContainText("Notă privată");
    expect((await journal(c, f.id)).length).toBe(0);
  });
});

test("manual corrections preserve resolved review evidence and replace obsolete absence reasons", async () => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window)
      values ($1,$2,'stale_code','stale',1)`,
      [f.id, c.accounts.student.id],
    );
    const current = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
    const original = await current();
    const data = { token: original.review.token, outcome: "confirm", reason: "Verificare în sală" };
    expect((await f.teacher.post(f.path + "/review", { data })).status()).toBe(200);
    const confirmed = await current();
    expect(
      (
        await f.teacher.post(f.path + "/correct", {
          data: { status: "present", reason: "technical", version: confirmed.version },
        })
      ).status(),
    ).toBe(200);
    const updated = await current();
    expect(updated).toMatchObject({
      status: "present",
      checked_in_at: original.checked_in_at,
      review: { total: 10, resolved: true, pending: false },
    });
    expect(updated.review.history).toEqual(confirmed.review.history);
    const mine = await (await f.student.get("/api/attendance/mine")).json();
    expect(mine.sessions[0].reason).toBeNull();
    expect(mine.sessions[0].corrections[0]).toMatchObject({
      previous: "absent",
      status: "present",
      reason: "technical",
    });
  });
});

test("a verified legacy exception affects only its closed session and excludes scoring until resolved", async () => {
  await setup(async (c) => {
    const earlier = await active(c);
    await earlier.teacher.post(earlier.path + "/close", { data: {} });
    const later = await active(c);
    await c.db.query("update enrollments set joined_at=null where course_id=$1", [c.course]);
    await c.db.query("insert into private.pre_enrollment_sessions values ($1,$2)", [earlier.id, c.accounts.student.id]);
    const read = async () => (await (await earlier.teacher.get(earlier.path + "/roster")).json()).rows[0];
    const before = await read();
    expect(before.unregistered).toBe(true);
    expect(before.review).toBeUndefined();
    expect((await later.submit()).status()).toBe(201);
    expect((await earlier.teacher.post(earlier.path + "/correct", {
      data: { version: before.version, status: "absent", reason: "technical" },
    })).status()).toBe(200);
    const after = await read();
    expect(after).toMatchObject({ status: "absent", unregistered: false, review: { total: 0 } });
    expect((await (await later.teacher.get(later.path + "/roster")).json()).rows[0].status).toBe("late");
  });
});

test("closed roster refreshes a provisional score when synthetic checks synchronize", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    expect((await f.submit()).status()).toBe(201);
    await f.teacher.post(f.path + "/close", { data: {} });
    const read = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0].review;
    await c.db.query(
      "update private.attendance_attempts set browser_pseudonym=decode(repeat('aa',32),'hex') where session_id=$1",
      [f.id],
    );
    expect(await read()).toMatchObject({ awaitingSync: false, limited: false });
    const ids = [f.id, c.accounts.student.id];
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window)
      values ($1,$2,'stale_code','stale',1)`,
      ids,
    );
    await c.db.query(
      `insert into private.synthetic_review_inputs(session_id,student_id,awaiting_sync,classification)
       values ($1,$2,true,'unavailable')`,
      ids,
    );
    const before = await read();
    expect(before.limited).toBe(false);
    expect(before).toMatchObject({ awaitingSync: true, total: 10, pending: false });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await expect(page.getByText(/În așteptarea sincronizării/)).toBeVisible();
    await page.getByRole("button", { name: /Detalii pentru/ }).click();
    await expect(page.getByText(/Scor provizoriu/).first()).toBeVisible();
    await c.db.query(
      `update private.synthetic_review_inputs set awaiting_sync=false, classification='outside'
      where session_id=$1 and student_id=$2`,
      ids,
    );
    await expect(page.getByText(/60 \/ 100/)).toBeVisible({ timeout: 9000 });
    await expect(page.getByText(/În așteptarea sincronizării/)).toHaveCount(0);
    await expect(page.getByText(/În afara campusului · \+50/)).toBeVisible();
    expect(
      (await f.teacher.post(f.path + "/review", { data: { token: before.token, outcome: "defer" } })).status(),
    ).toBe(409);
    const after = await read();
    expect(after).toMatchObject({ awaitingSync: false, total: 60, pending: true });
    expect(await read()).toEqual(after);
    expect(
      (
        await f.teacher.post(f.path + "/review", {
          data: { token: after.token, outcome: "dismiss", reason: "Verificat", falsePositives: ["outside"] },
        })
      ).status(),
    ).toBe(200);
    expect((await read()).resolved).toBe(true);
    const mine = await (await f.student.get("/api/attendance/mine")).json();
    expect(mine.sessions[0].status).toBe("late");
    expect(JSON.stringify(mine)).not.toMatch(/outside|awaitingSync/);
  });
});

test("review panel separates private reasons, shows consequences and keeps deferred cases visible", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    expect((await f.submit()).status()).toBe(201);
    await c.db.query(
      "insert into private.synthetic_review_inputs(session_id,student_id,classification) values ($1,$2,'campusFar')",
      [f.id, c.accounts.student.id],
    );
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await expect(page.getByRole("button", { name: "Prezenți (1)" })).toBeVisible();
    const pending = page.getByRole("button", { name: "De verificat (1)" });
    await pending.click();
    const details = page.getByRole("button", { name: /Detalii pentru/ });
    await details.press("Enter");
    await expect(details).toHaveAttribute("aria-expanded", "true");
    const decision = page.getByLabel("Decizie");
    await decision.selectOption("dismiss");
    await page.getByLabel("Motivul respingerii").fill("Motiv privat");
    await decision.selectOption("confirm");
    await expect(page.getByLabel(/Motivul absenței/)).toHaveValue("");
    await expect(page.getByText(/Studentul va vedea motivul absenței/)).toBeVisible();
    await decision.selectOption("defer");
    await page.getByLabel(/Notă internă/).fill("Notă privată");
    await page.getByRole("button", { name: "Salvează decizia" }).click();
    await expect(page.getByText("Verificare amânată", { exact: true })).toBeVisible();
    await expect(pending).toBeVisible();
    await decision.selectOption("dismiss");
    await page.getByLabel("Motivul respingerii").fill("Verificat");
    await page.getByRole("button", { name: "Salvează decizia" }).click();
    await expect(page.getByText("Nu mai sunt cazuri de verificat.")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /Prezența a rămas neschimbată/ })).toBeVisible();
    const mine = await (await f.student.get("/api/attendance/mine")).json();
    expect(mine.sessions[0].status).toBe("late");
    expect(JSON.stringify(mine)).not.toMatch(/Notă privată|Verificat|Motiv privat|campusFar/);
  });
});

test("review panel describes failed attempts on both sides of a valid check-in", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    expect((await f.submit()).status()).toBe(201);
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window,received_at)
       select session_id,student_id,'stale_code','stale',1,received_at + offset_seconds * interval '1 second'
       from private.attendance_attempts cross join (values (-1),(1)) offsets(offset_seconds)
       where session_id=$1 and outcome='accepted'`,
      [f.id],
    );
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: /Detalii pentru/ }).click();
    await expect(page.getByText(/înainte și după confirmarea prezenței/)).toBeVisible();
    await expect(page.getByRole("button", { name: "De verificat (0)" })).toBeVisible();
    await page.getByText("Cum a identificat aplicația această situație?").click();
    await expect(page.getByText(/· Cod expirat/)).toHaveCount(2);
    await expect(page.getByText(/Date indisponibile/)).toBeVisible();
    expect(
      (await c.db.query("select * from private.attendance_reviews where session_id=$1", [f.id])).rowCount,
    ).toBe(0);
    expect((await (await f.student.get("/api/attendance/mine")).json()).sessions[0].status).toBe("late");
  });
});

test("review panel enforces course isolation, revocation and disabled checks on the server", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    const roster = f.path + "/roster";
    const review = f.path + "/review";
    const row = (await (await f.teacher.get(roster)).json()).rows[0];
    const data = { outcome: "defer", token: row.review.token };
    const inactive = "http://127.0.0.1:3102";
    const headers = { cookie: c.accounts.instructor.cookie };
    const result = await (await page.request.get(inactive + roster, { headers })).json();
    expect(result.enabled).toBe(false);
    expect(result.rows[0].review).toBeUndefined();
    expect((await page.request.post(inactive + review, { data, headers })).status()).toBe(403);
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: /Detalii pentru/ }).click();
    await setup(async (other) => {
      expect((await other.accounts.instructor.api.get(roster)).status()).toBe(403);
      expect((await other.accounts.instructor.api.post(review, { data })).status()).toBe(403);
    });
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await f.teacher.post(review, { data })).status()).toBe(403);
    await expect(page.getByRole("button", { name: /Detalii pentru/ })).toHaveCount(0, { timeout: 9000 });
    await expect(page.getByRole("alert").filter({ hasText: "acces" })).toContainText(
      "Nu mai ai acces la această sesiune",
    );
  });
});

test("review panel explains the cap and possible phone sharing without technical terms", async ({ page }) => {
  await setup(async (c) => {
    const f = await active(c);
    const second = await c.addStudent();
    await f.submit();
    await second.post(f.path + "/check-in", { data: { code: f.code } });
    await c.db.query(
      "update private.attendance_attempts set browser_pseudonym=decode(repeat('aa',32),'hex'),received_at=statement_timestamp() where session_id=$1",
      [f.id],
    );
    await c.db.query(
      "insert into private.synthetic_review_inputs(session_id,student_id,classification) values ($1,$2,'outside')",
      [f.id, c.accounts.student.id],
    );
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("row").filter({ hasText: "100 · Foarte ridicată" }).getByRole("button").click();
    await expect(page.getByText("Totalul de 110 puncte este plafonat la 100.")).toBeVisible();
    await expect(page.getByText(/100 \/ 100 · Foarte ridicată/)).toBeVisible();
    await expect(page.getByText(/același dispozitiv/).first()).toBeVisible();
    await expect(page.getByText(/Serverul|0 ms|profil de browser/i).filter({ visible: true })).toHaveCount(0);
    await page.getByText("Cum a identificat aplicația această situație?").click();
    await expect(page.getByText(/0 ms/)).toBeVisible();
  });
});

test("instructor history groups reopened meetings, counts absences and isolates the roster", async ({ page }) => {
  await setup(async (c) => {
    const first = await active(c);
    await first.submit();
    await first.teacher.post(first.path + "/close", { data: {} });
    const repeated = await first.open();
    const again = (await repeated.json()).id;
    await first.teacher.post("/api/attendance/" + again + "/close", { data: {} });
    const second = await active(c);
    await second.teacher.post(second.path + "/close", { data: {} });
    const current = await active(c);
    const outsider = await c.addStudent();
    const roster = (await (await current.teacher.get(current.path + "/roster")).json()).rows;
    const endpoint = current.path + "/history";
    const read = async (key: string) => current.teacher.post(endpoint, { data: { key } });
    const responses = await Promise.all(
      roster.map(async (row: { key: string }) => {
        const response = await read(row.key);
        expect(response.status()).toBe(200);
        return { row, history: await response.json() };
      }),
    );
    const person = responses.find((r) => r.history.totals.present === 1)!;
    const other = responses.find((r) => r !== person)!;
    expect(person.history.totals).toMatchObject({ present: 1, late: 1, absent: 1, pending: 0 });
    expect(person.history.meetings).toHaveLength(3);
    expect(person.history.meetings.find((m: { status: string }) => m.status === "late").sessions).toHaveLength(2);
    expect(person.history.limit).toBeNull();
    expect(other.history.totals).toMatchObject({ present: 0, absent: 0 });
    expect(other.history.meetings.filter((m: { status: string }) => m.status === "unregistered")).toHaveLength(2);
    expect(JSON.stringify(person.history)).not.toMatch(/student_id|matriculation|pseudonym|token|secret|version/);
    const data = { key: person.row.key };
    for (const who of [outsider, current.student, c.accounts.admin.api, c.accounts.secretariat.api])
      expect((await who.post(endpoint, { data })).status()).toBe(403);
    expect((await first.teacher.post(first.path + "/history", { data })).status()).toBe(403);
    await setup(async (foreign) => {
      expect((await foreign.accounts.instructor.api.post(endpoint, { data })).status()).toBe(403);
    });
    await c.db.query(
      "insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences) values($1,current_date-10,current_date+10,1)",
      [c.course],
    );
    await c.accounts.instructor.signIn(page);
    let requests = 0;
    page.on("request", (r) => {
      if (r.url().endsWith(endpoint)) requests++;
    });
    await page.goto("/prezenta/" + current.id);
    const filter = page.getByRole("button", { name: "Neînregistrați (2)" });
    await filter.click();
    expect(requests).toBe(0);
    const link = page.getByRole("link", { name: "Istoricul studentului " + person.history.name });
    await link.press("Enter");
    const dialog = page.getByRole("dialog", { name: /Istoricul studentului/ });
    await expect(dialog.getByText(/Limită atinsă/)).toBeVisible();
    await dialog.getByRole("button", { name: /Întârzieri/ }).click();
    await dialog.locator("summary").first().click();
    await expect(dialog.getByRole("link", { name: /Deschide sesiunea/ })).toHaveCount(2);
    await expect(dialog.getByText(/Fără înregistrare în această sesiune/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    await expect(link).toBeFocused();
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await read(data.key)).status()).toBe(403);
  });
});

test("instructor history on mobile displays prior decisions and corrections without changing scores", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    await c.db.query(
      "insert into private.synthetic_review_inputs(session_id,student_id,classification) values ($1,$2,'outside')",
      [f.id, c.accounts.student.id],
    );
    const read = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
    const before = await read();
    expect(
      (
        await f.teacher.post(f.path + "/review", {
          data: { token: before.review.token, outcome: "dismiss", reason: "În sală", note: "Observație privată" },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await f.teacher.post(f.path + "/correct", {
          data: { version: before.version, status: "present", reason: "technical", note: "Corecție internă" },
        })
      ).status(),
    ).toBe(200);
    await f.teacher.post(f.path + "/close", { data: {} });
    const current = await active(c);
    await current.submit();
    await c.db.query(
      "insert into private.synthetic_review_inputs(session_id,student_id,classification) values ($1,$2,'uncertainFar')",
      [current.id, c.accounts.student.id],
    );
    const row = async () => (await (await current.teacher.get(current.path + "/roster")).json()).rows[0];
    const original = await row();
    await page.setViewportSize({ width: 375, height: 812 });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + current.id);
    await page.getByRole("link", { name: /Istoricul studentului/ }).click({ timeout: 4000 });
    const dialog = page.getByRole("dialog", { name: /Istoricul studentului/ });
    await dialog.getByRole("button", { name: /Cazuri semnalate/ }).click();
    await expect(dialog.getByText(/De verificat/).first()).toBeVisible();
    await dialog.locator("summary").filter({ hasText: "Suspiciune respinsă" }).click();
    await expect(dialog.getByText(/Observație privată/)).toBeVisible();
    await expect(dialog.getByText(/Corecție internă/)).toBeVisible();
    await expect(dialog.getByRole("link", { name: /Deschide sesiunea/ })).toHaveAttribute(
      "href",
      "/prezenta/" + f.id,
    );
    expect(
      await dialog.evaluate((el) => el.clientWidth >= el.scrollWidth && el.clientWidth === window.innerWidth),
    ).toBe(true);
    await dialog.getByRole("button", { name: "Închide istoricul" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await row()).toEqual(original);
    const off = await page.request.post("http://127.0.0.1:3102" + current.path + "/history", {
      data: { key: original.key },
      headers: { cookie: c.accounts.instructor.cookie },
    });
    expect(off.status()).toBe(200);
    const disabled = await off.json();
    expect(disabled.enabled).toBe(false);
    expect(JSON.stringify(disabled)).not.toMatch(/Observație privată|outside|uncertainFar|snapshot|observations/);
    expect(JSON.stringify(await (await f.student.get("/api/attendance/mine")).json())).not.toMatch(
      /Observație privată|Corecție internă/,
    );
  });
});

test("instructor history keeps pending roster entries separate and limits the confirmed period", async () => {
  await setup(
    async (c) => {
      const past = await active(c);
      await past.teacher.post(past.path + "/close", { data: {} });
      await c.db.query(
        "update meetings set starts_at=starts_at-interval '2 months' where id=(select meeting_id from attendance_sessions where id=$1)",
        [past.id],
      );
      await c.db.query(
        "insert into roster_entries(course_id,group_id,matriculation_number,full_name,email) values ($1,$2,'A','Pending',$3)",
        [c.course, c.group, c.accounts.student.email],
      );
      const f = await active(c);
      await f.teacher.post(f.path + "/close", { data: {} });
      const row = (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
      const read = async () =>
        await (await f.teacher.post(f.path + "/history", { data: { key: row.key } })).json();
      const before = await read();
      expect(before.meetings.map((m: { status: string }) => m.status)).toEqual(["absent", "unregistered"]);
      expect(before.totals.absent).toBe(1);
      expect(
        (
          await f.teacher.post(f.path + "/correct", {
            data: { version: row.version, status: "present", reason: "no_phone" },
          })
        ).status(),
      ).toBe(200);
      await c.db.query(
        "insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences) values($1,current_date-7,current_date+7,1)",
        [c.course],
      );
      const after = await read();
      expect(after.meetings).toHaveLength(1);
      expect(after.meetings[0].sessions[0].corrections[0].reason).toBe("no_phone");
      expect(after.totals).toMatchObject({ present: 1, absent: 0 });
    },
    { enrollStudent: false },
  );
});

test("review improvements keep low deferred scores pending and preserve availability at decision time", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    const ids = [f.id, c.accounts.student.id];
    await c.db.query(
      `insert into private.attendance_attempts(session_id,student_id,outcome,code_classification,matched_window)
      values ($1,$2,'stale_code','stale',1)`,
      ids,
    );
    await c.db.query(
      "insert into private.synthetic_review_inputs(session_id,student_id,awaiting_sync) values ($1,$2,true)",
      ids,
    );
    const read = async () => (await (await f.teacher.get(f.path + "/roster")).json()).rows[0];
    const before = await read();
    expect(before.review).toMatchObject({ total: 10, pending: false, limited: true });
    const save = async (outcome: string) =>
      f.teacher.post(f.path + "/review", {
        data: { token: (await read()).review.token, outcome, reason: "Verificat" },
      });
    expect((await save("defer")).status()).toBe(200);
    expect((await read()).review).toMatchObject({ total: 10, pending: true, resolved: false });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: "De verificat (1)" }).click();
    const open = page.getByRole("link", { name: /Istoricul studentului/ });
    await open.click();
    const dialog = page.getByRole("dialog", { name: /Istoricul studentului/ });
    await dialog.locator("summary").first().click();
    await expect(dialog.getByText(/În așteptarea sincronizării/).first()).toBeVisible();
    await expect(dialog.getByText(/Informații limitate/).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await c.db.query("update private.synthetic_review_inputs set awaiting_sync=false where session_id=$1", [f.id]);
    await c.db.query(
      "update private.attendance_attempts set browser_pseudonym=decode(repeat('aa',32),'hex') where session_id=$1 and outcome='accepted'",
      [f.id],
    );
    const history = await (await f.teacher.post(f.path + "/history", { data: { key: before.key } })).json();
    expect(history.totals.pending).toBe(1);
    expect(history.meetings[0].sessions[0].review).toMatchObject({
      awaitingSync: false,
      limited: false,
      history: [{ limited: true, awaitingSync: true }],
    });
    expect((await save("dismiss")).status()).toBe(200);
    expect((await read()).review.pending).toBe(false);
  });
});

test("review improvements select the last instructor change across reopened sessions in both histories", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    await f.teacher.post(f.path + "/close", { data: {} });
    const next = "/api/attendance/" + (await (await f.open()).json()).id;
    const person = async (path: string) => (await (await f.teacher.get(path + "/roster")).json()).rows[0];
    const correct = async (path: string, status: string) =>
      expect(
        (
          await f.teacher.post(path + "/correct", {
            data: { version: (await person(path)).version, status, reason: "technical" },
          })
        ).status(),
      ).toBe(200);
    const history = async () =>
      await (await f.teacher.post(f.path + "/history", { data: { key: (await person(f.path)).key } })).json();
    await correct(next, "present");
    expect((await history()).totals).toMatchObject({ present: 1, late: 0, absent: 0 });
    await correct(f.path, "absent");
    expect((await history()).totals).toMatchObject({ present: 0, late: 0, absent: 1 });
    await c.accounts.student.signIn(page);
    await page.goto("/orar");
    const list = page.getByRole("region", { name: "Istoricul prezențelor" });
    await list.locator("summary").filter({ hasText: "Demo lab" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list.getByRole("listitem")).toContainText("Absent");
    await expect(list.locator("summary")).toContainText("0 prezențe");
    await correct(next, "late");
    expect((await history()).totals).toMatchObject({ present: 1, late: 1, absent: 0 });
    await expect(list.getByText(/Prezent cu întârziere/).first()).toBeVisible({ timeout: 8000 });
    expect((await person(f.path)).checked_in_at).not.toBeNull();
  });
});

test("review improvements search names, order pending scores and open the next case after saving", async ({
  page,
}) => {
  await setup(async (c) => {
    const f = await active(c);
    await c.addStudent();
    await c.addStudent();
    await c.db.query(
      `with people as (select student_id,row_number() over(order by student_id) n from enrollments where group_id=$1)
    insert into roster_entries(course_id,group_id,student_id,matriculation_number,full_name,email)
    select $2,$1,student_id,n::text,(array['Ana Șerban','Bogdan Pop','Carmen Roșu'])[n],'test'||n||'@ulbsibiu.ro' from people`,
      [c.group, c.course],
    );
    await c.db.query(
      `insert into private.synthetic_review_inputs(session_id,student_id,classification)
    select $1,student_id,case when full_name='Bogdan Pop' then 'outside' else 'campusFar' end from roster_entries where course_id=$2`,
      [f.id, c.course],
    );
    await page.setViewportSize({ width: 375, height: 812 });
    await c.accounts.instructor.signIn(page);
    await page.goto("/prezenta/" + f.id);
    await page.getByRole("button", { name: "De verificat (3)" }).click();
    const details = page.getByRole("button", { name: /Detalii pentru/ });
    await expect(details.first()).toHaveAccessibleName("Detalii pentru Bogdan Pop");
    const search = page.getByRole("searchbox", { name: "Caută student" });
    await search.fill("SERBAN");
    await expect(details).toHaveCount(1);
    await expect(details.first()).toHaveAccessibleName("Detalii pentru Ana Șerban");
    await search.fill("inexistent");
    await expect(page.getByText(/Niciun student/)).toBeVisible();
    await page.getByRole("button", { name: "Șterge căutarea" }).click();
    await details.first().click();
    await page.getByLabel("Decizie").selectOption("defer");
    await page.getByRole("button", { name: "Salvează decizia" }).click();
    const next = page.getByRole("button", { name: /Următorul caz/ });
    await next.click();
    const ana = page.getByRole("button", { name: "Detalii pentru Ana Șerban" });
    await expect(ana).toHaveAttribute("aria-expanded", "true");
    await expect(ana).toBeFocused();
    const form = page
      .locator("form")
      .filter({ has: page.getByLabel("Decizie") })
      .last();
    await form.getByLabel("Decizie").selectOption("dismiss");
    await form.getByLabel("Motivul respingerii").fill("Verificat");
    await form.getByRole("button", { name: "Salvează decizia" }).click();
    await expect(page.getByRole("button", { name: "De verificat (2)" })).toBeVisible();
    await next.click();
    await expect(page.getByRole("button", { name: "Detalii pentru Carmen Roșu" })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test("review improvements count a confirmed absence over an earlier scan until a later correction", async () => {
  await setup(async (c) => {
    const f = await active(c);
    await f.submit();
    await f.teacher.post(f.path + "/close", { data: {} });
    const { id } = await (await f.open()).json();
    const path = "/api/attendance/" + id;
    const { code } = await (await f.teacher.get(path + "/code")).json();
    expect((await f.student.post(path + "/check-in", { data: { code } })).status()).toBe(201);
    await c.db.query(
      "insert into private.synthetic_review_inputs(session_id,student_id,classification) values ($1,$2,'outside')",
      [id, c.accounts.student.id],
    );
    const person = async (path: string) => (await (await f.teacher.get(path + "/roster")).json()).rows[0];
    const original = await person(f.path);
    const history = async () =>
      (await (await f.teacher.post(f.path + "/history", { data: { key: original.key } })).json()).totals;
    const mine = async () =>
      (await (await f.student.get("/api/attendance/mine")).json()).sessions.filter(
        (s: { in_history: boolean }) => s.in_history,
      );
    const data = {
      token: (await person(path)).review.token,
      outcome: "confirm",
      reason: "Verificare în sală",
      note: "Observație privată",
    };
    expect((await f.teacher.post(path + "/review", { data })).status()).toBe(200);
    expect(await history()).toMatchObject({ absent: 1, present: 0 });
    const result = await mine();
    expect(result).toMatchObject([{ id, status: "absent", reason: data.reason }]);
    expect(JSON.stringify(result)).not.toContain(data.note);
    expect(
      (
        await f.teacher.post(f.path + "/correct", {
          data: { version: original.version, status: "present", reason: "technical" },
        })
      ).status(),
    ).toBe(200);
    expect(await history()).toMatchObject({ absent: 0, present: 1 });
    expect(await mine()).toMatchObject([{ id: f.id, status: "present", reason: null }]);
  });
});

async function configureLocation(c: Course, session: string, scenario: string) {
  await c.db.query(
    "insert into private.synthetic_review_inputs(session_id,student_id,location_scenario) values ($1,$2,$3)",
    [session, c.accounts.student.id, scenario],
  );
}

test("synthetic location uses the server scenario once and keeps evidence private", async () => {
  await setup(async (c) => {
    for (const [scenario, classification, total] of [
      ["failure", "unavailable", 0], ["lab", "inside", 0], ["near", "uncertainNear", 0],
      ["far", "uncertainFar", 20], ["campus", "campusFar", 20],
      ["boundary", "uncertainCampus", 20], ["remote", "outside", 50],
    ] as const) {
      const f = await active(c);
      await configureLocation(c, f.id, scenario);
      const endpoint = f.path + "/check-in";
      const data = { code: f.code, locationConsent: true, attemptId: randomUUID() };
      for (const extra of [{ classification: "inside" }, { score: 0 }, { locationConsent: "true" }]) {
        expect((await f.student.post(endpoint, { data: { ...data, ...extra } })).status()).toBe(400);
      }
      const accepted = await f.student.post(endpoint, { data });
      expect(accepted.status()).toBe(201);
      expect(Object.keys(await accepted.json()).sort()).toEqual(["checked_in_at", "status"]);
      expect((await f.student.post(endpoint, { data: { ...data, locationConsent: false } })).status()).toBe(200);
      const { rows } = await c.db.query("select * from private.synthetic_review_inputs where session_id=$1", [f.id]);
      expect(rows).toEqual([{ session_id: f.id, student_id: c.accounts.student.id,
        awaiting_sync: false, location_scenario: null, classification }]);
      const review = (await reviewRoster(f)).rows[0].review;
      expect(review.total).toBe(total);
      expect(review.contributions).toEqual([{ key: classification, points: total }]);
      if (scenario === "boundary") {
        expect(review.observations.join(" ")).toContain("limita campusului");
        expect((await f.teacher.post(f.path + "/review", {
          data: { token: review.token, outcome: "dismiss", reason: "În sală" },
        })).status()).toBe(200);
        expect((await reviewRoster(f)).rows[0].status).toBe("late");
      }
      const mine = await (await f.student.get("/api/attendance/mine")).json();
      expect(JSON.stringify(mine)).not.toMatch(/classification|uncertainCampus|contributions|location_scenario/);
      await f.teacher.post(f.path + "/close", { data: {} });
    }
  });
});

test("synthetic location opt-in resets and manual attendance works without it", async ({ page }) => {
  await setup(async (c) => {
    await c.accounts.student.signIn(page);
    const checkbox = page.getByRole("checkbox", { name: /localizarea simulată/i });
    for (const consent of [true, false]) {
      const f = await active(c);
      await configureLocation(c, f.id, "remote");
      await page.goto("/scaneaza?session=" + f.id);
      await expect(checkbox).toBeVisible();
      await expect(checkbox).not.toBeChecked();
      if (consent) await checkbox.check();
      await page.getByLabel("Cod de 6 cifre").fill(f.code);
      await page.getByText("Confirmă", { exact: true }).click();
      await expect(page).toHaveURL(/\/orar#sesiuni-active$/);
      await expect(page.getByText(/Prezență înregistrată cu întârziere/)).toBeVisible();
      expect((await reviewRoster(f)).rows[0].review.total).toBe(consent ? 50 : 0);
      await f.teacher.post(f.path + "/close", { data: {} });
    }
    const plain = await active(c);
    expect((await plain.student.get(plain.path + "/check-in")).headers()["x-synthetic-location"]).toBeUndefined();
    await page.goto("/scaneaza?session=" + plain.id);
    await expect(checkbox).toHaveCount(0);
  });
});

test("synthetic location adds 50 to a shared profile only for the configured account", async () => {
  await setup(async (c) => {
    const other = await c.addStudentAccount();
    const f = await active(c);
    await configureLocation(c, f.id, "remote");
    const endpoint = f.path + "/check-in";
    const submit = (student: typeof other) => student.api.post(endpoint, {
      headers: { cookie: student.cookie + "; attendance_profile=" + "a".repeat(64) },
      data: { code: f.code, locationConsent: true },
    });
    expect((await submit(other)).status()).toBe(201);
    // Keep the shared profile but separate receipts beyond the rapid check-in window.
    await c.db.query("update private.attendance_attempts set received_at=received_at-interval '2 seconds' where session_id=$1", [f.id]);
    expect((await submit(c.accounts.student)).status()).toBe(201);
    const totals = (await reviewRoster(f)).rows.map((row: { review: { total: number } }) => row.review.total);
    expect(totals.sort()).toEqual([40, 90]);
  });
});

test("synthetic location is inactive when local review is disabled", async ({ request }) => {
  await setup(async (c) => {
    const f = await active(c);
    await configureLocation(c, f.id, "remote");
    const endpoint = "http://127.0.0.1:3102" + f.path + "/check-in";
    const headers = { cookie: c.accounts.student.cookie };
    expect((await request.get(endpoint, { headers })).headers()["x-synthetic-location"]).toBeUndefined();
    expect((await request.post(endpoint, { headers, data: { code: f.code, locationConsent: true } })).status()).toBe(201);
    expect((await reviewRoster(f)).rows[0].review.contributions).toEqual([]);
  });
});
