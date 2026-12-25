# Componentes de interface

## Coss UI

A integração é feita por componentes de código-fonte via registry. O projeto tem `components.json`, aliases e dependências-base configurados.

Para adicionar o Button oficial do Coss UI:

```bash
npx shadcn@latest add @coss/button
```

Para adicionar outros componentes, use o comando indicado na página de cada componente em https://coss.com/ui/docs/components.

## AlignUI

O AlignUI disponibiliza tokens e componentes como código-fonte. Antes de gerar tokens, salve-os em arquivo separado; não execute o CLI apontando para `src/styles/globals.css`, pois ele substitui o arquivo escolhido.

```bash
npx @alignui/cli tailwind
```

Selecione o arquivo `src/styles/alignui.tokens.css` quando o CLI solicitar. Depois revise os tokens e importe apenas os necessários em `globals.css`. Não importar um segundo reset global nem sobrescrever os quatro temas do produto.

Os componentes individuais devem ser incorporados a `src/components`, adaptando classes e tokens ao Study System. Documentação: https://alignui.com/docs/v1.2/introduction.

## Demais bibliotecas

- daisyUI: plugin já habilitado no CSS global.
- HeroUI 3: dependências instaladas e estilos importados em `globals.css`.
- Ant Design: Provider configurado em `main.tsx`, com locale pt-BR e tokens próprios.

## Regra visual

A aplicação deve continuar com uma única linguagem visual. Não misturar estilos default de Coss, AlignUI, HeroUI, daisyUI e Ant Design na mesma tela sem adaptação. Os quatro temas definidos no Study System são a fonte de verdade.
