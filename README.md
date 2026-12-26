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
npm test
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

A branch de reconstrução mantém o código da branch principal intacto. A aplicação usa Supabase Auth e PostgreSQL. A sessão é persistida no navegador e o acesso é validado pela função `public.is_authorized()`; não existe fluxo público de cadastro no aplicativo.

### Configuração do Supabase

1. Em um projeto novo, aplique os arquivos de `supabase/migrations` em ordem numérica, uma única vez cada. `0003_events.sql` cria a agenda, `0004_events.sql` a evolui e `0005_backup_hardening.sql` atualiza as RPCs de backup.
2. Em um projeto existente, **não reaplique migrações antigas**. Confira o histórico em `supabase_migrations.schema_migrations` e aplique somente as pendentes, após criar um backup de segurança. A migração `0005_backup_hardening.sql` não substitui a revisão do histórico de eventos.
3. Antes de criar o usuário, autorize o e-mail no SQL Editor:

   ```sql
   insert into public.allowed_emails (email)
   values (lower('seu-email@exemplo.com'))
   on conflict (email) do nothing;
   ```

4. No painel do Supabase, crie manualmente o usuário em **Authentication → Users → Add user**. Mantenha desabilitado o cadastro público.
5. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores do projeto. Use a publishable key atual ou a anon public key legada.
6. Reinicie o Vite com `npm run dev` e entre com o e-mail e a senha cadastrados.

Use somente a chave pública no navegador. Nunca coloque a chave `service_role` no `.env.local`, no GitHub ou no código frontend. As tabelas continuam protegidas por RLS e pela verificação de autorização do banco.

O painel, as sessões de estudo, os simulados, o acervo, as importações, as estatísticas, o caderno de erros, as metas e a agenda utilizam dados da conta no Supabase. A agenda depende também da aplicação da migração `0003_events.sql`. A validação inclui `npm run typecheck`, `npm test`, `npm run build` e `bash supabase/tests/run.sh`. `npm test` verifica o formato e a integridade dos arquivos de backup; os testes SQL usam um PostgreSQL temporário e não se conectam ao Supabase de produção. Os testes de banco usam um PostgreSQL temporário e não se conectam ao Supabase de produção.
