# Referências de UI — Study System MONO

Este documento orienta a reconstrução das interfaces. As referências abaixo são fontes de padrões, componentes e boas práticas; não são identidades visuais a copiar literalmente.

## Decisão de arquitetura

O Study System mantém seu próprio Design System MONO e os componentes compartilhados em `src/components/ui.tsx`. Não instalar nem misturar cinco bibliotecas de componentes. A implementação deve continuar coerente com Next.js 16, React 19 e Tailwind CSS 4 já presentes no projeto.

### Referência principal: Coss UI
- Site: https://coss.com/ui
- Usar como referência prioritária para composição de componentes, acessibilidade, primitivas, estados de interação, diálogos, menus, calendários e tabelas.
- Preferir componentes pequenos e composáveis, com controle do código-fonte e integração aos tokens MONO.
- Não importar o tema visual Coss nem substituir globalmente os tokens do Study System.
- Antes de adotar uma implementação, conferir compatibilidade da versão e dependências com o projeto. A biblioteca é construída sobre Base UI e Tailwind CSS 4; a adoção deve ser seletiva, não presumida.

### Referência de layout e acabamento: AlignUI
- Site: https://www.alignui.com/
- Documentação: https://alignui.com/docs/v1.2/introduction
- Consultar para dashboards, blocos de formulário, navegação, tabelas, cards, filtros, espaçamento, hierarquia tipográfica e responsividade.
- Reaproveitar padrões e ideias de composição; adaptar cores, bordas, tipografia e densidade ao MONO.
- Os componentes gratuitos são disponibilizados como código para copiar/adaptar, com fundamentos Radix UI e Tailwind. Verificar licença e dependências de cada componente antes de incorporar.

### Referência complementar: daisyUI
- Site: https://daisyui.com/
- Documentação: https://daisyui.com/docs/intro/
- Consultar para nomenclatura semântica de componentes e estados comuns (botões, formulários, alertas, badges, tabs e cards).
- Não instalar o plugin neste momento: o projeto já possui tokens e componentes próprios, e os temas automáticos do daisyUI poderiam competir com a identidade MONO.
- Se algum padrão for útil, implementá-lo nos componentes existentes usando os tokens do projeto.

### Referência complementar: HeroUI
- Site: https://heroui.com/
- Documentação: https://heroui.com/en/docs/react/getting-started
- Consultar para comportamento acessível de componentes interativos, foco, navegação por teclado, overlays, menus, seletores e feedback visual.
- Não adicionar HeroUI como dependência global. Sua base React Aria Components e Tailwind CSS 4 deve ser avaliada apenas quando houver um componente cuja implementação atual seja insuficiente.

### Referência para interfaces densas: Ant Design
- Site: https://ant.design/
- Documentação: https://ant.design/docs/react/introduce/
- Consultar padrões de formulários complexos, tabelas de dados, filtros, paginação, calendários, navegação e visualização analítica.
- Não instalar `antd` nem adotar o visual empresarial padrão: ele diverge da direção minimalista MONO e adicionaria um segundo sistema de estilos.
- Traduzir os padrões úteis para os componentes e tokens nativos do Study System.

## Regras de incorporação

1. MONO é a fonte da verdade para cores, tipografia, espaçamento, bordas, sombras, estados e temas claro/escuro.
2. Não misturar APIs de bibliotecas diferentes no mesmo fluxo sem uma necessidade clara.
3. Antes de adicionar dependência, avaliar: compatibilidade com React 19/Next.js 16/Tailwind 4, impacto no bundle, acessibilidade, manutenção, licença e conflito com os componentes existentes.
4. Priorizar os componentes compartilhados do projeto; uma melhoria de Button, Input, Dialog, Select, Tabs, Table ou Empty State deve beneficiar todas as telas.
5. Componentes de terceiros podem ser copiados/adaptados apenas quando a licença permitir e suas dependências forem justificadas.
6. Validar teclado, foco visível, leitor de tela, contraste, estados de carregamento/erro/vazio e layout em desktop e tablet.
7. Não copiar telas inteiras nem introduzir cores de marca das referências. O objetivo é qualidade de interação e composição, preservando uma identidade única.

## Ordem prática de uso

- Estrutura, shell e componentes base: Coss UI + tokens MONO.
- Painel, biblioteca, metas e estatísticas: AlignUI para padrões de composição.
- Formulários e estados: AlignUI + daisyUI como catálogo de padrões semânticos.
- Acessibilidade e interações complexas: HeroUI/React Aria como referência técnica.
- Tabelas, filtros e calendários densos: Ant Design como referência de comportamento e organização.

Última revisão: 25/12/2026.


## Componentes compartilhados já consolidados

A primeira aplicação prática dessas referências está nos componentes próprios:

- `PageHeader`: padroniza título, contexto e ações de cada página, com empilhamento responsivo em telas estreitas.
- `MetricCard`: mantém métricas com rótulo, valor e explicação, evitando cartões que exibem apenas números sem contexto.
- `Card`, `Button`, `Input`, `Select`, `Segmented` e `Modal`: continuam sendo a camada de implementação comum; novas telas devem preferi-los a estilos avulsos.

O shell também foi simplificado: a barra global deixou de repetir a ação de criar questão e o anel de meta, que competiam com as ações contextuais e com o conteúdo do Painel. A busca e as notificações permanecem disponíveis. A criação de questões continua acessível na Biblioteca e nos fluxos em que é pertinente.

Ao refatorar páginas existentes, migrar gradualmente para `PageHeader` e `MetricCard`; não fazer substituições em massa sem conferir o contexto e os estados de cada tela.
