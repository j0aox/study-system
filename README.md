# Study System

Aplicação pessoal de estudos, reconstruída com React, Vite e Tailwind CSS 4.

## Stack

- React 19 + TypeScript
- Vite
- Tailwind CSS 4
- Coss UI (componentes acessíveis adicionados por registry/código-fonte)
- AlignUI (tokens e componentes React incorporados ao código)
- daisyUI 5
- HeroUI 3
- Ant Design 6
- Lucide React e Remix Icon

## Desenvolvimento local

Requisitos: Node.js 20.19+ ou 22.12+.

```bash
npm install
npm run dev
```

Abra o endereço local informado pelo Vite (normalmente http://localhost:5173).

Para validar a produção:

```bash
npm run typecheck
npm run build
npm run preview
```

## Bibliotecas de interface

Todas as cinco bibliotecas solicitadas fazem parte da stack. Coss UI e AlignUI disponibilizam componentes e estilos como código-fonte/CLI; não são simplesmente pacotes globais que ativamos com uma importação.

- **Coss UI:** adicione os componentes necessários pelo shadcn CLI, conforme a documentação oficial: https://coss.com/ui/docs/get-started. O projeto já inclui Base UI, CVA e utilitários de classes para receber esses componentes.
- **AlignUI:** use `npx @alignui/cli tailwind` para gerar os tokens em um arquivo CSS separado (não sobrescreva `src/styles/globals.css`). Incorpore os componentes React selecionados conforme https://alignui.com/docs/v1.2/introduction.
- **daisyUI:** habilitado no CSS global com o plugin do Tailwind 4.
- **HeroUI:** React e estilos v3 já instalados/importados.
- **Ant Design:** integrado via ConfigProvider, com locale pt-BR e tokens alinhados à identidade do Study System.

Não usar os resets ou temas prontos das bibliotecas como identidade visual global. Os tokens do Study System são a fonte de verdade.

## Temas definidos

- **Lavanda:** claro, fundo `#F8F5FA`, superfície branca, destaque `#934AC5`.
- **Petróleo:** escuro, fundo `#141D20`, superfície `#1B292D`, destaque `#6E9695`.
- **Orquídea:** claro alternativo, fundo `#F7F3F1`, apoio rosado e destaque violeta `#934AC5`.
- **Ardósia:** escuro alternativo, fundo `#171B25`, superfície `#222838`, destaque `#8295B2`.

## Estrutura inicial

- `src/App.tsx`: shell e primeira tela de painel.
- `src/main.tsx`: entrada React e configuração do Ant Design.
- `src/styles/globals.css`: tokens, temas, layout e responsividade.
- `docs/STACK-INTEGRATION.md`: estratégia de coexistência das bibliotecas.
- `REBUILD_PLAN.md`: plano geral da reconstrução.

## Segurança e dados

A branch de reconstrução mantém o código da branch principal intacto. A interface inicial usa dados demonstrativos e ainda não se conecta ao Supabase nem altera dados reais.
