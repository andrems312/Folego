import { expect, test } from "@playwright/test";
import { semearDemo } from "./_demo";

/**
 * Entrega 2.9 / Etapa D — Configurações.
 * Seed demo: margem R$ 1.000,00; "Livre pra usar" R$ 1.330,00.
 */
test.beforeEach(({ page }) => semearDemo(page));

test("acessa Configurações pelo masthead (desktop)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Configurações" }).click();
  await expect(page).toHaveURL(/\/config$/);
  await expect(
    page.getByRole("heading", { name: "Folga de segurança" }),
  ).toBeVisible();
});

test("ajusta a folga: prévia ao vivo, salva e o 'Livre pra usar' reflete", async ({
  page,
}) => {
  await page.goto("/config");

  const campo = page.getByLabel("Valor da folga");
  await expect(campo).toHaveValue("1.000,00"); // margem atual do demo

  await campo.fill("500,00");
  // Prévia ao vivo: 4.280 − 1.950 comprometido − 500 = 1.830,00.
  await expect(page.getByText(/R\$\s*1\.830,00/)).toBeVisible();

  await page.getByRole("button", { name: "Salvar folga" }).click();
  await expect(page.getByText("Folga de segurança atualizada.")).toBeVisible();

  // Na Visão geral, o "Livre pra usar" passou a R$ 1.830,00.
  await page.getByRole("link", { name: "Visão geral" }).first().click();
  await expect(
    page
      .getByText("Livre pra usar", { exact: true })
      .locator("xpath=following-sibling::p[1]"),
  ).toHaveText(/1\.830,00/);
});

test("botão salvar fica desabilitado quando a folga não muda", async ({ page }) => {
  await page.goto("/config");
  await expect(page.getByRole("button", { name: "Salvar folga" })).toBeDisabled();
  await page.getByLabel("Valor da folga").fill("250,00");
  await expect(page.getByRole("button", { name: "Salvar folga" })).toBeEnabled();
});

test("folga inválida mostra erro ao vivo e mantém o salvar desabilitado", async ({
  page,
}) => {
  await page.goto("/config");
  await page.getByLabel("Valor da folga").fill("abc");
  await expect(page.getByText(/Informe um valor válido/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar folga" })).toBeDisabled();
});

test("recomeçar do zero é confirmado e leva ao onboarding", async ({ page }) => {
  await page.goto("/config");
  await page.getByRole("button", { name: "Recomeçar do zero" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/não pode ser desfeita/i)).toBeVisible();
  await dialog.getByRole("button", { name: "Apagar e recomeçar" }).click();

  // Zera e reabre o onboarding; os dados do demo somem.
  await expect(
    page.getByRole("heading", { name: /Vamos partir dos seus números/ }),
  ).toBeVisible();
  await expect(page.getByText(/Material.*fornecedor/)).toHaveCount(0);
});

test("cancelar a confirmação não apaga nada", async ({ page }) => {
  await page.goto("/config");
  await page.getByRole("button", { name: "Recomeçar do zero" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Continua em Configurações, dados intactos.
  await expect(
    page.getByRole("heading", { name: "Folga de segurança" }),
  ).toBeVisible();
});

test("tem seção de aparência com alternância de tema", async ({ page }) => {
  await page.goto("/config");
  await expect(page.getByRole("heading", { name: "Aparência" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Mudar para tema/ }).first(),
  ).toBeVisible();
});

test("acessa Configurações pelo menu 'Mais' (mobile), sem overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Mais" }).click();
  await page.getByRole("link", { name: "Configurações" }).click();
  await expect(page).toHaveURL(/\/config$/);
  await expect(
    page.getByRole("heading", { name: "Folga de segurança" }),
  ).toBeVisible();

  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
