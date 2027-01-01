import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { setup } from "./fixtures/course";

test.skip(Boolean(process.env.SMOKE_BASE_URL), "Local PostgreSQL required");

test("reports require an assigned instructor and a valid period", async ({ request }) => {
  await setup(async ({ accounts, course, otherCourse }) => {
    const path = "/api/courses/" + course + "/report";
    expect((await request.get(path)).status()).toBe(401);
    for (const role of ["admin", "student", "secretariat"] as const) {
      expect((await accounts[role].api.get(path)).status()).toBe(403);
    }
    const api = accounts.instructor.api;
    expect((await api.get("/api/courses/" + otherCourse + "/report")).status()).toBe(403);
    expect((await api.get(path + "?start=2027-02-30&end=2027-03-01")).status()).toBe(400);
    expect((await api.get(path + "?start=2027-03-01&end=2027-02-01")).status()).toBe(400);
    expect((await api.get(path + "?start=2027-03-01")).status()).toBe(400);
    const custom = await (await api.get(path + "?start=2027-01-01&end=2027-03-01")).json();
    expect(custom.report.allowed).toBeNull();
    expect(custom.report.groups[0].students[0].totals.situation).toBe("undetermined");
  });
});

for (const mobile of [false, true]) {
  test("report filters and corrections retain context on " + (mobile ? "mobile" : "desktop"), async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await setup(async ({ db, accounts, course, group, siblingGroup }) => {
      const teacher = accounts.instructor;
      const meeting = randomUUID();
      await db.query(
        `insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences)
         values($1,current_date-5,current_date+5,0)`, [course],
      );
      await db.query(
        `insert into roster_entries(course_id,group_id,matriculation_number,full_name,email)
         values($1,$2,'001','Ana Demo','ana@ulbsibiu.ro'),($1,$3,'002','Dan Demo','dan@ulbsibiu.ro')`,
        [course, group, siblingGroup],
      );
      await db.query(
        "insert into meetings(id,course_id,group_id,series_id,starts_at) values ($1,$2,$3,$1,now()-interval '11 minutes')",
        [meeting, course, group],
      );
      const opened = await teacher.api.post("/api/meetings/" + meeting + "/attendance", { data: { minutes: 25 } });
      expect(opened.status()).toBe(201);
      const { id } = await opened.json();
      await teacher.api.post("/api/attendance/" + id + "/close", { data: {} });
      await teacher.signIn(page);
      await page.goto("/orar");
      if (!mobile) await expect(page.getByRole("link", { name: "Rapoarte" })).toBeVisible();
      await page.getByRole("button", { name: "Demo lab" }).click();
      await page.getByRole("link", { name: "Vezi raportul" }).click();
      await expect(page.getByLabel("Disciplina")).toHaveValue(course);
      await expect(page.getByRole("button", { name: /Total studenți/ })).toContainText("3");
      await page.getByLabel("Subgrupa", { exact: true }).selectOption(group);
      await page.getByLabel("Caută student").fill("001");
      await page.getByRole("button", { name: /Sub prag momentan/ }).click();
      await expect(page.getByRole("button", { name: /Total studenți/ })).toContainText("2");
      await expect(page.getByRole("row")).toHaveCount(2);
      await page.getByRole("button", { name: "Ana Demo" }).click();
      const panel = page.getByRole("dialog");
      await expect(panel).toBeVisible();
      if (mobile) expect((await panel.boundingBox())?.width).toBe(390);
      await panel.getByText("Modifică prezența", { exact: true }).click();
      await panel.getByLabel("Stare nouă").selectOption("present");
      await expect(panel.getByLabel("Motiv vizibil studentului")).toHaveJSProperty("required", true);
      await panel.getByLabel("Motiv vizibil studentului").selectOption("technical");
      await panel.getByRole("button", { name: "Salvează modificarea" }).click();
      await expect(panel.getByText("Prag atins până acum", { exact: true })).toBeVisible();
      await panel.getByRole("button", { name: "Închide istoricul" }).click();
      await expect(page.getByRole("button", { name: /Prag atins până acum/ })).toContainText("1");
      await expect(page.getByRole("row")).toHaveCount(1);
      await page.getByRole("button", { name: /Total studenți/ }).click();
      await expect(page.getByLabel("Caută student")).toHaveValue("001");
      await expect(page.getByLabel("Subgrupa", { exact: true })).toHaveValue(group);
      await expect(page.getByRole("row")).toHaveCount(2);
      await expect(page.getByRole("region", { name: "Export Excel" })).toContainText("3 studenți");
      await expect(page.getByRole("button", { name: "Descarcă Excel" })).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  });
}

test("a report correction cannot overwrite a newer decision on a reopened meeting", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const teacher = accounts.instructor.api;
    const meeting = randomUUID();
    await db.query(
      "insert into meetings(id,course_id,group_id,series_id,starts_at) values ($1,$2,$3,$1,now()-interval '11 minutes')",
      [meeting, course, group],
    );
    await db.query(
      "insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences) values($1,current_date-2,current_date+2,1)",
      [course],
    );
    const open = async () => {
      const result = await teacher.post("/api/meetings/" + meeting + "/attendance", { data: { minutes: 25 } });
      const { id } = await result.json();
      const path = "/api/attendance/" + id;
      expect((await teacher.post(path + "/close", { data: {} })).ok()).toBe(true);
      return path;
    };
    const first = await open();
    const response = await teacher.get("/api/courses/" + course + "/report");
    const { report } = await response.json();
    const entry = report.groups.find((g: { id: string }) => g.id === group).students[0].entries[0];
    const { row } = await (await teacher.get(first + "/roster?key=" + entry.key)).json();
    const second = await open();
    const { rows } = await (await teacher.get(second + "/roster")).json();
    const saved = await teacher.post(second + "/correct", {
      data: { version: rows[0].version, status: "present", reason: "technical" },
    });
    expect(saved.ok()).toBe(true);
    const stale = await teacher.post(first + "/correct", {
      data: { version: row.version, status: "late", reason: "technical", outcomeVersion: entry.outcomeVersion },
    });
    expect(stale.status()).toBe(409);
    const latest = await (await teacher.get("/api/courses/" + course + "/report")).json();
    expect(latest.report.groups.find((g: { id: string }) => g.id === group).students[0].entries[0].status).toBe("present");
  });
});

test("a long report keeps its last row accessible and the export count independent of filters", async ({ page }) => {
  await setup(async ({ db, accounts, course, group }) => {
    await db.query(
      `insert into roster_entries(course_id,group_id,matriculation_number,full_name,email)
       select $1,$2,n::text,'Demo ' || n,'demo' || n || '@ulbsibiu.ro' from generate_series(100,139) n`,
      [course, group],
    );
    await accounts.instructor.signIn(page);
    await page.goto("/rapoarte?course=" + course);
    await page.getByLabel("Semestrul sau perioada").selectOption("custom");
    await page.getByLabel("De la", { exact: true }).fill("2026-01-01");
    await page.getByLabel("Până la").fill("2026-12-31");
    await page.getByRole("button", { name: "Aplică perioada" }).click();
    const table = page.getByRole("region", { name: "Tabelul studenților" });
    await expect(table.getByRole("row")).toHaveCount(42);
    const last = table.getByRole("row").last().getByRole("button");
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Închide istoricul" }).click();
    await page.getByLabel("Caută student").fill("Demo 139");
    await expect(table.getByRole("row")).toHaveCount(2);
    await expect(page.getByRole("region", { name: "Export Excel" })).toContainText("41 studenți");
  });
});
