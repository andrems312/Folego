import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

/**
 * Auditoria de acessibilidade reutilizável (Entrega 3.2-B).
 *
 * Usa o `axe-core` JÁ INSTALADO (dependência transitiva) injetado na página — sem
 * adicionar o wrapper `@axe-core/playwright` nem qualquer dependência nova. Avalia
 * as regras WCAG 2.0/2.1 níveis A e AA.
 */
const axeSource = readFileSync(
  path.join(process.cwd(), "node_modules", "axe-core", "axe.min.js"),
  "utf8",
);

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

export interface Violacao {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[]; failureSummary?: string }[];
}

async function injetarAxe(page: Page): Promise<void> {
  const tem = await page.evaluate(() => Boolean((window as unknown as { axe?: unknown }).axe));
  if (!tem) await page.addScriptTag({ content: axeSource });
}

/**
 * Roda o axe no documento (ou num seletor, ex.: '[role=dialog]') e devolve as
 * violações WCAG A/AA. Não falha o teste — quem chama decide o que fazer.
 */
export async function auditar(page: Page, seletor?: string): Promise<Violacao[]> {
  await injetarAxe(page);
  return page.evaluate(
    async ({ tags, ctx }) => {
      const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: unknown[] }> } }).axe;
      const alvo = ctx ? document.querySelector(ctx) ?? document : document;
      const r = await axe.run(alvo, { runOnly: { type: "tag", values: tags } });
      return (r.violations as Record<string, unknown>[]).map((v) => ({
        id: v.id as string,
        impact: (v.impact as string) ?? null,
        help: v.help as string,
        nodes: (v.nodes as Record<string, unknown>[]).map((n) => ({
          target: n.target as string[],
          failureSummary: n.failureSummary as string | undefined,
        })),
      }));
    },
    { tags: TAGS, ctx: seletor ?? null },
  ) as Promise<Violacao[]>;
}

/** Violações de severidade crítica/grave — as que não aceitamos sem justificativa. */
export function graves(violacoes: Violacao[]): Violacao[] {
  return violacoes.filter((v) => v.impact === "critical" || v.impact === "serious");
}

/** Resumo legível para diagnóstico. */
export function resumir(violacoes: Violacao[]): string {
  if (violacoes.length === 0) return "  (nenhuma)";
  return violacoes
    .map(
      (v) =>
        `  [${v.impact}] ${v.id} — ${v.help} (${v.nodes.length}x)\n    ${v.nodes
          .slice(0, 4)
          .map((n) => n.target.join(" "))
          .join("\n    ")}`,
    )
    .join("\n");
}
