import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { semearDemo } from "./_demo";

/**
 * Entrega 3.0-C — Exportação de backup (Config → Seus dados).
 * Usa o contrato da 3.0-B (`serializarBackup`) e dispara o download local.
 */
test.beforeEach(({ page }) => semearDemo(page));

function dataHojeArquivo(): string {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

async function exportar(page: Page) {
  const espera = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar backup" }).click();
  const download = await espera;
  const conteudo = readFileSync(await download.path(), "utf8");
  return { download, conteudo };
}

test("exporta um backup com o estado atual e nome datado", async ({ page }) => {
  await page.goto("/config");
  const { download, conteudo } = await exportar(page);

  // Nome do arquivo amigável e datado.
  expect(download.suggestedFilename()).toBe(
    `folego-backup-${dataHojeArquivo()}.json`,
  );

  // Conteúdo respeita o contrato de backup (3.0-B).
  const backup = JSON.parse(conteudo);
  expect(backup).toMatchObject({
    app: "folego",
    tipo: "backup",
    versaoBackup: 1,
    schema: 3,
  });
  expect(typeof backup.exportadoEm).toBe("string");

  // Estado exportado == estado atual (movimentações e categorias do demo presentes).
  const descricoes = backup.estado.movimentacoes.map(
    (m: { descricao?: string }) => m.descricao,
  );
  expect(descricoes).toContain("Instalação elétrica — cliente Marcos");
  expect(backup.estado.categorias.length).toBeGreaterThanOrEqual(6);

  // Feedback de sucesso.
  await expect(page.getByText("Backup exportado.")).toBeVisible();
});

test("o backup reflete uma alteração da sessão (estado atual, não o seed)", async ({
  page,
}) => {
  await page.goto("/config");

  // Cria uma categoria nova e confirma que o backup a inclui.
  await page.getByLabel("Nome", { exact: true }).fill("Consultoria de teste");
  await page.getByRole("button", { name: "Entrada", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByText("Categoria criada.").first()).toBeVisible();

  const { conteudo } = await exportar(page);
  const backup = JSON.parse(conteudo);
  const nomes = backup.estado.categorias.map((c: { nome: string }) => c.nome);
  expect(nomes).toContain("Consultoria de teste");
});

test("exportar não pede confirmação destrutiva nem altera os dados", async ({
  page,
}) => {
  await page.goto("/config");
  await exportar(page); // baixa direto, sem Sheet de confirmação

  // Dados intactos: Categorias e a ação de recomeçar seguem presentes.
  await expect(
    page.getByRole("heading", { name: "Categorias", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Recomeçar do zero" }),
  ).toBeVisible();
});

test("responsivo mobile: exportar backup sem overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/config");
  await expect(
    page.getByRole("button", { name: "Exportar backup" }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
