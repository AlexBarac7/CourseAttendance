import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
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
    const download = path + "/export?start=2027-01-01&end=2027-02-01";
    expect((await request.get(download)).status()).toBe(401);
    for (const role of ["admin", "student", "secretariat"] as const) {
      expect((await accounts[role].api.get(download)).status()).toBe(403);
    }
    const api = accounts.instructor.api;
    expect((await api.get(download.replace(course, otherCourse))).status()).toBe(403);
    expect((await api.get(path + "/export")).status()).toBe(400);
    expect((await api.get(download.replace("2027-01-01", "2027-02-30"))).status()).toBe(400);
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
        `insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences,academic_year,semester)
         values($1,current_date-5,current_date+5,0,'Demo academic year','Demo semester')`, [course],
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
      const headings = page.getByRole("columnheader");
      const splitWords = await headings.evaluateAll((cells) => cells.flatMap((cell) => {
        const node = cell.firstChild!;
        const range = document.createRange();
        return [...cell.textContent!.matchAll(/\S+/g)].filter((word) => {
          range.setStart(node, word.index!);
          range.setEnd(node, word.index! + word[0].length);
          return range.getClientRects().length > 1;
        }).map((word) => word[0]);
      }));
      expect(splitWords).toEqual([]);
      const badgeLines = await page.locator("tbody td:last-child span").evaluateAll((badges) =>
        badges.map((badge) => {
          const range = document.createRange();
          range.selectNodeContents(badge);
          return range.getClientRects().length;
        }),
      );
      expect(badgeLines).toHaveLength(3);
      expect(Math.max(...badgeLines)).toBeLessThanOrEqual(2);
      await page.getByLabel("Semigrupa", { exact: true }).selectOption(group);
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
      const save = panel.getByRole("button", { name: "Salvează modificarea" });
      await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
      await save.hover();
      await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(save).toHaveCSS("background-color", "rgb(67, 56, 202)");
      await save.click();
      await expect(panel.getByText("Prag atins până acum", { exact: true })).toBeVisible();
      await panel.getByRole("button", { name: "Închide istoricul" }).click();
      await expect(page.getByRole("button", { name: /Prag atins până acum/ })).toContainText("1");
      await expect(page.getByRole("row")).toHaveCount(1);
      await page.getByRole("button", { name: /Total studenți/ }).click();
      await expect(page.getByLabel("Caută student")).toHaveValue("001");
      await expect(page.getByLabel("Semigrupa", { exact: true })).toHaveValue(group);
      await expect(page.getByRole("row")).toHaveCount(2);
      await expect(page.getByRole("region", { name: "Export Excel" })).toContainText("3 studenți");
      const [download] = await Promise.all([
        page.waitForEvent("download"), page.getByRole("button", { name: "Descarcă Excel" }).click(),
      ]);
      const book = new ExcelJS.Workbook();
      await book.xlsx.readFile(await download.path());
      const [summary, detail] = book.worksheets;
      expect(summary.rowCount).toBe(9);
      expect(summary.getCell("A2").text).toContain("Demo academic year");
      expect(summary.getCell("A2").text).toContain("Demo semester");
      expect(summary.getCell("A8").text).not.toContain(accounts.student.id.slice(0, 8));
      expect(summary.getCell("B7").value).toBe("001");
      expect(summary.getCell("L7").value).toBe("Prag atins până acum");
      expect(summary.getCell("B9").value).toBe("002");
      expect(detail.getCell("D5").value).toBe("P");
      expect(JSON.stringify(summary.getRows(1, 9)?.map((row) => row.values))).not.toContain("@ulbsibiu.ro");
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

test("an export racing a correction keeps one result across both sheets and independent subgroup thresholds", async () => {
  await setup(async ({ accounts, db, course, group, siblingGroup }) => {
    const teacher = accounts.instructor.api;
    const { rows: [period] } = await db.query(
      `insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences)
       values($1,current_date-7,current_date+7,1) returning starts_on::text as start, ends_on::text as "end"`,
      [course],
    );
    await db.query(
      `insert into roster_entries(course_id,group_id,matriculation_number,full_name,email)
       values($1,$2,'001','Demo A','demoa@ulbsibiu.ro'),($1,$3,'002','Demo B','demob@ulbsibiu.ro')`,
      [course, group, siblingGroup],
    );
    async function closeLab(groupId: string, minutes: number) {
      const meeting = randomUUID();
      await db.query(
        "insert into meetings(id,course_id,group_id,series_id,starts_at) values ($1,$2,$3,$1,now()-$4*interval '1 minute')",
        [meeting, course, groupId, minutes],
      );
      const response = await teacher.post("/api/meetings/" + meeting + "/attendance", { data: { minutes: 25 } });
      expect(response.status()).toBe(201);
      const path = "/api/attendance/" + (await response.json()).id;
      expect((await teacher.post(path + "/close", { data: {} })).ok()).toBe(true);
      return path;
    }
    await closeLab(group, 13);
    const path = await closeLab(group, 11);
    await closeLab(siblingGroup, 10);
    const roster = await (await teacher.get(path + "/roster")).json();
    const row = roster.rows.find((person: { name: string }) => person.name === "Demo A");
    const exportPath = "/api/courses/" + course + "/report/export?" + new URLSearchParams(period);
    const [download, correction] = await Promise.all([
      teacher.get(exportPath),
      teacher.post(path + "/correct", { data: {
        version: row.version, status: "present", reason: "technical", note: "Private synthetic note",
      } }),
    ]);
    expect(correction.ok()).toBe(true);
    async function verify(response: typeof download) {
      expect(response.ok()).toBe(true);
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(new Uint8Array(await response.body()).buffer);
      const [summary, detail] = book.worksheets;
      expect(summary.getCell("D7").value).toBe(2);
      expect(summary.getCell("K7").value).toBe(1);
      expect(summary.getCell("D8").value).toBe(1);
      expect(summary.getCell("K8").value).toBe(0);
      expect(detail.getCell("D5").value).toBe("A");
      const present = detail.getCell("E5").value === "P";
      expect(detail.getCell("E5").value).toBe(present ? "P" : "A");
      expect(summary.getCell("J7").value).toBe(present ? 1 : 0);
      expect(summary.getCell("H7").value).toBe(present ? 1 : 2);
      expect(summary.getCell("L7").value).toBe(present ? "Prag atins până acum" : "Sub prag momentan");
      expect(JSON.stringify(book.worksheets.map((sheet) => sheet.getRows(1, sheet.rowCount)?.map((r) => r.values))))
        .not.toMatch(/Private synthetic note|@ulbsibiu\.ro/);
      return present;
    }
    await verify(download);
    expect(await verify(await teacher.get(exportPath))).toBe(true);
    const history = await (await teacher.post(path + "/history", { data: { key: row.key } })).json();
    expect(history.totals).toMatchObject({ held: 2, recognized: 1, absent: 1, minimum: 1 });
  }, { enrollStudent: false });
});

test("overlapping terms and scheduled labs without a session do not create a final result", async () => {
  await setup(async ({ accounts, db, course, group }) => {
    const teacher = accounts.instructor.api;
    const { rows: [period] } = await db.query(
      `insert into private.attendance_terms(course_id,starts_on,ends_on,allowed_absences)
       values($1,current_date-4,current_date+4,1),($1,current_date-2,current_date+2,2)
       returning starts_on::text as start,ends_on::text as "end"`, [course],
    );
    await db.query(
      `insert into meetings(course_id,group_id,series_id,starts_at)
       values ($1,$2,$2,now()-interval '1 day'),($1,$2,$2,now()+interval '1 day')`, [course, group],
    );
    const path = "/api/courses/" + course + "/report";
    const automatic = await (await teacher.get(path)).json();
    expect(automatic.report).toBeNull();
    const params = "?" + new URLSearchParams(period);
    const { report } = await (await teacher.get(path + params)).json();
    const subgroup = report.groups.find((item: { id: string }) => item.id === group);
    expect(subgroup.pending).toHaveLength(1);
    expect(subgroup.meetings).toHaveLength(0);
    expect(subgroup.students[0].totals).toMatchObject({ held: 0, minimum: null, absent: 0, situation: "undetermined" });
    const file = await teacher.get(path + "/export" + params);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(new Uint8Array(await file.body()).buffer);
    expect(book.worksheets[0].getCell("K7").text).toBe("—");
    expect(book.worksheets[0].getCell("L7").text).toBe("De verificat");
  });
});
