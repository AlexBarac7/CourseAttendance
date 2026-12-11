import { randomBytes, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { Pool } from "pg";

const series = { firstDate: "2027-03-22", lastDate: "2027-04-05", startTime: "10:00" };
const move = { date: "2027-03-31", startTime: "11:00" };
const roles = ["admin", "instructor", "student", "secretariat"] as const;
type Role = (typeof roles)[number];

test.skip(Boolean(process.env.SMOKE_BASE_URL), "Scheduling integration requires the local database.");

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing local test configuration: ${name}`);
  return value;
}

async function setup(verify: (fixture: {
  accounts: Record<Role, {
    id: string;
    api: APIRequestContext;
    data: ReturnType<typeof createServerClient>;
    signIn: (page: Page) => Promise<void>;
  }>;
  db: Pool;
  course: string;
  otherCourse: string;
  group: string;
  siblingGroup: string;
  otherGroup: string;
}) => Promise<void>) {
  const url = requiredEnv("SUPABASE_URL");
  const key = requiredEnv("SUPABASE_PUBLISHABLE_KEY");
  const authAdmin = createClient(url, requiredEnv("LOCAL_TEST_SUPABASE_ADMIN_KEY"));
  const db = new Pool({ connectionString: requiredEnv("DATABASE_URL"), max: 1 });
  const course = randomUUID();
  const otherCourse = randomUUID();
  const group = randomUUID();
  const siblingGroup = randomUUID();
  const otherGroup = randomUUID();
  const users: string[] = [];
  const contexts: APIRequestContext[] = [];
  const accounts = {} as Parameters<typeof verify>[0]["accounts"];
  try {
    for (const role of roles) {
      const email = `scheduling-${randomUUID()}@example.com`;
      const password = randomBytes(32).toString("base64url");
      const { data: created, error } = await authAdmin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !created.user) throw new Error("Could not provision a scheduling test user.");
      const { id } = created.user;
      users.push(id);
      const cookies = new Map<string, string>();
      const data = createServerClient(url, key, {
        cookies: {
          getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
          setAll: (updates) => {
            for (const { name, value } of updates) cookies.set(name, value);
          },
        },
      });
      const { error: signInError } = await data.auth.signInWithPassword({ email, password });
      if (signInError) throw new Error("Could not sign in the scheduling test user.");
      const api = await request.newContext({
        baseURL: "http://127.0.0.1:3100",
        extraHTTPHeaders: { cookie: Array.from(cookies, ([name, value]) => `${name}=${value}`).join("; ") },
      });
      contexts.push(api);
      accounts[role] = {
        id, api, data,
        signIn: async (page) => {
          await page.goto("/login");
          await page.getByLabel("Email").evaluate((input, value) => {
            (input as HTMLInputElement).value = value;
          }, email);
          await page.getByLabel("Password").evaluate((input, value) => {
            (input as HTMLInputElement).value = value;
          }, password);
          await page.getByRole("button", { name: "Sign in" }).click();
          await expect(page).toHaveURL(/\/account$/);
        },
      };
    }

    await db.query("insert into public.courses (id, name) values ($1, 'Demo lab'), ($2, 'Other lab')", [course, otherCourse]);
    await db.query(
      "insert into public.course_groups (id, course_id, name) values ($1, $2, '31/1'), ($3, $2, '31/2'), ($4, $5, 'Other group')",
      [group, course, siblingGroup, otherGroup, otherCourse],
    );
    for (const role of roles) {
      await db.query("insert into public.account_roles (user_id, role) values ($1, $2)", [accounts[role].id, role]);
    }
    await db.query("insert into public.course_instructors (course_id, instructor_id) values ($1, $2)", [course, accounts.instructor.id]);
    await db.query(
      "insert into public.enrollments (course_id, group_id, student_id) values ($1, $2, $3)",
      [course, group, accounts.student.id],
    );
    await verify({ accounts, db, course, otherCourse, group, siblingGroup, otherGroup });
  } finally {
    try {
      await db.query("delete from public.courses where id = any($1::uuid[])", [[course, otherCourse]]);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "42P01")) throw error;
    } finally {
      await db.end();
      await Promise.all(contexts.map((api) => api.dispose()));
      for (const id of users) {
        const { error } = await authAdmin.auth.admin.deleteUser(id);
        if (error) throw new Error("Could not remove a scheduling test user.");
      }
    }
  }
}

function meetings(course: string, group: string) {
  return `/api/courses/${course}/groups/${group}/meetings`;
}

test("the timetable redirects an anonymous visitor to sign-in", async ({ request }) => {
  const response = await request.get("/orar", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers().location, response.url()).pathname).toBe("/login");
});

test("the student opens the timetable and sees their group in local time", async ({ page }) => {
  await setup(async ({ accounts, course, group, siblingGroup }) => {
    for (const groupId of [group, siblingGroup]) {
      expect((await accounts.instructor.api.post(meetings(course, groupId), { data: series })).status()).toBe(201);
    }

    await accounts.student.signIn(page);
    await page.getByRole("link", { name: "Vezi orarul" }).click();
    await expect(page).toHaveURL(/\/orar$/);
    await expect(page.getByRole("heading", { name: "Orar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Demo lab" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Other lab" })).toHaveCount(0);
    await page.getByRole("button", { name: "Demo lab" }).click();
    await expect(page.getByRole("button", { name: "31/1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "31/2" })).toHaveCount(0);
    await page.getByRole("button", { name: "31/1" }).click();

    const times = page.locator("time");
    await expect(times).toHaveCount(3);
    await expect(times.nth(0)).toHaveText(/22 martie 2027.*10:00/);
    await expect(times.nth(1)).toHaveText(/29 martie 2027.*10:00/);
    await expect(times.nth(2)).toHaveText(/5 aprilie 2027.*10:00/);
  });
});

test("the timetable shows an empty group without listing other groups' meetings", async ({ page }) => {
  await setup(async ({ accounts, course, siblingGroup }) => {
    expect((await accounts.instructor.api.post(meetings(course, siblingGroup), { data: series })).status()).toBe(201);
    await page.setViewportSize({ width: 390, height: 844 });
    await accounts.student.signIn(page);
    await page.getByRole("link", { name: "Vezi orarul" }).click();
    const courseButton = page.getByRole("button", { name: "Demo lab" });
    await courseButton.press("Enter");
    await expect(courseButton).toHaveAttribute("aria-pressed", "true");
    const groupButton = page.getByRole("button", { name: "31/1" });
    await expect(groupButton).toBeVisible();
    await courseButton.press("Tab");
    await expect(groupButton).toBeFocused();
    await groupButton.press("Space");
    await expect(page.getByText("Nu sunt întâlniri programate pentru această grupă.")).toBeVisible();
    await expect(page.locator("time")).toHaveCount(0);
  });
});

test("the timetable keeps valid meetings visible when one stored date cannot be displayed", async ({ page }) => {
  await setup(async ({ accounts, db, course, group }) => {
    expect((await accounts.instructor.api.post(meetings(course, group), { data: series })).status()).toBe(201);
    await db.query(
      "insert into public.meetings (course_id, group_id, series_id, starts_at) values ($1, $2, $3, timestamptz '294000-01-01 10:00:00+00')",
      [course, group, randomUUID()],
    );
    await accounts.student.signIn(page);
    await page.getByRole("link", { name: "Vezi orarul" }).click();
    await page.getByRole("button", { name: "Demo lab" }).click();
    await page.getByRole("button", { name: "31/1" }).click();
    await expect(page.getByText("Data întâlnirii nu este disponibilă.")).toBeVisible();
    await expect(page.locator("time")).toHaveCount(3);
  });
});

test("switching courses clears the previous group and meeting selection", async ({ page }) => {
  await setup(async ({ accounts, db, course, group, otherCourse, otherGroup }) => {
    expect((await accounts.instructor.api.post(meetings(course, group), { data: series })).status()).toBe(201);
    await db.query("insert into public.enrollments (course_id, group_id, student_id) values ($1, $2, $3)",
      [otherCourse, otherGroup, accounts.student.id]);
    await accounts.student.signIn(page);
    await page.getByRole("link", { name: "Vezi orarul" }).click();
    await page.getByRole("button", { name: "Demo lab" }).click();
    await page.getByRole("button", { name: "31/1" }).click();
    await expect(page.locator("time")).toHaveCount(3);
    await page.getByRole("button", { name: "Other lab" }).click();
    await expect(page.getByRole("button", { name: "Other group" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("heading", { name: "Întâlniri" })).toHaveCount(0);
    await page.getByRole("button", { name: "Other group" }).click();
    await expect(page.getByText("Nu sunt întâlniri programate pentru această grupă.")).toBeVisible();
  });
});

test("the timetable handles an unavailable API and a session that expires after sign-in", async ({ page }) => {
  await setup(async ({ accounts }) => {
    await accounts.student.signIn(page);
    await page.route("**/api/courses", (route) => route.fulfill({ status: 503 }));
    await page.getByRole("link", { name: "Vezi orarul" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Datele nu sunt disponibile");
    await page.unroute("**/api/courses");
    await page.route("**/api/courses", (route) => route.fulfill({ status: 401 }));
    await page.reload();
    await expect(page.getByRole("link", { name: "Autentifică-te din nou" })).toHaveAttribute("href", "/login");
  });
});

test("scheduling API requires an authenticated session", async ({ request }) => {
  const path = meetings(randomUUID(), randomUUID());
  expect((await request.get(path)).status()).toBe(401);
  expect((await request.post(path, { data: series })).status()).toBe(401);
});

test("instructor creates a weekly series and moves one occurrence without changing enrollments", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const path = meetings(course, group);
    const instructor = accounts.instructor.api;
    const created = await instructor.post(path, { data: series });
    expect(created.status()).toBe(201);
    const before: { id: string; starts_at: string }[] = (await created.json()).meetings;
    expect(before.map(({ starts_at }) => new Date(starts_at).toISOString())).toEqual([
      "2027-03-22T08:00:00.000Z",
      "2027-03-29T07:00:00.000Z",
      "2027-04-05T07:00:00.000Z",
    ]);

    const updated = await instructor.patch(`${path}/${before[1].id}`, { data: move });
    expect(updated.status()).toBe(200);
    const listing = await accounts.student.api.get(path);
    expect(listing.status()).toBe(200);
    const after = (await listing.json()).meetings;
    expect(after).toEqual([before[0], { ...before[1], starts_at: expect.any(String) }, before[2]]);
    expect(new Date(after[1].starts_at).toISOString()).toBe("2027-03-31T08:00:00.000Z");
    const persisted = await db.query(
      "select id, starts_at, series_id from public.meetings where group_id = $1 order by starts_at", [group],
    );
    expect(persisted.rows.map(({ id }) => id)).toEqual(before.map(({ id }) => id));
    expect(new Set(persisted.rows.map(({ series_id }) => series_id)).size).toBe(1);
    expect(persisted.rows[1].starts_at.toISOString()).toBe("2027-03-31T08:00:00.000Z");
    expect((await db.query("select student_id from public.enrollments where group_id = $1", [group])).rows)
      .toEqual([{ student_id: accounts.student.id }]);
  });
});

test("role and course restrictions apply in Next.js and in PostgreSQL", async () => {
  await setup(async ({ accounts, db, course, group, siblingGroup, otherCourse, otherGroup }) => {
    const path = meetings(course, group);
    const otherPath = meetings(otherCourse, otherGroup);
    const created = await accounts.instructor.api.post(path, { data: series });
    expect(created.status()).toBe(201);
    const id = (await created.json()).meetings[0].id;

    expect((await accounts.instructor.api.post(otherPath, { data: series })).status()).toBe(403);
    expect((await accounts.instructor.api.get(meetings(course, otherGroup))).status()).toBe(403);
    const siblingPath = meetings(course, siblingGroup);
    expect((await accounts.instructor.api.post(siblingPath, { data: series })).status()).toBe(201);
    expect((await accounts.student.api.get(siblingPath)).status()).toBe(403);
    expect((await accounts.student.api.get(otherPath)).status()).toBe(403);
    expect((await accounts.instructor.api.patch(`${siblingPath}/${id}`, { data: move })).status()).toBe(404);

    const groups = await accounts.student.api.get(`/api/courses/${course}/groups`);
    expect(groups.status()).toBe(200);
    expect((await groups.json()).groups).toEqual([{ id: group, course_id: course, name: "31/1" }]);
    const courses = await accounts.student.api.get("/api/courses");
    expect(courses.status()).toBe(200);
    expect((await courses.json()).courses).toEqual([{ id: course, name: "Demo lab" }]);
    expect((await accounts.secretariat.api.get(path)).status()).toBe(403);
    for (const role of ["student", "secretariat", "admin"] as const) {
      expect((await accounts[role].api.post(path, { data: series })).status()).toBe(403);
      expect((await accounts[role].api.patch(`${path}/${id}`, { data: move })).status()).toBe(403);
    }

    const read = await accounts.student.data.from("meetings").select("id,group_id");
    expect(read.error).toBeNull();
    expect(read.data).toHaveLength(3);
    expect(read.data?.every((row: { group_id: string }) => row.group_id === group)).toBe(true);
    const hidden = await accounts.secretariat.data.from("meetings").select("id");
    expect(hidden.error).toBeNull();
    expect(hidden.data).toEqual([]);
    const forbidden = await accounts.instructor.data.rpc("create_weekly_meetings", {
      target_course: otherCourse, target_group: otherGroup,
      first_date: series.firstDate, last_date: series.lastDate, start_time: series.startTime,
    });
    expect(forbidden.error?.code).toBe("42501");
    const forbiddenUpdate = await accounts.student.data.from("meetings").update({ starts_at: "2027-03-31T08:00:00Z" }).eq("id", id).select("id");
    expect(forbiddenUpdate.error).toBeNull();
    expect(forbiddenUpdate.data).toEqual([]);
    expect((await db.query("select count(*)::int as count from public.meetings where group_id = $1", [otherGroup])).rows[0].count).toBe(0);
  });
});

test("admin configures a course, group and instructor assignment", async () => {
  await setup(async ({ accounts, db, course, otherCourse }) => {
    const { admin, instructor, student } = accounts;
    let newCourse: string | undefined;
    try {
      expect((await student.api.post("/api/courses", { data: { name: "Synthetic Networks" } })).status()).toBe(403);
      const created = await admin.api.post("/api/courses", { data: { name: "Synthetic Networks" } });
      expect(created.status()).toBe(201);
      newCourse = (await created.json()).course.id;
      const path = `/api/courses/${newCourse}`;
      const groups = await admin.api.post(`${path}/groups`, { data: { name: "31/1" } });
      expect(groups.status()).toBe(201);
      const group = (await groups.json()).group.id;
      expect((await instructor.api.post(`/api/courses/${course}/groups`, { data: { name: "31/2" } })).status()).toBe(403);
      const assignment = `${path}/instructors`;
      expect((await admin.api.post(assignment, { data: { instructorId: student.id } })).status()).toBe(400);
      expect((await admin.api.post(assignment, { data: { instructorId: instructor.id } })).status()).toBe(201);
      expect((await instructor.api.post(meetings(newCourse!, group), { data: series })).status()).toBe(201);
      expect((await instructor.api.post(`/api/courses/${otherCourse}/instructors`, { data: { instructorId: instructor.id } })).status()).toBe(403);
    } finally {
      if (newCourse) await db.query("delete from public.courses where id = $1", [newCourse]);
    }
  });
});

test("invalid or conflicting schedules leave existing occurrences intact", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const path = meetings(course, group);
    const api = accounts.instructor.api;
    expect((await api.post(path, { data: { ...series, firstDate: "2027-02-29" } })).status()).toBe(400);
    expect((await api.post(path, { data: { ...series, lastDate: "2027-03-21" } })).status()).toBe(400);
    expect((await api.post(path, { data: { ...series, startTime: "24:00" } })).status()).toBe(400);
    expect((await api.post(path, {
      data: { firstDate: "2027-03-21", lastDate: "2027-03-28", startTime: "03:30" },
    })).status()).toBe(400);
    expect((await api.post(path, { data: series, headers: { origin: "https://example.com" } })).status()).toBe(403);
    const created = await api.post(path, { data: series });
    expect(created.status()).toBe(201);
    expect((await api.post(path, { data: { ...series, firstDate: "2027-03-15" } })).status()).toBe(409);
    const id = (await created.json()).meetings[0].id;
    const conflict = await api.patch(`${path}/${id}`, { data: { date: "2027-03-29", startTime: "10:00" } });
    expect(conflict.status()).toBe(409);
    expect((await db.query("select count(*)::int as count from public.meetings where group_id = $1", [group])).rows[0].count).toBe(3);
  });
});
