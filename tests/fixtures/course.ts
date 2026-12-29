import { randomBytes, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, request, type APIRequestContext, type Page } from "@playwright/test";
import { Pool } from "pg";
const roles = ["admin", "instructor", "student", "secretariat"] as const;
type Role = (typeof roles)[number];

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing local test configuration: ${name}`);
  return value;
}

export async function setup(verify: (fixture: {
  authAdmin: ReturnType<typeof createClient>["auth"]["admin"];
  addStudent: () => Promise<APIRequestContext>;
  addStudentAccount: () => Promise<{ api: APIRequestContext; cookie: string; id: string }>;
  accounts: Record<Role, {
    id: string;
    email: string;
    api: APIRequestContext;
    cookie: string;
    data: ReturnType<typeof createServerClient>;
    signIn: (page: Page) => Promise<void>;
  }>;
  db: Pool;
  course: string;
  otherCourse: string;
  group: string;
  siblingGroup: string;
  otherGroup: string;
}) => Promise<void>, { enrollStudent = true } = {}) {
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
    async function provision(role: Role) {
      const email = `scheduling-${randomUUID()}@${role === "student" ? "ulbsibiu.ro" : "example.com"}`;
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
      const cookie = Array.from(cookies, ([name, value]) => `${name}=${value}`).join("; ");
      const api = await request.newContext({
        baseURL: "http://127.0.0.1:3100",
        extraHTTPHeaders: { cookie },
      });
      contexts.push(api);
      return {
        id, email, api, data, cookie,
        signIn: async (page: Page) => {
          await page.goto("/login");
          await page.getByLabel("Email").evaluate((input, value) => {
            (input as HTMLInputElement).value = value;
          }, email);
          await page.getByLabel("Parolă").evaluate((input, value) => {
            (input as HTMLInputElement).value = value;
          }, password);
          await page.getByRole("button", { name: "Autentificare" }).click();
          await expect(page).toHaveURL(/\/account$/);
        },
      };
    }

    for (const role of roles) accounts[role] = await provision(role);
    async function addStudentAccount() {
      const account = await provision("student");
      await db.query("insert into account_roles(user_id,role) values ($1,'student')", [account.id]);
      await db.query("insert into enrollments(course_id,group_id,student_id) values ($1,$2,$3)", [course,group,account.id]);
      return account;
    }
    async function addStudent() {
      return (await addStudentAccount()).api;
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
    if (enrollStudent) {
      await db.query(
        "insert into public.enrollments (course_id, group_id, student_id) values ($1, $2, $3)",
        [course, group, accounts.student.id],
      );
    }
    await verify({ addStudent, addStudentAccount, authAdmin: authAdmin.auth.admin, accounts, db, course, otherCourse, group, siblingGroup, otherGroup });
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
