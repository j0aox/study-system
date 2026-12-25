# Study System — Reconstrução da interface

## Objetivo
Reconstruir a aplicação do zero, usando os três protótipos HTML anexados como referências de experiência e interface. Os protótipos não são a base de código da nova aplicação.

## Stack aprovada
- React
- Vite
- TypeScript
- Tailwind CSS 4
- Coss UI
- AlignUI
- daisyUI
- HeroUI
- Ant Design
- Lucide React para ícones

## Estratégia para as bibliotecas
As cinco bibliotecas farão parte do conjunto de ferramentas do projeto. Componentes serão escolhidos por adequação funcional, acessibilidade e consistência visual. Não duplicar componentes equivalentes sem necessidade; criar uma camada de componentes próprios do Study System para unificar tokens, estados, tamanhos e comportamento.

- Coss UI: primitivas acessíveis, menus e diálogos.
- AlignUI: padrões de dashboard, cartões, formulários e navegação.
- daisyUI: utilitários e componentes CSS/temas pontuais.
- HeroUI: componentes interativos e seletores.
- Ant Design: tabelas, calendários e componentes complexos quando trouxerem vantagem clara.

## Princípios de implementação
1. Identidade visual própria; nenhuma biblioteca define sozinha o visual do produto.
2. Layout responsivo para desktop, tablet e celular.
3. Conteúdo centralizado com largura de leitura controlada.
4. Navegação consistente e sidebar fixa em telas adequadas.
5. Separar componentes, páginas, domínio, serviços e estilos.
6. Não conectar nem alterar dados reais do Supabase durante a fase de interface.
7. Não remover nem sobrescrever a implementação atual na branch principal.

## Referências de interface
- `Study System - Conjunto A - Versão 3.html`: estrutura geral, painel, planejamento, biblioteca, questões, estatísticas e navegação.
- `Study System - B1 Sessao de estudo v2.html`: fluxo de sessão, flashcards, múltipla escolha e avaliação.
- `Study System - B2 Simulados v2.html`: configuração, execução e resultado de simulados.

## Etapas
1. Criar a fundação React + Vite + TypeScript + Tailwind CSS 4.
2. Integrar e validar as cinco bibliotecas no mesmo projeto.
3. Definir tokens de design e temas.
4. Construir shell da aplicação: sidebar, cabeçalho, navegação e área de conteúdo.
5. Implementar as páginas e fluxos, começando pelo painel e sessão de estudo.
6. Integrar dados, autenticação e persistência depois da validação das interfaces.
