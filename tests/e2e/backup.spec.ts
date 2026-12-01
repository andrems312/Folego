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

/* ======================================================================
 * 3.0-D3 — Importação / restauração
 * ==================================================================== */

// Estado DIFERENTE do demo, para provar a substituição integral.
const ESTADO_IMPORTADO = {
  config: { saldoAbertura: 500_000, margemSeguranca: 0, onboardingConcluido: true },
  reservas: [{ id: "rb", nome: "Reserva importada", saldoAtual: 10_000 }],
  categorias: [
    { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: true },
    { id: "materiais", nome: "Materiais", tipo: "saida", ativa: true },
    { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: true },
  ],
  movimentacoes: [
    { id: "imp1", tipo: "saida", valor: 7_000, data: "2026-05-10", categoriaId: "materiais", status: "pendente", descricao: "Compra importada" },
  ],
};

function textoBackup(
  estado: unknown,
  exportadoEm = "2026-05-20T10:00:00.000Z",
  over: Record<string, unknown> = {},
): string {
  return JSON.stringify({
    app: "folego",
    tipo: "backup",
    versaoBackup: 1,
    exportadoEm,
    schema: 3,
    estado,
    ...over,
  });
}

async function selecionarArquivo(page: Page, conteudo: string, nome = "folego-backup.json") {
  await page.locator('input[type="file"]').setInputFiles({
    name: nome,
    mimeType: "application/json",
    buffer: Buffer.from(conteudo),
  });
}

test("importa um backup válido, confirma a substituição e persiste após reload", async ({
  page,
}) => {
  await page.goto("/config");
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO));

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Restaurar backup")).toBeVisible();
  await dialog.getByRole("button", { name: "Substituir meus dados" }).click();
  await expect(page.getByText(/Backup restaurado e salvo/)).toBeVisible();

  // Substituição integral: vê os dados do backup, não os do demo.
  await page.getByRole("link", { name: "Movimentações" }).first().click();
  await expect(page.getByText("Compra importada")).toBeVisible();
  await expect(
    page.getByText("Instalação elétrica — cliente Marcos"),
  ).toHaveCount(0);

  // Persiste após reload.
  await page.reload();
  await expect(page.getByText("Compra importada")).toBeVisible();
});

test("a prévia mostra data (pt-BR) e contagens corretas", async ({ page }) => {
  await page.goto("/config");
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO));

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/maio de 2026/i)).toBeVisible(); // data formatada
  await expect(dialog.locator('dt:text-is("Movimentações") + dd')).toHaveText("1");
  await expect(dialog.locator('dt:text-is("Reservas") + dd')).toHaveText("1");
  await expect(dialog.locator('dt:text-is("Categorias") + dd')).toHaveText("3");
  // Aviso de substituição irreversível.
  await expect(dialog.getByText(/não pode ser desfeita/i)).toBeVisible();
});

test("cancelar a prévia mantém os dados originais", async ({ page }) => {
  await page.goto("/config");
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO));

  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Dados originais (demo) intactos.
  await page.getByRole("link", { name: "Movimentações" }).first().click();
  await expect(
    page.getByText("Instalação elétrica — cliente Marcos"),
  ).toBeVisible();
});

test("arquivo JSON inválido mostra erro e mantém os dados (sem prévia)", async ({
  page,
}) => {
  await page.goto("/config");
  await selecionarArquivo(page, "{ isto não é json");

  await expect(page.getByText(/não é um JSON válido/i)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("backup com estado inválido é recusado com erro compreensível", async ({
  page,
}) => {
  const estadoRuim = {
    config: { saldoAbertura: 0, margemSeguranca: 0 },
    movimentacoes: [
      { id: "m", tipo: "saida", valor: -5, data: "2026-01-01", categoriaId: "x", status: "pendente" },
    ],
    reservas: [],
  };
  await page.goto("/config");
  await selecionarArquivo(page, textoBackup(estadoRuim));

  await expect(page.getByText(/inconsistentes/i)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("backup de formato não suportado é recusado", async ({ page }) => {
  await page.goto("/config");
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO, undefined, { versaoBackup: 99 }));
  await expect(page.getByText(/formato de arquivo/i)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("backup de schema antigo indica migração na prévia", async ({ page }) => {
  const estadoV1 = {
    config: { saldoAbertura: 100_000, margemSeguranca: 0 },
    movimentacoes: [],
    reservas: [],
  };
  await page.goto("/config");
  await selecionarArquivo(
    page,
    textoBackup(estadoV1, "2026-01-01T00:00:00.000Z", { schema: 1 }),
  );
  await expect(
    page.getByRole("dialog").getByText(/versão anterior do app/i),
  ).toBeVisible();
});

test("falha de persistência informa que os dados valem só nesta sessão", async ({
  page,
}) => {
  await page.goto("/config");
  // Após hidratar, faz todo setItem lançar (simula storage cheio/bloqueado).
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("QuotaExceededError");
    };
  });
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO));
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Substituir meus dados" })
    .click();
  await expect(page.getByText(/valem só nesta sessão/i)).toBeVisible();
  // Não alega persistência bem-sucedida.
  await expect(page.getByText(/salvo neste navegador/i)).toHaveCount(0);
});

test("reselecionar o mesmo arquivo reabre a prévia", async ({ page }) => {
  await page.goto("/config");
  const conteudo = textoBackup(ESTADO_IMPORTADO);
  await selecionarArquivo(page, conteudo);
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await selecionarArquivo(page, conteudo); // o mesmo arquivo de novo
  await expect(
    page.getByRole("dialog").getByText("Restaurar backup"),
  ).toBeVisible();
});

test("importação não envia o arquivo para nenhum servidor", async ({ page }) => {
  const enviados: string[] = [];
  page.on("request", (req) => {
    if (["POST", "PUT", "PATCH"].includes(req.method())) {
      enviados.push(`${req.method()} ${req.url()}`);
    }
  });
  await page.goto("/config");
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO));
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Substituir meus dados" })
    .click();
  await expect(page.getByText(/Backup restaurado/)).toBeVisible();
  expect(enviados).toEqual([]);
});

test("responsivo mobile: importar backup sem overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/config");
  await expect(
    page.getByRole("button", { name: "Importar backup" }),
  ).toBeVisible();
  await selecionarArquivo(page, textoBackup(ESTADO_IMPORTADO));
  await expect(page.getByRole("dialog").getByText("Restaurar backup")).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
