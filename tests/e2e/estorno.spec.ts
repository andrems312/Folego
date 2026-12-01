import { expect, test, type Page } from "@playwright/test";

/**
 * Entrega 3.1-D — Estorno (desfazer pagamento/recebimento) na interface.
 *
 * Semeia estados próprios (condicionalmente, como `semearDemo`), para que a
 * persistência do app sobreviva a um `reload`. Datas são relativas ao ambiente de
 * teste (sem datas fixas que envelhecem).
 */

function hojeMais(dias: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

/** Semeadura condicional (só se vazio) — espelha `semearDemo`: writes do app persistem. */
async function semear(page: Page, estado: unknown): Promise<void> {
  await page.addInitScript((valor: string) => {
    try {
      if (!window.localStorage.getItem("folego:estado:v1")) {
        window.localStorage.setItem("folego:estado:v1", valor);
      }
    } catch {
      /* ignore */
    }
  }, JSON.stringify({ versao: 2, estado }));
}

function estado(mov: Record<string, unknown>[], reservas: Record<string, unknown>[] = []) {
  return {
    config: { saldoAbertura: 300_000, margemSeguranca: 0, onboardingConcluido: true },
    reservas,
    movimentacoes: mov,
  };
}

async function abrirDetalhe(page: Page, texto: string) {
  await page
    .locator("li", { hasText: texto })
    .getByRole("button", { name: /Abrir detalhes/ })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

const CONTA_PAGA = [
  {
    id: "paga",
    tipo: "saida",
    valor: 50_000,
    data: hojeMais(-2),
    categoriaId: "materiais",
    status: "realizado",
    valorPago: 50_000,
    descricao: "Conta paga teste",
  },
];

test("conta totalmente paga: oferece Desfazer pagamento e estorna (persistindo após reload)", async ({
  page,
}) => {
  await semear(page, estado(CONTA_PAGA));
  await page.goto("/movimentacoes");

  const d = await abrirDetalhe(page, "Conta paga teste");
  await expect(d.getByText("Pago", { exact: true })).toBeVisible();
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();

  const conf = page.getByRole("dialog");
  await expect(conf.getByText(/volta para o seu saldo/i)).toBeVisible();
  await conf.getByRole("button", { name: "Desfazer pagamento" }).click();

  await expect(page.getByText("Pagamento desfeito.")).toBeVisible();
  const linha = page.locator("li", { hasText: "Conta paga teste" });
  await expect(linha.getByText("A pagar", { exact: true })).toBeVisible();

  await page.reload();
  await expect(
    page
      .locator("li", { hasText: "Conta paga teste" })
      .getByText("A pagar", { exact: true }),
  ).toBeVisible();
});

test("conta parcialmente paga: o estorno é total e volta a movimentação para 'A pagar'", async ({
  page,
}) => {
  await semear(
    page,
    estado([
      {
        id: "parc",
        tipo: "saida",
        valor: 50_000,
        data: hojeMais(-2),
        categoriaId: "materiais",
        status: "pendente",
        valorPago: 20_000,
        descricao: "Conta parcial teste",
      },
    ]),
  );
  await page.goto("/movimentacoes");

  const d = await abrirDetalhe(page, "Conta parcial teste");
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Desfazer pagamento" }).click();

  await expect(page.getByText("Pagamento desfeito.")).toBeVisible();
  const linha = page.locator("li", { hasText: "Conta parcial teste" });
  await expect(linha.getByText("A pagar", { exact: true })).toBeVisible();
  await expect(linha.getByText(/Parcial/)).toHaveCount(0);
});

test("entrada recebida: oferece Desfazer recebimento e volta a 'Previsto'", async ({
  page,
}) => {
  await semear(
    page,
    estado([
      {
        id: "rec",
        tipo: "entrada",
        valor: 80_000,
        data: hojeMais(-1),
        categoriaId: "servicos",
        status: "realizado",
        descricao: "Entrada recebida teste",
      },
    ]),
  );
  await page.goto("/movimentacoes");

  const d = await abrirDetalhe(page, "Entrada recebida teste");
  await expect(d.getByText("Recebido", { exact: true })).toBeVisible();
  await d.getByRole("button", { name: "Desfazer recebimento" }).click();

  const conf = page.getByRole("dialog");
  await expect(conf.getByText(/volta para .previsto./i)).toBeVisible();
  await conf.getByRole("button", { name: "Desfazer recebimento" }).click();

  await expect(page.getByText("Recebimento desfeito.")).toBeVisible();
  await expect(
    page
      .locator("li", { hasText: "Entrada recebida teste" })
      .getByText("Previsto", { exact: true }),
  ).toBeVisible();
});

test("conta vinculada com rastreador: a reserva recupera exatamente o consumido", async ({
  page,
}) => {
  await semear(
    page,
    estado(
      [
        {
          id: "vinc",
          tipo: "saida",
          valor: 30_000,
          data: hojeMais(-2),
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          reservaId: "r1",
          reservaConsumida: 8_000,
          descricao: "Conta vinculada teste",
        },
      ],
      [{ id: "r1", nome: "Impostos", saldoAtual: 2_000 }],
    ),
  );
  await page.goto("/reservas");
  await expect(
    page.locator("li", { hasText: "Impostos" }).getByText(/20,00/),
  ).toBeVisible();

  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Conta vinculada teste");
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();
  const conf = page.getByRole("dialog");
  await expect(conf.getByText(/reserva/i)).toBeVisible();
  await expect(conf.getByText("Impostos")).toBeVisible();
  await conf.getByRole("button", { name: "Desfazer pagamento" }).click();
  await expect(page.getByText("Pagamento desfeito.")).toBeVisible();

  await page.goto("/reservas");
  await expect(
    page.locator("li", { hasText: "Impostos" }).getByText(/100,00/),
  ).toBeVisible();
});

test("conta vinculada com rastreador ZERO: estorno não altera a reserva", async ({
  page,
}) => {
  await semear(
    page,
    estado(
      [
        {
          id: "vz",
          tipo: "saida",
          valor: 30_000,
          data: hojeMais(-2),
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          reservaId: "r1",
          reservaConsumida: 0,
          descricao: "Vinc zero teste",
        },
      ],
      [{ id: "r1", nome: "Impostos", saldoAtual: 0 }],
    ),
  );
  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Vinc zero teste");
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();
  const conf = page.getByRole("dialog");
  // Consumo 0 → não promete devolução à reserva.
  await expect(conf.getByText(/voltam para ela/i)).toHaveCount(0);
  await conf.getByRole("button", { name: "Desfazer pagamento" }).click();
  await expect(page.getByText("Pagamento desfeito.")).toBeVisible();

  await page.goto("/reservas");
  await expect(
    page.locator("li", { hasText: "Impostos" }).getByText(/0,00/),
  ).toBeVisible();
});

test("movimentação prevista: não oferece estorno, oferece Excluir", async ({ page }) => {
  await semear(
    page,
    estado([
      {
        id: "prev",
        tipo: "saida",
        valor: 30_000,
        data: hojeMais(3),
        categoriaId: "materiais",
        status: "pendente",
        descricao: "Prevista teste",
      },
    ]),
  );
  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Prevista teste");
  await expect(d.getByRole("button", { name: "Desfazer pagamento" })).toHaveCount(0);
  await expect(d.getByRole("button", { name: "Excluir" })).toBeVisible();
});

test("legado vinculado sem rastreador: mostra explicação, sem botão destrutivo", async ({
  page,
}) => {
  await semear(
    page,
    estado(
      [
        {
          id: "leg",
          tipo: "saida",
          valor: 30_000,
          data: hojeMais(-2),
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          reservaId: "r1",
          // SEM reservaConsumida — histórico legado
          descricao: "Legado teste",
        },
      ],
      [{ id: "r1", nome: "Impostos", saldoAtual: 2_000 }],
    ),
  );
  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Legado teste");
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();

  const conf = page.getByRole("dialog");
  await expect(conf.getByText(/Não dá para desfazer automaticamente/i)).toBeVisible();
  await expect(conf.getByText("Impostos")).toBeVisible();
  // Nenhuma ação destrutiva: só "Fechar" (o botão de texto do conteúdo).
  await expect(conf.getByRole("button", { name: "Desfazer pagamento" })).toHaveCount(0);
  const fechar = conf.getByText("Fechar", { exact: true });
  await expect(fechar).toBeVisible();

  // Fecha sem alterar nada: a conta segue parcial (valorPago intacto).
  await fechar.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("cancelar a confirmação não altera nenhum dado", async ({ page }) => {
  await semear(page, estado(CONTA_PAGA));
  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Conta paga teste");
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await expect(
    page
      .locator("li", { hasText: "Conta paga teste" })
      .getByText("Pago", { exact: true }),
  ).toBeVisible();
});

test("duplo clique não gera estorno duplicado (reserva creditada uma única vez)", async ({
  page,
}) => {
  await semear(
    page,
    estado(
      [
        {
          id: "dbl",
          tipo: "saida",
          valor: 30_000,
          data: hojeMais(-2),
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          reservaId: "r1",
          reservaConsumida: 8_000,
          descricao: "Duplo clique teste",
        },
      ],
      [{ id: "r1", nome: "Impostos", saldoAtual: 2_000 }],
    ),
  );
  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Duplo clique teste");
  await d.getByRole("button", { name: "Desfazer pagamento" }).click();

  const botao = page
    .getByRole("dialog")
    .getByRole("button", { name: "Desfazer pagamento" });
  await botao.click();
  // Segundo clique imediato: ignorado pela guarda / folha já desmontando.
  await botao.click({ timeout: 1000 }).catch(() => {});

  await expect(page.getByText("Pagamento desfeito.")).toBeVisible();
  // Reserva creditada EXATAMENTE uma vez (10.000, não 18.000).
  await page.goto("/reservas");
  await expect(
    page.locator("li", { hasText: "Impostos" }).getByText(/100,00/),
  ).toBeVisible();
  await expect(
    page.locator("li", { hasText: "Impostos" }).getByText(/180,00/),
  ).toHaveCount(0);
});

test("responsivo mobile: confirmação e explicação sem overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await semear(
    page,
    estado(
      [
        ...CONTA_PAGA,
        {
          id: "leg",
          tipo: "saida",
          valor: 30_000,
          data: hojeMais(-2),
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          reservaId: "r1",
          descricao: "Legado mobile teste",
        },
      ],
      [{ id: "r1", nome: "Impostos", saldoAtual: 2_000 }],
    ),
  );

  const semOverflow = async () => {
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  };

  await page.goto("/movimentacoes");

  // Confirmação normal.
  const d1 = await abrirDetalhe(page, "Conta paga teste");
  await d1.getByRole("button", { name: "Desfazer pagamento" }).click();
  await expect(
    page.getByRole("dialog").getByText(/volta para o seu saldo/i),
  ).toBeVisible();
  await semOverflow();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Explicação do legado.
  const d2 = await abrirDetalhe(page, "Legado mobile teste");
  await d2.getByRole("button", { name: "Desfazer pagamento" }).click();
  await expect(
    page.getByRole("dialog").getByText(/Não dá para desfazer automaticamente/i),
  ).toBeVisible();
  await semOverflow();
});

test("exclusão e ações existentes continuam funcionando", async ({ page }) => {
  await semear(
    page,
    estado([
      {
        id: "excluivel",
        tipo: "saida",
        valor: 30_000,
        data: hojeMais(3),
        categoriaId: "materiais",
        status: "pendente",
        descricao: "Excluível teste",
      },
    ]),
  );
  await page.goto("/movimentacoes");
  const d = await abrirDetalhe(page, "Excluível teste");
  await d.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Lançamento excluído.")).toBeVisible();
  await expect(page.locator("li", { hasText: "Excluível teste" })).toHaveCount(0);
});
