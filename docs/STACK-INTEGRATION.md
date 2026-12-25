# Integração das bibliotecas de interface

A stack aprovada é React + Vite + TypeScript + Tailwind CSS 4. As cinco bibliotecas solicitadas serão utilizadas no mesmo produto, mas não são todas distribuídas da mesma forma.

## Coss UI
Coss UI é integrado por componentes via registry/shadcn CLI ou cópia manual do código. Para iniciar um projeto novo, a documentação recomenda o preset `@coss/style`; em projeto existente, permite adicionar `@coss/ui` e/ou `@coss/style`. Vamos selecionar os componentes necessários e adaptar os tokens ao Study System, sem deixar o preset substituir a identidade cromática definida para o produto.

## AlignUI
AlignUI não é um pacote npm único. Seus componentes React são adicionados ao código-fonte do projeto, com as dependências de cada componente. O CLI `@alignui/cli tailwind` pode gerar a base de tokens, mas essa saída será revisada e adaptada para não sobrescrever os tokens do Study System. Componentes serão incorporados individualmente.

## daisyUI
Instalar `daisyui` como dependência de desenvolvimento e habilitar com `@plugin "daisyui";` no CSS do Tailwind 4. Usar pontualmente classes e componentes que agreguem valor; evitar que os temas predefinidos da biblioteca controlem o tema global do produto.

## HeroUI
Usar HeroUI v3 para React 19 e Tailwind CSS 4. Instalar `@heroui/react` e `@heroui/styles`; importar os estilos depois de `@import "tailwindcss";`. Integrar os componentes selecionados ao tema visual do Study System.

## Ant Design
Instalar `antd` e utilizar componentes especializados quando necessário, principalmente tabelas, calendário e componentes de dados. Aplicar configuração de tema para aproximar tipografia, cores, bordas e estados da identidade do Study System. Evitar importar o reset global sem avaliar conflitos com Tailwind, Coss UI e HeroUI.

## Regras de coexistência
- Definir tokens globais do Study System como fonte de verdade para cores, tipografia, raios, sombras, espaçamento e estados.
- Evitar usar dois componentes diferentes para resolver o mesmo problema na mesma tela.
- Não carregar resets ou folhas de estilo globais concorrentes sem revisão.
- Criar wrappers próprios em `src/components/ui` para manter APIs e aparência consistentes.
- Validar acessibilidade, responsividade, bundle e conflitos de CSS durante a implementação.

## Referências oficiais
- Coss UI: https://coss.com/ui/docs/get-started
- AlignUI: https://alignui.com/docs/v1.2/introduction
- daisyUI: https://daisyui.com/docs/install/
- HeroUI: https://heroui.com/en/docs/react/getting-started/quick-start
- Ant Design: https://ant.design/docs/react/introduce/
