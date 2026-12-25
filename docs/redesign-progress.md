# Progresso da reconstrução MONO

Este documento registra o estado real do redesign. A branch permanece isolada de `main` e da produção.

## Direção de interface

- Identidade MONO: preto, branco e cinzas; cores semânticas apenas para estados.
- Layout responsivo com tablet e desktop como prioridades equivalentes; celular continua suportado.
- Referências de composição e componentes: Coss UI e AlignUI principalmente; daisyUI, HeroUI e Ant Design como referências pontuais.
- Não instalar múltiplos sistemas de componentes concorrentes. A implementação usa componentes próprios e padrões selecionados.

## Telas remodeladas nesta etapa

- **Painel:** composição editorial com hero de progresso, indicadores, fila por matéria, histórico de estudo e agenda lateral.
- **Meu dia:** área de sessão recomendada em dois painéis, progresso e retomada de sessões; mantém seleção de matéria/assunto e filtros personalizados.
- **Simulados:** histórico em cartões responsivos com resultado, status e ação principal; configuração de prova mantida.
- **Biblioteca:** área de visão do acervo, busca principal e filtros avançados recolhíveis.
- **Matérias:** cartões de coleção com indicadores, precisão, assuntos e ações de estudo; formulário de criação com identificação e estrutura inicial em painéis separados.
- **Caderno de erros:** fila de recuperação em cartões selecionáveis, com métricas e painel de contexto.
- **Metas:** destaque para consistência, sequência e metas individuais.
- **Estatísticas:** hero de desempenho e indicadores analíticos.
- **Calendário:** navegação mensal dedicada e consulta de atividade/revisões.
- **Configurações:** navegação lateral responsiva por seção.
- **Editor de questões:** espaço de autoria em colunas, painel contextual e escolha visual de formato.
- **Importação:** fluxo de três etapas com seleção, conferência e confirmação.
- **Login:** composição dividida, editorial e responsiva.
- **Modo de estudo:** trilho contextual com matéria, assunto, progresso e atalhos em telas largas.
- **Simulado em execução:** tela de preparação e retomada com resumo da avaliação.
- **Resultado do simulado:** relatório com aproveitamento, indicadores e análise por matéria/assunto.
- **Recuperação de senha:** tela alinhada à nova experiência de conta.

## Funcionalidade preservada

As alterações são principalmente de apresentação e organização. Os fluxos existentes de autenticação, Supabase, FSRS, sessões, questões, simulados, histórico, importação, backup e configurações continuam usando a lógica atual. Não houve migração de banco, alteração de schema nem publicação.

## Validação

- TypeScript, testes unitários e build de produção passaram em commits intermediários que incluem Painel, Meu dia, Simulados, Biblioteca, Matérias, Caderno de erros, Metas, Configurações, Login, Editor, Importação, modo de estudo, calendário, preparação e resultado de simulados.
- A criação de matéria e a recuperação de senha estão na execução de validação mais recente.
- Ainda não foi feita inspeção visual real em navegador nas viewports tablet/desktop nem foram geradas capturas comparativas. Não considerar o trabalho finalizado até essa etapa.
- O ZIP de entrega precisa ser gerado a partir do SHA final validado, não de artifacts anteriores.

## Próximas frentes

1. Revisar as telas restantes e seus estados vazios/carregamento/erro.
2. Refinar modais, formulários, tabelas, filtros e estados de interação.
3. Verificar tablet, desktop e celular em navegador real; corrigir overflow e hierarquia.
4. Gerar capturas antes/depois reais e empacotar a versão final.
5. Conferir fluxos completos sem usar dados de produção para testes destrutivos.
