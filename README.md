# Study System

Plataforma pessoal de estudos: questões, flashcards, simulados e repetição espaçada (FSRS, via `ts-fsrs`).
Next.js (App Router) + TypeScript + Tailwind + Supabase (Postgres, Auth, Storage) + Recharts.

## Instalação (cerca de 20 minutos)

1. **Supabase**: crie um projeto em supabase.com.
2. **Banco**: no SQL Editor, rode em ordem os arquivos de `supabase/migrations/` (0001, 0002, 0003).
3. **Autorize seu e-mail** (em minúsculas), ainda no SQL Editor:
   ```sql
   insert into public.allowed_emails values ('voce@exemplo.com');
   ```
4. **Crie sua conta** em Authentication > Users > Add user (marque o e-mail como confirmado).
   Depois desative "Allow new users to sign up" em Authentication > Sign In / Providers.
5. **URLs**: em Authentication > URL Configuration, defina o Site URL e adicione
   `http://localhost:3000/auth/callback` e `https://SEU-APP/auth/callback` (inclua também `?next=/reset`, ou use `/**`).
6. **Google (opcional)**: crie um cliente OAuth no Google Cloud, use o redirect que o Supabase mostra e
   cole ID e segredo em Authentication > Providers > Google.
7. **Variáveis**: `cp .env.example .env.local` e preencha.
8. `npm install && npm run dev`, depois abra http://localhost:3000.

Requer Node 20.9 ou mais novo.

## Publicação (Vercel)

Envie o código a um repositório privado, importe na Vercel, cadastre as variáveis do `.env.example`
e publique. Depois ajuste as URLs do passo 5 e rode `supabase/agendamento.sql` (troque os dois valores).

`SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` e `RESEND_API_KEY` são segredos de servidor: nunca use o
prefixo `NEXT_PUBLIC_` neles.

## Lembretes por e-mail

Crie uma conta em resend.com, verifique um domínio (sem domínio, o remetente de teste só envia para o
e-mail da própria conta), preencha `RESEND_API_KEY` e `EMAIL_FROM` e ative em Configurações > Notificações.
Há no máximo um lembrete por dia; falhas são tentadas até 3 vezes (ficam em `notifications.last_error`).
A recuperação de senha usa o e-mail do Supabase Auth (configure SMTP próprio para uso confiável).

## Backup e recuperação

- **Manual** (Configurações > Backup e dados): arquivo com todos os dados e imagens, com verificação SHA-256.
- **Automático**: diário ou semanal, no bucket `backups`, últimos 30. Guarda os dados; as imagens ficam no
  bucket `media`. Como está no mesmo projeto do Supabase, **baixe também um backup manual periodicamente**.
- **Restaurar**: "Mesclar" adiciona o que falta; "Substituir" recria tudo (baixa antes uma cópia de segurança).
  O banco é alterado numa única transação.
- **Projeto novo**: repita os passos 2 a 4, entre na conta e restaure o arquivo manual em modo "Substituir".
- Exportar questões (JSON/CSV) **não** é backup: não leva histórico nem agendamento.

## Regras de funcionamento

- **Sessões extras**: praticar um cartão antes do vencimento registra a resposta, mas não muda a data.
  Passos de aprendizagem podem ser antecipados em até 20 minutos. Cartões novos só entram no agendamento
  em revisão automática, matéria ou assunto.
- **Limites diários** valem para a revisão automática.
- **Múltipla escolha**: erro = "Errei"; acerto permite Difícil, Bom ou Fácil.
- **Simulados**: só múltipla escolha; alimentam estatísticas e caderno de erros, não o FSRS.
- **Domínio** = 80 × acerto recente (meia-vida de 30 dias) + 20 × cobertura; exige 10 respostas em 5 questões
  (menos, se o assunto tiver menos questões). Código em `src/lib/stats.ts`.

## Importação

JSON (`questions`, `cards`, `flashcards` ou lista) e CSV (com cabeçalho, ou duas colunas frente/verso).
Campos desconhecidos podem ser mapeados na tela. Limites: 5 MB e 5.000 itens.

## Estrutura

```
src/app/(app)      páginas com menu        src/lib        regras de negócio (FSRS, importação, estatísticas)
src/app/(focus)    modo foco e simulado    src/components interface
src/app/api/cron   lembretes e backup      supabase/      migrações, testes e agendamento
```

## Testes

`npm test` (regras de negócio) · `npm run typecheck` · `npm run test:db` (sobe um Postgres temporário;
requer PostgreSQL 15+ no computador, Linux/macOS).

## Limites desta versão

- Componentes próprios no estilo shadcn/ui, sem a biblioteca.
- Alternativas ficam em JSON dentro da questão (validadas por gatilho), não em tabela separada.
- Formatação de texto em Markdown, com pré-visualização (não é um editor visual).
- Um cartão com várias lacunas cloze oculta todas de uma vez.
- Parâmetros FSRS podem ser informados, mas o sistema não os otimiza a partir do histórico.
- Duplicatas: mesmo enunciado ignorando acentos, caixa e pontuação (não detecta paráfrases).


## Identidade visual MONO

A identidade padrão é monocromática: preto, branco e escala de cinza. Verde, vermelho e âmbar são reservados a estados semânticos (sucesso, erro e atenção). Em Configurações > Aparência, estão disponíveis os temas automático, MONO claro, MONO escuro, Sépia (papel quente e terracota) e Oceano (azul profundo). A cor de destaque é configurável pela bolinha ao lado do botão de saída na barra lateral; ela personaliza ações e elementos primários sem substituir as cores semânticas de sucesso, erro e atenção.


## Referências para o redesign de interfaces

As referências técnicas e os critérios para aproveitar Coss UI, AlignUI, daisyUI, HeroUI e Ant Design estão documentados em [docs/ui-reference-systems.md](docs/ui-reference-systems.md). O projeto mantém o Design System MONO próprio e não instala essas bibliotecas em conjunto.
