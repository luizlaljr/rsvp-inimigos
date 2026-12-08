import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clearEvent, fixtureAdmin, localFixtures } from "../scripts/local-test-fixtures.mjs";

let fixtures: ReturnType<typeof localFixtures>;
let admin: Awaited<ReturnType<typeof fixtureAdmin>>;
let secondary: Awaited<ReturnType<typeof fixtureAdmin>>;

test.beforeAll(async () => {
  fixtures = localFixtures();
  await clearEvent(fixtures.pool);
  admin = await fixtureAdmin(fixtures.service,fixtures.pool,{ internal: true });
  secondary = await fixtureAdmin(fixtures.service,fixtures.pool,{ internal: true });
});
test.afterAll(async () => {
  if (!fixtures) return;
  await clearEvent(fixtures.pool);
  if (admin) await admin.cleanup();
  if (secondary) await secondary.cleanup();
  await fixtures.pool.end();
});
test.describe.configure({ mode: "serial" });

async function sendRsvp(page: Page, first: string, nick: string) {
  await page.getByLabel("Primeiro nome").fill(first);
  await page.getByLabel("Apelido").fill(nick);
  await page.locator("form").getByRole("button", { name: "Confirmar presença" }).click();
}

async function login(page: Page, fixture = admin) {
  await page.goto("/admin");
  await page.getByLabel("Telefone", { exact: true }).fill(fixture.phone);
  await page.getByLabel("Código de acesso", { exact: true }).fill(fixture.code);
  await page.getByRole("button", { name: "Acessar painel" }).click();
  await expect(page.getByRole("heading", { name: "Acompanhamento de confirmações" })).toBeVisible({ timeout: 15_000 });
}

test("19–20 · layout, fotos do sítio, mapas, acessibilidade e duas telas", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Festa de Fim de Ano do Inimigos da Bebida" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Gramado do sítio com palmeiras e a casa ao fundo" })).toBeVisible();
  await page.getByRole("button", { name: "Próxima foto" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("img", { name: "Piscina do sítio cercada por árvores" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pausar carrossel" })).toHaveCount(0);
  if (testInfo.project.name === "mobile") {
    await page.locator(".hero").evaluate((hero) => {
      const touch = (clientX: number) => new Touch({ identifier: 1, target: hero, clientX, clientY: 130 });
      hero.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(230)] }));
      hero.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [touch(100)] }));
    });
    await expect(page.getByRole("img", { name: "Vista aberta do gramado e das montanhas" })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href",
    "https://www.google.com/maps?q=-22.852596282958984,-43.827816009521484&z=17&hl=en");
  await expect(page.getByRole("link", { name: "Waze" })).toHaveAttribute("href",
    "https://waze.com/ul?ll=-22.852596282958984,-43.827816009521484&navigate=yes");
  await expect(page.getByLabel("Primeiro nome")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  expect((await page.goto("/sucesso"))?.status()).toBe(404);
  await page.goto("/admin");
  await expect(page.getByLabel("Código de acesso", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
});

test("02, 05–09 · confirmação, edição, reenvio e navegador compartilhado", async ({ page, browser }) => {
  await page.goto("/");
  await sendRsvp(page,"Célia","Estrela");
  await expect(page.getByRole("heading", { name: "Presença confirmada!" })).toBeVisible();
  const summary = page.locator(".summary-parts");
  await expect(summary.locator("dd").last()).toHaveText("1");
  await page.getByRole("button", { name: "Editar minha confirmação" }).click();
  await expect(page.getByLabel("Primeiro nome")).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Primeiro nome")).toBeFocused();
  await page.getByRole("button", { name: "Aumentar Acompanhantes de 8 anos ou mais" }).click();
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(summary.locator("dd").last()).toHaveText("2");
  const device = await page.evaluate(() => localStorage.getItem("inimigos-rsvp-device"));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { name: "Presença confirmada!" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("inimigos-rsvp-device"))).toBe(device);
  await page.context().clearCookies({ name: "rsvp_device" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Presença confirmada!" })).toBeVisible();
  expect((await page.context().cookies()).find((cookie) => cookie.name === "rsvp_device")?.value).toBe(device);
  await page.getByRole("button", { name: "Confirmar outra pessoa" }).click();
  let lost = true;
  await page.route("**/api/rsvp", async (route) => {
    const payload = route.request().postDataJSON();
    if (lost && payload?.action === "register") {
      lost = false;
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await sendRsvp(page,"Hugo","Pedra");
  await expect(page.getByRole("alert").filter({ hasText: "Falha de conexão" })).toBeVisible();
  await page.locator("form").getByRole("button", { name: "Confirmar presença" }).click();
  await expect(page.getByRole("heading", { name: "Presença confirmada!" })).toBeVisible();
  await expect(page.getByLabel("Confirmações neste navegador").locator("option")).toHaveCount(3);
  await page.getByLabel("Confirmações neste navegador").selectOption({ label: "Célia Estrela" });
  await expect(page.locator(".confirmation")).toContainText("Célia Estrela");
  await page.context().clearCookies({ name: "rsvp_edit" });
  await page.reload();
  await expect(page.getByLabel("Primeiro nome")).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar minha confirmação" })).toHaveCount(0);
  const other = await browser.newContext();
  try {
    const stranger = await other.newPage();
    await stranger.goto("/");
    await sendRsvp(stranger,"CÉLIA","estrela");
    await expect(stranger.getByRole("status").filter({ hasText: "Já existe uma solicitação" })).toBeVisible();
    await expect(stranger.getByText("Célia Estrela", { exact: true })).toHaveCount(0);
  } finally { await other.close(); }
});

test("08, 12–13, 15–16, 18, 20–21 · sessão, Realtime, modais e cópia de todos", async ({ page, browser }) => {
  const denied = await page.request.post("/api/admin/login", {
    data: { phone: admin.phone, code: "valor-ficticio-invalido" }, headers: { Origin: "https://origem.invalid" },
  });
  expect(denied.status()).toBe(403);
  await page.goto("/admin");
  await page.getByLabel("Telefone", { exact: true }).fill(admin.phone);
  await page.getByLabel("Código de acesso", { exact: true }).fill("valor-ficticio-invalido");
  await page.getByRole("button", { name: "Acessar painel" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Telefone ou código inválido" })).toBeVisible();
  await login(page, secondary);
  await expect(page.getByRole("status", { name: "" }).filter({ hasText: "Ao vivo" })).toBeVisible({ timeout: 12_000 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Acompanhamento de confirmações" })).toBeVisible();
  const persisted = (await page.context().cookies()).find((cookie) => cookie.name === "admin_refresh");
  expect(persisted?.httpOnly).toBe(true);
  expect(persisted?.expires).toBeGreaterThan(Date.now() / 1000 + 14 * 86400);
  const resumed = await browser.newContext({ storageState: await page.context().storageState() });
  try {
    const tab = await resumed.newPage();
    await tab.goto("/admin");
    await expect(tab.getByRole("heading", { name: "Acompanhamento de confirmações" })).toBeVisible();
  } finally { await resumed.close(); }
  await expect(page.getByText("Ao vivo", { exact: true })).toBeVisible();
  const publicContext = await browser.newContext();
  try {
    const visitor = await publicContext.newPage();
    await visitor.goto("/");
    await sendRsvp(visitor,"Bianca","Riacho");
    await expect(page.getByRole("rowheader", { name: "Bianca Riacho" })).toBeVisible({ timeout: 10_000 });
    const bianca = page.locator("tr").filter({ has: page.getByRole("rowheader", { name: "Bianca Riacho" }) });
    await expect(bianca).toContainText("Convidado");
    await page.getByRole("button", { name: "Ações de Bianca Riacho" }).click();
    const edit = page.getByRole("dialog");
    await edit.getByLabel("Classificação").selectOption({ label: "Sócio" });
    await edit.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(edit).toHaveCount(0);
    await expect(bianca).toContainText("Sócio");
    await page.context().setOffline(true);
    await expect(page.getByText("Offline", { exact: true })).toBeVisible();
    await sendRsvpAfterFirst(visitor);
    await page.context().setOffline(false);
    await expect(page.getByRole("rowheader", { name: "Nuno Girassol" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Ao vivo", { exact: true })).toBeVisible({ timeout: 15_000 });
  } finally { await publicContext.close(); }

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.getByPlaceholder("Buscar por nome ou apelido").fill("Bianca");
  await expect(page.getByRole("rowheader", { name: "Nuno Girassol" })).toHaveCount(0);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: (text: string) => { document.body.dataset.copied = text; return Promise.resolve(); } },
  }));
  await page.getByRole("button", { name: "Copiar relação de confirmados" }).click();
  await expect(page.getByText("Copiado para a área de transferência!")).toBeVisible();
  expect(await page.locator("body").getAttribute("data-copied")).toContain("Nuno Girassol");
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => Promise.reject(new Error("permissão negada")) },
  }));
  await page.getByRole("button", { name: "Copiar relação de confirmados" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível copiar" })).toBeVisible();
  await expect(page.getByText("Copiado para a área de transferência!")).toHaveCount(0);
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Ações", exact: true }).click();
  await page.getByRole("button", { name: "Configurar evento" }).click();
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await modal.getByLabel("Aceitar confirmações").uncheck();
  await modal.getByRole("button", { name: "Salvar configurações" }).click();
  await expect(page.getByText("RSVP encerrado", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "RSVP encerrado" })).toBeVisible();
  await page.goto("/admin");
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { name: "Área administrativa" })).toBeVisible();
  await login(page, secondary);
  await fixtures.pool.query(
    "update public.admin_sessions set authenticated_at=now()-interval '361 hours',expires_at=now()-interval '1 hour' where user_id=$1",
    [secondary.userId],
  );
  expect((await page.request.get("/api/admin")).status()).toBe(401);

  const origin = new URL(page.url()).origin;
  const attempts = await Promise.all(Array.from({ length: 9 }, () => page.request.post("/api/admin/login", {
      data: { phone: "+5500980400031", code: "valor-ficticio-invalido" }, headers: { Origin: origin },
  })));
  expect(attempts.map((response) => response.status()).sort()).toEqual([...Array<number>(8).fill(401), 429]);
});

async function sendRsvpAfterFirst(page: Page) {
  await page.getByRole("button", { name: "Confirmar outra pessoa" }).click();
  await sendRsvp(page,"Nuno","Girassol");
  await expect(page.getByRole("heading", { name: "Presença confirmada!" })).toBeVisible();
}
