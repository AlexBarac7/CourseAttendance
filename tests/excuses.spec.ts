import ExcelJS from "exceljs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { setup } from "./fixtures/course";

test.skip(Boolean(process.env.SMOKE_BASE_URL), "Local PostgreSQL and private Storage required");
type Course = Parameters<Parameters<typeof setup>[0]>[0];
type Excuse = {
  id: string; version: number; notes: string;
  items: { meeting_id: string; status: string; corrected: boolean; reason: string | null; explanation: string }[];
  files: { id: string; name: string }[];
  history: { version: number; notes: string; items: { status: string; reason: string | null }[]; files: { id: string }[] }[];
};
const pdf = Buffer.from("%PDF-1.4\n% Synthetic absence document, no personal data\n%%EOF\n");

async function local(verify: (c: Course) => Promise<void>) {
  await setup(async (c) => {
    try { await verify(c); }
    finally {
      // Remove synthetic objects before the fixture deletes their owners.
      const { rows } = await c.db.query<{ path: string }>(
        "select path from private.excuse_files where student_id=$1", [c.accounts.student.id],
      ).catch((error: { code?: string }) => {
        if (error.code === "42P01") return { rows: [] };
        throw error;
      });
      if (rows.length) {
        const storage = createClient(process.env.SUPABASE_URL!, process.env.LOCAL_TEST_SUPABASE_ADMIN_KEY!);
        const { error } = await storage.storage.from("absence-excuses").remove(rows.map((row) => row.path));
        if (error) throw new Error("Could not clean up synthetic excuse documents");
      }
    }
  });
}

async function absence(c: Course, course = c.course, group = c.group) {
  const meeting = randomUUID();
  await c.db.query(
    "insert into meetings(id,course_id,group_id,series_id,starts_at) values ($1,$2,$3,$1,now()-interval '1 hour')",
    [meeting, course, group],
  );
  const opened = await c.accounts.instructor.api.post(`/api/meetings/${meeting}/attendance`, { data: { minutes: 30 } });
  expect(opened.status()).toBe(201);
  const { id } = await opened.json();
  const path = `/api/attendance/${id}`;
  expect((await c.accounts.instructor.api.post(path + "/close", { data: {} })).status()).toBe(200);
  return { meeting, id, path };
}

async function reserve(c: Course, size = pdf.length, type = "application/pdf") {
  const response = await c.accounts.student.api.post("/api/excuses/uploads", {
    data: { name: "synthetic.pdf", type, size },
  });
  expect(response.status()).toBe(201);
  return await response.json() as { id: string; uploadUrl: string };
}

async function document(c: Course, bytes = pdf) {
  const file = await reserve(c, bytes.length);
  const uploaded = await c.accounts.student.api.put(file.uploadUrl, {
    data: bytes, headers: { "Content-Type": "application/pdf" },
  });
  expect(uploaded.ok()).toBe(true);
  return file.id;
}

async function listing(api: APIRequestContext) {
  const response = await api.get("/api/excuses");
  expect(response.status()).toBe(200);
  return await response.json() as { requests: Excuse[]; absences: { meeting: string }[] };
}

async function current(c: Course, id: string) {
  const request = (await listing(c.accounts.student.api)).requests.find((r) => r.id === id);
  expect(request).toBeDefined();
  return request!;
}

async function submit(c: Course, meetings: string[], files?: string[]) {
  const data = { id: randomUUID(), courseId: c.course, meetings, files: files ?? [await document(c)], notes: "" };
  const response = await c.accounts.student.api.post("/api/excuses", { data });
  expect(response.status()).toBe(201);
  expect(await response.json()).toMatchObject({ id: data.id });
  return { ...data, path: "/api/excuses/" + data.id };
}

test("excuses authenticate requests and list only the student's own eligible absences", async ({ request }) => {
  expect((await request.get("/api/excuses")).status()).toBe(401);
  expect((await request.get("/motivari", { maxRedirects: 0 })).status()).toBe(307);
  await local(async (c) => {
    const f = await absence(c);
    const own = await listing(c.accounts.student.api);
    expect(own.absences.map((a) => a.meeting)).toContain(f.meeting);
    expect(own.requests).toEqual([]);
    expect((await c.accounts.secretariat.api.get("/api/excuses")).status()).toBe(403);
    expect((await c.accounts.admin.api.get("/api/excuses")).status()).toBe(403);
  });
});

test("uploads validate formats and size boundaries and incomplete uploads cannot create requests", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const student = c.accounts.student.api;
    const metadata = { name: "synthetic.pdf", type: "application/pdf", size: pdf.length };
    expect((await c.accounts.instructor.api.post("/api/excuses/uploads", { data: metadata })).status()).toBe(403);
    expect((await student.post("/api/excuses/uploads", { data: metadata, headers: { Origin: "https://other.invalid" } })).status()).toBe(403);
    for (const bad of [{ size: 0 }, { size: 10485761 }, { size: 1.5 }, { type: "text/html" }, { name: "" }]) {
      expect((await student.post("/api/excuses/uploads", { data: { ...metadata, ...bad } })).status()).toBe(400);
    }
    for (const type of ["image/jpeg", "image/png", "image/heic"]) await reserve(c, 1, type);
    const pending = await reserve(c);
    const data = { id: randomUUID(), courseId: c.course, meetings: [f.meeting], files: [pending.id], notes: "" };
    expect((await student.post("/api/excuses", { data })).status()).toBe(400);
    expect((await listing(student)).requests).toEqual([]);
    expect((await student.put(pending.uploadUrl, { data: pdf, headers: { "Content-Type": "application/pdf" } })).ok()).toBe(true);
    expect((await student.post("/api/excuses", { data })).status()).toBe(201);
    expect((await student.post("/api/excuses", { data })).status()).toBe(200);
    expect((await listing(student)).requests).toHaveLength(1);
  });
});

test("an uploaded object's size must match its reservation before it becomes a supporting document", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const reserved = await reserve(c, 1);
    expect((await c.accounts.student.api.put(reserved.uploadUrl, {
      data: pdf, headers: { "Content-Type": "application/pdf" },
    })).ok()).toBe(true);
    const response = await c.accounts.student.api.post("/api/excuses", { data: {
      id: randomUUID(), courseId: c.course, meetings: [f.meeting], files: [reserved.id], notes: "",
    } });
    expect(response.status()).toBe(400);
    expect((await listing(c.accounts.student.api)).requests).toEqual([]);
  });
});

test("one to three documents at the size limit are accepted and mixed courses are rejected atomically", async () => {
  await local(async (c) => {
    const f = await absence(c);
    await c.db.query("insert into course_instructors(course_id,instructor_id) values ($1,$2)", [c.otherCourse,c.accounts.instructor.id]);
    await c.db.query("insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)", [c.otherCourse,c.otherGroup,c.accounts.student.id]);
    const other = await absence(c, c.otherCourse, c.otherGroup);
    const bytes = Buffer.alloc(10485760, 32);
    pdf.copy(bytes);
    const files = [await document(c, bytes), await document(c), await document(c)];
    const fourth = await document(c);
    const data = { id: randomUUID(), courseId: c.course, meetings: [f.meeting], files, notes: "" };
    for (const bad of [{ files: [] }, { files: [...files,fourth] }, { files: [files[0],files[0]] }, { meetings: [f.meeting,other.meeting] }]) {
      expect((await c.accounts.student.api.post("/api/excuses", { data: { ...data,...bad } })).status()).toBe(400);
      expect((await listing(c.accounts.student.api)).requests).toEqual([]);
    }
    expect((await c.accounts.student.api.post("/api/excuses", { data })).status()).toBe(201);
    expect((await current(c, data.id)).files).toHaveLength(3);
  });
});

test("private documents and decisions reject other students and an unrelated instructor", async ({ request }) => {
  await local(async (c) => {
    const other = await c.addStudentAccount();
    const f = await absence(c);
    const saved = await submit(c, [f.meeting]);
    const endpoint = "/api/excuses/documents/" + saved.files[0];
    expect((await c.accounts.student.api.get(endpoint)).status()).toBe(200);
    expect((await c.accounts.instructor.api.get(endpoint)).status()).toBe(200);
    expect((await request.get(endpoint)).status()).toBe(401);
    expect((await other.api.get(endpoint)).status()).toBe(403);
    expect((await listing(other.api)).requests).toEqual([]);
    const requestBody = { ...saved, id: randomUUID() };
    expect((await other.api.post("/api/excuses", { data: requestBody })).status()).toBe(403);
    const decision = { version: 1, action: "decide", meetings: [f.meeting], outcome: "approved" };
    expect((await other.api.post(saved.path, { data: decision })).status()).toBe(403);
    expect((await c.accounts.secretariat.api.post(saved.path, { data: decision })).status()).toBe(403);
    const { rows } = await c.db.query<{ path: string }>("select path from private.excuse_files where id=$1", [saved.files[0]]);
    expect((await c.accounts.student.data.storage.from("absence-excuses").upload(rows[0].path, pdf, { contentType: "application/pdf", upsert: true })).error).toBeTruthy();
    expect((await c.accounts.student.data.storage.from("absence-excuses").remove([rows[0].path])).data ?? []).toHaveLength(0);
    expect((await c.accounts.student.api.get(endpoint)).status()).toBe(200);
    expect((await other.api.get(`${process.env.SUPABASE_URL}/storage/v1/object/public/absence-excuses/${rows[0].path}`)).ok()).toBe(false);
    expect((await other.api.get(endpoint)).headers()["location"]).toBeUndefined();
    await c.db.query("delete from course_instructors where course_id=$1", [c.course]);
    expect((await c.accounts.instructor.api.get(endpoint)).status()).toBe(403);
    expect((await c.accounts.instructor.api.post(saved.path, { data: decision })).status()).toBe(403);
    expect((await current(c, saved.id)).version).toBe(1);
  });
});

test("a duplicate absence links the existing request and retrying submission does not duplicate history", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const saved = await submit(c, [f.meeting]);
    const duplicate = await c.accounts.student.api.post("/api/excuses", {
      data: { ...saved, id: randomUUID(), files: [await document(c)] },
    });
    expect(duplicate.status()).toBe(409);
    expect(await duplicate.json()).toMatchObject({ requestId: saved.id });
    expect((await c.accounts.student.api.post("/api/excuses", { data: saved })).status()).toBe(200);
    expect((await current(c,saved.id)).history).toHaveLength(1);
  });
});

test("partial decisions retain old documents and reasons through resubmission and cancellation", async () => {
  await local(async (c) => {
    const first = await absence(c);
    const second = await absence(c);
    const third = await absence(c);
    const saved = await submit(c, [first.meeting,second.meeting,third.meeting]);
    const decide = async (data: object) => c.accounts.instructor.api.post(saved.path, { data: {
      version: (await current(c,saved.id)).version, action: "decide", ...data,
    } });
    expect((await decide({ meetings: [first.meeting], outcome: "approved" })).status()).toBe(200);
    expect((await decide({ meetings: [second.meeting,third.meeting], outcome: "rejected", reason: "other", explanation: " " })).status()).toBe(400);
    expect((await decide({ meetings: [second.meeting,third.meeting], outcome: "rejected", reason: "other", explanation: "Synthetic explanation" })).status()).toBe(200);
    const replacement = await document(c);
    let state = await current(c,saved.id);
    expect((await c.accounts.student.api.post(saved.path, { data: {
      version: state.version, action: "resubmit", meetings: [second.meeting,third.meeting], files: [replacement], notes: "Updated document",
    } })).status()).toBe(200);
    state = await current(c,saved.id);
    expect(state.items.find((i) => i.meeting_id === first.meeting)?.status).toBe("approved");
    expect(state.items.filter((i) => i.status === "pending")).toHaveLength(2);
    expect(state.history.some((h) => h.items.some((i) => i.reason === "other"))).toBe(true);
    expect(state.history.some((h) => h.files.some((f) => f.id === saved.files[0]))).toBe(true);
    expect((await c.accounts.student.api.get("/api/excuses/documents/" + saved.files[0])).status()).toBe(200);
    expect((await c.accounts.student.api.post(saved.path, { data: {
      version: state.version, action: "cancel", meetings: [second.meeting,third.meeting],
    } })).status()).toBe(200);
    state = await current(c,saved.id);
    expect(state.items).toHaveLength(3);
    expect(state.items.filter((i) => i.status === "approved")).toHaveLength(1);
    expect(state.items.filter((i) => i.status === "cancelled")).toHaveLength(2);
    expect((await c.accounts.student.api.post(saved.path, { data: {
      version: state.version, action: "cancel", meetings: [first.meeting],
    } })).status()).toBe(400);
  });
});

test("pending edits replace selected dates and documents while retaining the previous version", async () => {
  await local(async (c) => {
    const first = await absence(c);
    const second = await absence(c);
    const third = await absence(c);
    const saved = await submit(c, [first.meeting,second.meeting]);
    const replacement = await document(c);
    expect((await c.accounts.student.api.post(saved.path, { data: {
      version: 1, action: "edit", meetings: [second.meeting,third.meeting], files: [replacement], notes: "Synthetic correction",
    } })).status()).toBe(200);
    const state = await current(c,saved.id);
    expect(state.version).toBe(2);
    expect(state.items.filter((item) => item.status === "pending").map((item) => item.meeting_id).sort()).toEqual([second.meeting,third.meeting].sort());
    expect(state.files.map((file) => file.id)).toEqual([replacement]);
    expect(state.notes).toBe("Synthetic correction");
    expect(state.history).toHaveLength(2);
    expect(state.history[0].items[0]).toMatchObject({ starts_at: expect.any(String) });
    expect(state.history[0].files.map((file) => file.id)).toContain(saved.files[0]);
    await submit(c,[first.meeting]);
  });
});

test("concurrent decisions and student edits commit only one version", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const saved = await submit(c,[f.meeting]);
    const data = { version: 1, action: "decide", meetings: [f.meeting], outcome: "rejected", reason: "incomplete" };
    const results = await Promise.all([1,2].map(() => c.accounts.instructor.api.post(saved.path,{ data })));
    expect(results.map((r) => r.status()).sort()).toEqual([200,409]);
    expect((await current(c,saved.id)).history).toHaveLength(2);
    const next = await absence(c);
    const pending = await submit(c,[next.meeting]);
    const race = await Promise.all([
      c.accounts.student.api.post(pending.path, { data: { version: 1, action: "edit", meetings: [next.meeting], files: pending.files, notes: "Changed" } }),
      c.accounts.instructor.api.post(pending.path, { data: { version: 1, action: "decide", meetings: [next.meeting], outcome: "approved" } }),
    ]);
    expect(race.map((r) => r.status()).sort()).toEqual([200,409]);
    const state = await current(c,pending.id);
    expect(state.version).toBe(2);
    expect(state.history).toHaveLength(2);
    if (state.items[0].status === "approved") expect(state.notes).toBe("");
    else {
      expect(state.items[0].status).toBe("pending");
      expect(state.notes).toBe("Changed");
    }
  });
});

test("a corrected presence blocks delayed excuse decisions and counts the meeting once in both histories", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const saved = await submit(c,[f.meeting]);
    const roster = await (await c.accounts.instructor.api.get(f.path + "/roster")).json();
    const person = roster.rows[0];
    expect((await c.accounts.instructor.api.post(f.path + "/correct", { data: {
      version: person.version, status: "present", reason: "other", note: "Synthetic makeup lab",
    } })).status()).toBe(200);
    expect((await c.accounts.instructor.api.post(saved.path, { data: {
      version: 1, action: "decide", meetings: [f.meeting], outcome: "approved",
    } })).status()).toBe(409);
    const state = await current(c,saved.id);
    expect(state.items[0]).toMatchObject({ status: "pending", corrected: true });
    const summary = await (await c.accounts.student.api.get("/api/attendance/summary")).json();
    expect(summary.courses.find((course: { id: string }) => course.id === c.course)).toMatchObject({ present: 1, excused: 0, absent: 0, total: 1, percentage: 100 });
    const history = await c.accounts.instructor.api.post(f.path + "/history", { data: { key: person.key } });
    expect(history.status()).toBe(200);
    expect((await history.json()).totals).toMatchObject({ present: 1, absent: 0 });
  });
});

test("approved excuses count toward attendance without consuming the allowance or exposing documents in history", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const saved = await submit(c,[f.meeting]);
    await c.db.query("insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences) values ($1,current_date-1,current_date+1,1)", [c.course]);
    expect((await c.accounts.instructor.api.post(saved.path, { data: { version: 1, action: "decide", meetings: [f.meeting], outcome: "approved" } })).status()).toBe(200);
    const summary = await (await c.accounts.student.api.get("/api/attendance/summary")).json();
    expect(summary.courses.find((course: { id: string }) => course.id === c.course)).toMatchObject({ excused: 1, absent: 0, total: 1, percentage: 100, warning: { index: 0 } });
    const mine = await (await c.accounts.student.api.get("/api/attendance/mine")).json();
    expect(mine.sessions.find((s: { meeting: string; in_history: boolean }) => s.meeting === f.meeting && s.in_history).status).toBe("excused");
    expect(JSON.stringify(mine)).not.toContain(saved.files[0]);
    const roster = await (await c.accounts.instructor.api.get(f.path + "/roster")).json();
    const history = await (await c.accounts.instructor.api.post(f.path + "/history", { data: { key: roster.rows[0].key } })).json();
    expect(history.totals).toMatchObject({ excused: 1, absent: 0 });
    expect(history.meetings).toHaveLength(1);
    expect(history.meetings[0].status).toBe("excused");
    const { rows: [period] } = await c.db.query(
      'select starts_on::text as start,ends_on::text as "end" from private.attendance_terms where course_id=$1', [c.course],
    );
    const file = await c.accounts.instructor.api.get(
      "/api/courses/" + c.course + "/report/export?" + new URLSearchParams(period),
    );
    expect(file.ok()).toBe(true);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(new Uint8Array(await file.body()).buffer);
    expect(book.worksheets[0].getCell("G7").value).toBe(1);
    expect(book.worksheets[0].getCell("J7").value).toBe(1);
    expect(book.worksheets[1].getCell("D5").value).toBe("M");
    expect(JSON.stringify(book.worksheets.map((sheet) => sheet.getRows(1, sheet.rowCount)?.map((r) => r.values))))
      .not.toContain(saved.files[0]);
  });
});

test("reopened meetings use the latest manual outcome and exclude unresolved late enrollment", async () => {
  await local(async (c) => {
    const f = await absence(c);
    const saved = await submit(c,[f.meeting]);
    expect((await c.accounts.instructor.api.post(saved.path, { data: {
      version: 1, action: "decide", meetings: [f.meeting], outcome: "approved",
    } })).status()).toBe(200);
    const opened = await c.accounts.instructor.api.post(`/api/meetings/${f.meeting}/attendance`, { data: { minutes: 30 } });
    expect(opened.status()).toBe(201);
    const path = "/api/attendance/" + (await opened.json()).id;
    for (const status of ["present", "absent"]) {
      const { rows } = await (await c.accounts.instructor.api.get(path + "/roster")).json();
      expect((await c.accounts.instructor.api.post(path + "/correct", { data: {
        version: rows[0].version, status, reason: "technical",
      } })).status()).toBe(200);
    }
    expect((await c.accounts.instructor.api.post(path + "/close", { data: {} })).status()).toBe(200);
    const summary = await (await c.accounts.student.api.get("/api/attendance/summary")).json();
    expect(summary.courses.find((course: { id: string }) => course.id === c.course)).toMatchObject({ present: 0, excused: 0, absent: 1, total: 1, percentage: 0 });
    const { rows } = await (await c.accounts.instructor.api.get(path + "/roster")).json();
    const history = await (await c.accounts.instructor.api.post(path + "/history", { data: { key: rows[0].key } })).json();
    expect(history.totals).toMatchObject({ present: 0, excused: 0, absent: 1 });
    expect(history.meetings).toHaveLength(1);
    expect(history.meetings[0].sessions).toHaveLength(2);
    const late = await c.addStudentAccount();
    const unresolved = await (await late.api.get("/api/attendance/summary")).json();
    expect(unresolved.courses.find((course: { id: string }) => course.id === c.course)).toMatchObject({ unregistered: 1, absent: 0, total: 0, percentage: null });
    expect((await listing(late.api)).absences).toEqual([]);
  });
});

test("student can open the mobile excuse form from an absence and submit a synthetic document", async ({ page }) => {
  page.setDefaultTimeout(6000);
  await local(async (c) => {
    const f = await absence(c);
    await page.setViewportSize({ width: 375, height: 812 });
    await c.accounts.student.signIn(page);
    await page.goto("/motivari");
    await page.getByRole("combobox", { name: "Curs", exact: true }).selectOption(c.course);
    await expect(page.getByRole("checkbox").first()).not.toBeChecked();
    await expect(page.getByLabel("Fotografiază documentul")).toHaveAttribute("capture", "environment");
    await page.goto("/orar");
    const history = page.getByRole("region", { name: "Istoricul prezențelor" });
    await history.locator("summary").filter({ hasText: "Demo lab" }).click();
    await history.getByRole("link", { name: "Solicită motivarea", exact: true }).click();
    await expect(page).toHaveURL(new RegExp("/motivari\\?.*meeting=" + f.meeting));
    await expect(page.getByRole("heading", { name: "Motivări", exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Curs", exact: true })).toHaveValue(c.course);
    await expect(page.getByRole("checkbox").first()).toBeChecked();
    await page.locator('input[type="file"]').first().setInputFiles({ name: "synthetic.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.getByRole("button", { name: "Trimite cererea", exact: true }).click();
    await expect(page.getByText("În așteptare", { exact: true }).first()).toBeVisible();
    const state = await listing(c.accounts.student.api);
    expect(state.requests).toHaveLength(1);
    expect(state.requests[0].items[0].meeting_id).toBe(f.meeting);
    expect(await page.evaluate(() => window.document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await c.accounts.instructor.signIn(page);
    await page.goto("/motivari");
    const article = page.locator(`[data-request="${state.requests[0].id}"]`);
    await article.getByRole("button", { name: "Aprobă toate", exact: true }).click();
    await expect(article.getByText("Aprobată", { exact: true }).first()).toBeVisible();
    await c.accounts.student.signIn(page);
    await page.goto("/motivari");
    await expect(page.getByText("Aprobată", { exact: true }).first()).toBeVisible();
  });
});
