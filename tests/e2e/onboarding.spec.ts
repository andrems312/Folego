import { expect, test } from "@playwright/test";
import { semearDemo } from "./_demo";

/**
 * Entrega 2.9 / Etapa C — Onboarding de primeiro uso.
 * Usuário NOVO = localStorage vazio (sem seed): o gate mostra o onboarding.
 */

test("usuário novo conclui o onboarding e entra na Home com seus números", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: /Vamos partir dos seus números/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Começar" }).click();

  await expect(
    page.getByRole("heading", { name: /Quanto você tem hoje no caixa/ }),
  ).toBeVisible();
  await page.getByLabel("Dinheiro no caixa hoje").fill("2.000,00");
  await page.getByRole("button", { name: "Continuar" }).click();

  // Confirmação antes de concluir.
  await expect(page.getByRole("heading", { name: "Tudo certo?" })).toBeVisible();
  await expect(page.getByText(/R\$\s*2\.000,00/)).toBeVisible();
  await page.getByRole("button", { name: "Concluir" }).click();

  // Home real: "Livre pra usar" = saldo (sem lançamentos, margem 0) = R$ 2.000,00.
  await expect(page.getByText("Livre pra usar").first()).toBeVisible();
  await expect(page.getByText(/R\$\s*2\.000,00/).first()).toBeVisible();
  // O onboarding sumiu.
  await expect(page.getByRole("button", { name: "Começar" })).toHaveCount(0);
});

test("margem opcional reduz o 'Livre pra usar'", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Começar" }).click();
  await page.getByLabel("Dinheiro no caixa hoje").fill("2.000,00");
  await page.getByLabel("Folga de segurança (opcional)").fill("500,00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Concluir" }).click();

  // 2.000 − 0 comprometido − 500 margem = 1.500.
  await expect(page.getByText(/R\$\s*1\.500,00/).first()).toBeVisible();
});

test("saldo inválido mostra erro e não avança para a confirmação", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Começar" }).click();
  await page.getByLabel("Dinheiro no caixa hoje").fill("abc");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByText(/Informe um valor válido/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tudo certo?" })).toHaveCount(0);
});

test("onboarding concluído persiste após recarregar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Começar" }).click();
  await page.getByLabel("Dinheiro no caixa hoje").fill("1.000,00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Concluir" }).click();
  await expect(page.getByText("Livre pra usar").first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Começar" })).toHaveCount(0);
  await expect(page.getByText(/R\$\s*1\.000,00/).first()).toBeVisible();
});

test("usuário existente (demo) NÃO vê o onboarding", async ({ page }) => {
  await semearDemo(page);
  await page.goto("/");
  await expect(page.getByText("Livre pra usar").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Começar" })).toHaveCount(0);
});

test("usuário v1 migrado NÃO vê o onboarding (vai direto aos dados)", async ({
  page,
}) => {
  await page.addInitScript(
    (valor: string) => {
      try {
        window.localStorage.setItem("folego:estado:v1", valor);
      } catch {
        /* ignore */
      }
    },
    JSON.stringify({
      versao: 1,
      estado: {
        config: { saldoAbertura: 777_700, margemSeguranca: 0 },
        movimentacoes: [],
        reservas: [],
      },
    }),
  );
  await page.goto("/");
  await expect(page.getByText(/R\$\s*7\.777,00/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Começar" })).toHaveCount(0);
});

test("onboarding responsivo no mobile sem overflow horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Começar" }).click();
  await page.getByLabel("Dinheiro no caixa hoje").fill("2.000,00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Concluir" }).click();
  await expect(page.getByText("Livre pra usar").first()).toBeVisible();

  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
