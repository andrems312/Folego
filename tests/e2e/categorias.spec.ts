import { expect, test, type Page } from "@playwright/test";
import { semearDemo } from "./_demo";

/**
 * Entrega 2.9 / F4-B2 — Gerenciamento de categorias em Config.
 * Seed demo: 6 categorias padrão (servicos=entrada; materiais/deslocamento/
 * ferramentas/impostos=saida; retirada=retirada), todas ativas.
 */
test.beforeEach(({ page }) => semearDemo(page));

// Seção "Categorias" (escopo por título) para não colidir com outras seções.
function grupo(page: Page, titulo: "Entradas" | "Saídas" | "Retiradas") {
  return page.getByRole("region", { name: titulo });
}

test("renderiza os três grupos de categorias", async ({ page }) => {
  await page.goto("/config");
  await expect(
    page.getByRole("heading", { name: "Categorias", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Entradas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saídas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Retiradas" })).toBeVisible();

  // Categorias padrão aparecem no grupo certo.
  await expect(grupo(page, "Saídas").getByText("Materiais")).toBeVisible();
  await expect(
    grupo(page, "Entradas").getByText("Serviços prestados"),
  ).toBeVisible();
  await expect(
    grupo(page, "Retiradas").getByText("Retirada pessoal"),
  ).toBeVisible();
});

test("cria categorias dos três tipos", async ({ page }) => {
  await page.goto("/config");

  for (const [tipo, nome, regiao] of [
    ["Entrada", "Comissões", "Entradas"],
    ["Saída", "Mão de obra", "Saídas"],
    ["Retirada", "Pró-labore", "Retiradas"],
  ] as const) {
    await page.getByLabel("Nome", { exact: true }).fill(nome);
    await page.getByRole("button", { name: tipo, exact: true }).click();
    await page.getByRole("button", { name: "Adicionar" }).click();
    await expect(page.getByText("Categoria criada.").first()).toBeVisible();
    await expect(grupo(page, regiao).getByText(nome)).toBeVisible();
  }
});

test("renomeia uma categoria (inline) com sucesso", async ({ page }) => {
  await page.goto("/config");
  await grupo(page, "Saídas")
    .getByRole("button", { name: "Renomear Materiais" })
    .click();

  const campo = page.getByLabel("Novo nome para Materiais");
  await expect(campo).toBeFocused();
  await campo.fill("Insumos");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();

  await expect(page.getByText("Categoria renomeada.")).toBeVisible();
  await expect(grupo(page, "Saídas").getByText("Insumos")).toBeVisible();
  await expect(grupo(page, "Saídas").getByText("Materiais")).toHaveCount(0);
});

test("cancela a renomeação mantém o nome original (Escape)", async ({ page }) => {
  await page.goto("/config");
  await grupo(page, "Saídas")
    .getByRole("button", { name: "Renomear Ferramentas" })
    .click();
  const campo = page.getByLabel("Novo nome para Ferramentas");
  await campo.fill("Equipamentos");
  await campo.press("Escape");

  await expect(page.getByLabel("Novo nome para Ferramentas")).toHaveCount(0);
  await expect(grupo(page, "Saídas").getByText("Ferramentas")).toBeVisible();
  await expect(grupo(page, "Saídas").getByText("Equipamentos")).toHaveCount(0);
});

test("erro de nome duplicado ao criar (mesmo tipo, caixa diferente)", async ({
  page,
}) => {
  await page.goto("/config");
  await page.getByLabel("Nome", { exact: true }).fill("materiais"); // já existe "Materiais" em saída
  await page.getByRole("button", { name: "Saída", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar" }).click();

  await expect(page.getByText(/já existe uma categoria/i)).toBeVisible();
  // Não criou: continua só uma "Materiais" nas saídas.
  await expect(
    grupo(page, "Saídas").getByText("Materiais", { exact: true }),
  ).toHaveCount(1);
});

test("mesmo nome é permitido em tipos diferentes", async ({ page }) => {
  await page.goto("/config");
  await page.getByLabel("Nome", { exact: true }).fill("Materiais"); // "Materiais" existe só em saída
  await page.getByRole("button", { name: "Entrada", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar" }).click();

  await expect(page.getByText("Categoria criada.")).toBeVisible();
  await expect(grupo(page, "Entradas").getByText("Materiais")).toBeVisible();
});

test("nome vazio não permite adicionar (botão desabilitado)", async ({ page }) => {
  await page.goto("/config");
  await expect(page.getByRole("button", { name: "Adicionar" })).toBeDisabled();
  await page.getByLabel("Nome", { exact: true }).fill("   ");
  await expect(page.getByRole("button", { name: "Adicionar" })).toBeDisabled();
});

test("desativar move a categoria para inativas e reativar a traz de volta", async ({
  page,
}) => {
  await page.goto("/config");
  const saidas = grupo(page, "Saídas");

  await saidas.getByRole("button", { name: "Desativar Impostos" }).click();
  await expect(page.getByText("Categoria desativada.")).toBeVisible();

  // Saiu das ativas.
  await expect(
    saidas.getByRole("button", { name: "Renomear Impostos" }),
  ).toHaveCount(0);

  // Aparece no disclosure de inativas.
  await saidas.getByText(/Mostrar inativas \(1\)/).click();
  await expect(saidas.getByText(/Impostos · inativa/)).toBeVisible();

  // Reativa: volta às ativas.
  await saidas.getByRole("button", { name: "Reativar Impostos" }).click();
  await expect(page.getByText("Categoria reativada.")).toBeVisible();
  await expect(
    saidas.getByRole("button", { name: "Renomear Impostos" }),
  ).toBeVisible();
});

test("categoria desativada continua identificando o histórico (não é apagada)", async ({
  page,
}) => {
  await page.goto("/config");
  // Desativa "Deslocamento/combustível" (m2 do demo "Combustível da semana" a usa).
  await grupo(page, "Saídas")
    .getByRole("button", { name: "Desativar Deslocamento/combustível" })
    .click();
  await expect(page.getByText("Categoria desativada.")).toBeVisible();

  // Nas movimentações (independe de período), a linha histórica mantém o nome
  // resolvido mesmo com a categoria inativa — o dado não foi removido do estado.
  await page.goto("/movimentacoes");
  const linha = page.locator("li", { hasText: "Combustível da semana" });
  await expect(linha).toBeVisible();
  await expect(linha.getByText(/Deslocamento\/combustível/)).toBeVisible();
});

test("estado vazio: tipo sem categorias ativas mostra convite, com inativas acessíveis", async ({
  page,
}) => {
  await page.goto("/config");
  const entradas = grupo(page, "Entradas");
  // Entradas tem só "Serviços prestados" (única ativa do tipo).
  await entradas
    .getByRole("button", { name: "Desativar Serviços prestados" })
    .click();
  await expect(page.getByText("Categoria desativada.")).toBeVisible();

  // Sem ativas: convite discreto.
  await expect(entradas.getByText(/Nenhuma categoria de entrada ativa/)).toBeVisible();
  // Mas as inativas seguem acessíveis (histórico preservado).
  await expect(entradas.getByText(/Mostrar inativas \(1\)/)).toBeVisible();
});

test("responsivo mobile: Config categorias sem overflow horizontal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/config");
  await expect(
    page.getByRole("heading", { name: "Categorias", exact: true }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
