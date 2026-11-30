import { TelaConfig } from "@/components/config/tela-config";

/**
 * Configurações. Folga de segurança (ajuste ao vivo), gerenciamento de categorias,
 * aparência (tema) e dados (recomeçar do zero).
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
