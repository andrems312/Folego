import { TelaConfig } from "@/components/config/tela-config";

/**
 * Configurações (Entrega 2.9 / Etapa D). Folga de segurança (ajuste ao vivo),
 * aparência (tema) e dados (recomeçar do zero). Gerenciamento de categorias chega
 * na Etapa F.
 */
export default function ConfigPage() {
  return (
    <div className="space-y-6">
      <p className="font-ui text-xs uppercase tracking-[0.12em] text-ink-3">
        Configurações
      </p>
      <TelaConfig />
    </div>
  );
}
