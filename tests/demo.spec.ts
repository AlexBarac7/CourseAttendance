import { expect, test, type Locator } from "@playwright/test";

async function enterCredential(field: Locator, value: string) {
  // Playwright includes fill() arguments in failed action logs.
  await field.evaluate((input, credential) => {
    (input as HTMLInputElement).value = credential;
  }, value);
}

test("the public page links to the login form", async ({ page }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "ePrezent", exact: true })).toBeVisible();
  await expect(page.getByText("Portal Universitar", { exact: true })).toBeVisible();
  await expect(page.getByText("Prezența la curs, reinventată.")).toBeVisible();
  await page.getByRole("link", { name: "Autentificare" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Parolă")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Autentificare" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Acasă" })).toHaveAttribute("href", "/");
});

test("login is publicly reachable", { tag: "@production" }, async ({ request, baseURL }) => {
  if (process.env.SMOKE_BASE_URL) expect(new URL(baseURL!).protocol).toBe("https:");
  const response = await request.get("/login", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
});

test("the protected API rejects requests without a session", { tag: "@production" }, async ({ request }) => {
  const response = await request.get("/api/session", { maxRedirects: 0 });
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("the account page redirects an anonymous visitor to sign-in", async ({ request }) => {
  const response = await request.get("/account", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers().location, response.url()).pathname).toBe("/login");
});

test("an admin-created account signs in and signs out", async ({ page, context }) => {
  const { DEMO_EMAIL, DEMO_PASSWORD } = process.env;
  if (!DEMO_EMAIL || !DEMO_PASSWORD) throw new Error("Demo credentials are required.");

  await page.goto("/login");
  await enterCredential(page.getByLabel("Email"), DEMO_EMAIL);
  await page.getByLabel("Parolă").fill("invalid-password");
  await page.getByRole("button", { name: "Autentificare" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  // Finish the failed sign-in redirect before entering the second set of credentials.
  await page.waitForURL(/\/login\?error=credentials$/);
  expect((await page.request.get("/api/session")).status()).toBe(401);

  await enterCredential(page.getByLabel("Email"), DEMO_EMAIL);
  await enterCredential(page.getByLabel("Parolă"), DEMO_PASSWORD);
  await page.getByRole("button", { name: "Autentificare" }).click();
  await expect(page.getByRole("heading", { name: "Signed in" })).toBeVisible();
  const session = await page.request.get("/api/session");
  expect(session.status()).toBe(200);
  expect(session.headers()["cache-control"]).toContain("no-store");
  expect(await session.json()).toEqual({ authenticated: true });

  const sessionCookies = (await context.cookies()).filter(({ name }) => name.startsWith("sb-"));
  expect(sessionCookies.length).toBeGreaterThan(0);
  for (const { httpOnly, secure, sameSite } of sessionCookies) {
    expect(httpOnly).toBe(true);
    expect(secure).toBe(true);
    expect(sameSite).toBe("Lax");
  }

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/session")).status()).toBe(401);
});

test("health queries PostgreSQL", { tag: "@production" }, async ({ request }) => {
  const response = await request.get("/api/health", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toEqual({ status: "ok" });
});

test("health returns 503 when PostgreSQL is unreachable", async ({ request }) => {
  test.skip(Boolean(process.env.SMOKE_BASE_URL), "This check needs an isolated application instance.");
  const response = await request.get("http://127.0.0.1:3101/api/health");
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
});

test("the public footer follows the page content on desktop and mobile", async ({ page }) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 720 });
    for (const path of ["/", "/login"]) {
      await page.goto(path);
      const footer = page.getByRole("contentinfo");
      await expect(footer).toContainText("Portal Universitar");
      await expect(footer).toContainText(`© ${new Date().getFullYear()} ePrezent`);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(footer).toBeInViewport({ ratio: 1 });
      expect(await footer.evaluate(el => el.getBoundingClientRect().bottom)).toBeCloseTo(720, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
});

test("the login page explains sign-in errors in Romanian", async ({ page }) => {
  await page.goto("/login?error=credentials");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Verifică adresa de e-mail și parola.");
  await page.goto("/login?error=unavailable");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Autentificarea este indisponibilă momentan. Încearcă din nou în câteva minute.");
});

test("only the home page shows attendance highlights and the login form stays centered", async ({ page }) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 720 });
    for (const path of ["/", "/login"]) {
      await page.goto(path);
      for (const name of ["Prezență clară", "Validare securizată", "Evidență"]) {
        const heading = page.getByRole("heading", { name, exact: true });
        if (path === "/") await expect(heading).toBeVisible();
        else await expect(heading).toHaveCount(0);
      }
      const action = page.getByRole(path === "/" ? "link" : "button", { name: "Autentificare" });
      await expect(action).toBeInViewport({ ratio: 1 });
      if (path === "/login") {
        await expect(page.locator("form")).toHaveCount(1);
        await expect(page.getByLabel("Parolă")).toHaveAttribute("type", "password");
        const form = await page.locator("form").boundingBox();
        expect(form!.x + form!.width / 2).toBeCloseTo(width / 2, 0);
      }
    }
  }
});
