import { describe, expect, it } from "vitest";
import { nomeArquivoBackup } from "../download";

describe("nomeArquivoBackup", () => {
  it("usa o padrão folego-backup-AAAA-MM-DD.json (data local)", () => {
    // Mês é 0-indexado no Date: 2 = março.
    expect(nomeArquivoBackup(new Date(2026, 2, 5))).toBe(
      "folego-backup-2026-03-05.json",
    );
  });

  it("zera à esquerda mês e dia de um dígito", () => {
    expect(nomeArquivoBackup(new Date(2026, 0, 9))).toBe(
      "folego-backup-2026-01-09.json",
    );
    expect(nomeArquivoBackup(new Date(2026, 11, 31))).toBe(
      "folego-backup-2026-12-31.json",
    );
  });
});
