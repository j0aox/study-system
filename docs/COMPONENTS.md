# Componentes e bibliotecas — Study System

A interface usa uma camada visual própria. As bibliotecas entram onde resolvem um problema específico, sem deixar que cada uma imponha uma identidade diferente.

## Componentes efetivamente utilizados

| Biblioteca | Onde está no código | Uso na interface |
|---|---|---|
| HeroUI 3 | \`src/components/ui/action-button.tsx\` | Botões de ação primária e ações de fluxo; o wrapper adapta variantes e cores aos tokens do Study System. |
| class-variance-authority (CVA) | \`src/components/ui/action-button.tsx\` | Variantes primária, secundária e discreta do botão. |
| clsx + tailwind-merge | \`src/lib/utils.ts\` e wrapper de botão | Composição segura de classes e resolução de conflitos. |
| Ant Design | \`src/App.tsx\` | \`Segmented\` na configuração de sessão, \`Progress\` nas metas e no fluxo de estudo, \`Tooltip\` nos controles compactos. |
| Recharts | \`src/App.tsx\` | Gráfico de carga de estudo no Painel, com séries de revisões e novas questões. |
| Remix Icon | \`src/App.tsx\` | Ícones da navegação, ações, agenda e estados. |
| daisyUI | \`src/App.tsx\` + \`src/styles/globals.css\` | Badges de status/contagem e utilitários pontuais, sem controlar o tema global. |
| Tailwind CSS 4 | \`src/styles/globals.css\` | Base de estilos e integração do plugin daisyUI. |

## Coss UI e AlignUI

Coss UI e AlignUI são referências source-first/registry: seus componentes são incorporados ao código-fonte, não usados como um único pacote React que se importa em qualquer tela.

Nesta etapa, foram aproveitados padrões de composição, densidade, estados, hierarquia de informação, superfícies e navegação. Os componentes atuais continuam sob os tokens e a identidade visual do Study System. Os próximos componentes Coss/AlignUI devem ser adicionados individualmente ao diretório \`src/components\`, após revisão de acessibilidade, dependências e compatibilidade com os quatro temas.

## Direção visual aplicada

- Navegação em duas camadas: rail escuro de ícones e painel contextual de páginas/matérias.
- Hierarquia editorial: títulos Manrope, textos DM Sans, overlines e microcopy.
- Painel com banner de foco, métricas, agenda, gráfico e lista de matérias.
- Sessão de estudo em foco, com cartão central, confirmação antes de revelar a alternativa correta e avaliação de dificuldade.
- Simulado com configuração, cronômetro, mapa de questões, marcação para revisar e relatório.
- Quatro temas preservados: Lavanda, Petróleo, Orquídea e Ardósia.

## Limites desta etapa

O conteúdo ainda é demonstrativo. Não há conexão com Supabase, persistência real, algoritmo FSRS ativo, importação NotebookLM nem salvamento de respostas/eventos. As páginas que ainda não foram implementadas exibem um estado de área futura em vez de simular que já funcionam.
