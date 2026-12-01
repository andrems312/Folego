import { expect, test, type Page } from "@playwright/test";
import { semearDemo } from "./_demo";
import { auditar, graves, resumir, type Violacao } from "./_a11y";

/**
 * Auditoria de acessibilidade (Entrega 3.2-B) — WCAG 2.0/2.1 A e AA via axe-core.
 *
 * Reutilizável: `verificar()` roda o axe e FALHA se houver qualquer violação (não
 * só graves). Não há exclusões de regra — se algo falhar, corrige-se a interface,
 * não o teste. As seis rotas são auditadas em tema claro e escuro; os principais
 * fluxos interativos (folhas/diálogos) em tema claro.
 *
 * Limitações conhecidas da ferramenta: o axe cobre regras automatizáveis (nome
 * acessível, contraste, semântica, landmarks, etc.), mas NÃO substitui a avaliação
 * manual de ordem de foco, uso real de leitor de tela e compreensão de conteúdo —
 * esses foram verificados à parte e estão documentados no relatório da etapa.
 */

test.beforeEach(({ page }) => semearDemo(page));

async function verificar(page: Page, nome: string, seletor?: string) {
  const v: Violacao[] = await auditar(page, seletor);
  // Requisito da etapa: nenhuma violação crítica/grave. Estado atual: zero de qualquer nível.
  expect(graves(v), `Violações GRAVES em ${nome}:\n${resumir(graves(v))}`).toEqual([]);
  expect(v, `Violações em ${nome}:\n${resumir(v)}`).toEqual([]);
}

async function abrirDetalhe(page: Page, texto: string) {
  await page
    .locator("li", { hasText: texto })
    .getByRole("button", { name: /Abrir detalhes/ })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

test("as seis rotas não têm violações (tema claro e escuro)", async ({ page }) => {
  const rotas = ["/", "/movimentacoes", "/previsao", "/reservas", "/relatorios", "/config"];
  for (const tema of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: tema });
    for (const rota of rotas) {
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      await verificar(page, `${tema} ${rota}`);
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
});

test("fluxo de lançamento (folha) é acessível", async ({ page }) => {
  await page.goto("/movimentacoes");
  await page.getByRole("button", { name: "Lançar" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await verificar(page, "folha lançamento", '[role="dialog"]');
});

test("detalhe, pagamento, recebimento, edição e exclusão são acessíveis", async ({
  page,
}) => {
  await page.goto("/movimentacoes");

  // Detalhe (entrada recebida).
  await abrirDetalhe(page, "Instalação elétrica");
  await verificar(page, "folha detalhe", '[role="dialog"]');
  await page.keyboard.press("Escape");

  // Pagamento (conta pendente "Material").
  await abrirDetalhe(page, "Material");
  await page.getByRole("dialog").getByRole("button", { name: "Pagar" }).click();
  await verificar(page, "folha pagamento", '[role="dialog"]');
  await page.keyboard.press("Escape");

  // Edição (conta pendente).
  await abrirDetalhe(page, "Material");
  await page.getByRole("dialog").getByRole("button", { name: "Editar" }).click();
  await verificar(page, "folha edição", '[role="dialog"]');
  await page.keyboard.press("Escape");

  // Exclusão (conta pendente sem pagamento).
  await abrirDetalhe(page, "Material");
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await verificar(page, "folha exclusão", '[role="dialog"]');
  await page.keyboard.press("Escape");

  // Recebimento (entrada prevista).
  await abrirDetalhe(page, "Serviço concluído");
  await page.getByRole("dialog").getByRole("button", { name: "Receber" }).click();
  await verificar(page, "folha recebimento", '[role="dialog"]');
});

test("estorno (desfazer pagamento) é acessível", async ({ page }) => {
  await page.goto("/movimentacoes");
  await abrirDetalhe(page, "Combustível"); // saída paga
  await page.getByRole("dialog").getByRole("button", { name: "Desfazer pagamento" }).click();
  await verificar(page, "folha estorno", '[role="dialog"]');
});

test("reservas: detalhe e guardar valor são acessíveis", async ({ page }) => {
  await page.goto("/reservas");

  // Criar (folha nova reserva).
  await page.getByRole("button", { name: "Nova reserva" }).click();
  await verificar(page, "folha nova reserva", '[role="dialog"]');
  await page.keyboard.press("Escape");

  // Detalhe de uma reserva existente + guardar.
  await page
    .locator("li", { hasText: "Impostos" })
    .getByRole("button", { name: /Abrir reserva/ })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await verificar(page, "folha detalhe reserva", '[role="dialog"]');
  await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
  await verificar(page, "folha guardar valor", '[role="dialog"]');
});

test("backup: prévia de restauração é acessível", async ({ page }) => {
  await page.goto("/config");
  const backup = JSON.stringify({
    app: "folego",
    tipo: "backup",
    versaoBackup: 1,
    exportadoEm: new Date().toISOString(),
    schema: 3,
    estado: {
      config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
      reservas: [],
      movimentacoes: [],
      categorias: [],
    },
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "folego-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  await expect(page.getByRole("dialog").getByText("Restaurar backup")).toBeVisible();
  await verificar(page, "prévia de backup", '[role="dialog"]');
});
