import { describe, expect, it } from "vitest";
import { mensagemBackup } from "../mensagem-backup";

describe("mensagemBackup — mapeador de erros de importação", () => {
  it("cobre os códigos de erro de lerBackup", () => {
    expect(mensagemBackup("JSON_INVALIDO")).toMatch(/json/i);
    expect(mensagemBackup("FORMATO_INVALIDO")).toMatch(/backup do fôlego/i);
    expect(mensagemBackup("VERSAO_BACKUP_NAO_SUPORTADA")).toMatch(/formato/i);
    expect(mensagemBackup("SCHEMA_NAO_SUPORTADO")).toMatch(/não suportada/i);
    expect(mensagemBackup("ESTADO_INVALIDO")).toMatch(/inconsistentes/i);
  });

  it("código desconhecido cai numa mensagem genérica de importação", () => {
    expect(mensagemBackup("QUALQUER")).toMatch(/importar o backup/i);
  });
});
