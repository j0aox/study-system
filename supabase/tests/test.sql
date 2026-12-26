\set ON_ERROR_STOP on
create or replace function public.expect_error(q text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'deveria ter falhado: %', q;
end $$;
grant execute on function public.expect_error(text) to authenticated, anon;

insert into public.allowed_emails values ('dono@x.com');
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'dono@x.com');
-- cadastro não autorizado é bloqueado
select expect_error($$insert into auth.users values ('00000000-0000-0000-0000-000000000009','intruso@x.com')$$);
-- usuário que existe mas foi removido da lista não enxerga nada
insert into public.allowed_emails values ('outro@x.com');
insert into auth.users values ('00000000-0000-0000-0000-000000000002', 'outro@x.com');
delete from public.allowed_emails where email = 'outro@x.com';

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

insert into subjects (id, name) values ('10000000-0000-0000-0000-000000000001', 'Matemática');
insert into topics (id, subject_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Porcentagem');
insert into events (title,date,subject_id) values ('Revisão inicial','2026-12-26','10000000-0000-0000-0000-000000000001');

select import_questions('a.json', 'json', '[
 {"type":"mcq","statement":"2+2?","options":[{"id":"a","text":"3"},{"id":"b","text":"4"}],"correct_option":"b","subject_id":"10000000-0000-0000-0000-000000000001","topic_id":"20000000-0000-0000-0000-000000000001"},
 {"type":"flashcard","statement":"Capital do CE?","back":"Fortaleza","subject_id":"10000000-0000-0000-0000-000000000001"}]', '[]') as import_id \gset

-- importação transacional: um item inválido reverte o lote inteiro
select expect_error($$select import_questions('b.json','json','[
 {"type":"flashcard","statement":"ok","back":"ok","subject_id":"10000000-0000-0000-0000-000000000001"},
 {"type":"mcq","statement":"ruim","options":[{"id":"a","text":"x"}],"correct_option":"a","subject_id":"10000000-0000-0000-0000-000000000001"}]','[]')$$);
do $$ begin assert (select count(*) from questions) = 2, 'lote parcial gravado';
              assert (select count(*) from imports) = 1; end $$;

select expect_error($$delete from subjects$$);

-- resposta idempotente e controle de concorrência
create temp table payload as select jsonb_build_object('id', gen_random_uuid(), 'question_id', (select id from questions where type='mcq'),
  'correct', false, 'rating', 1, 'duration_ms', 3000, 'expected_reps', 0,
  'card', '{"due":"2030-01-01","stability":1,"difficulty":5,"elapsed_days":0,"scheduled_days":0,"learning_steps":0,"reps":1,"lapses":0,"state":1,"last_review":"2026-01-01"}'::jsonb,
  'log', '{"rating":1,"state":0,"due":"2026-01-01","stability":0,"difficulty":0,"elapsed_days":0,"scheduled_days":0,"learning_steps":0,"review":"2026-01-01"}'::jsonb) as p;
do $$ begin
  assert record_answer((select p from payload));
  assert not record_answer((select p from payload)), 'contou duas vezes';
  assert (select count(*) from answers) = 1 and (select count(*) from review_logs) = 1;
end $$;
select expect_error($$select record_answer((select p || jsonb_build_object('id', gen_random_uuid()) from payload))$$);
do $$ begin assert (select count(*) from answers) = 1, 'resposta órfã após conflito'; end $$;

-- versão do histórico e visão
update questions set statement = '2 + 2 = ?' where type = 'mcq';
do $$ begin
  assert (select count(*) from question_versions) = 1;
  assert (select misses from question_overview where type='mcq') = 1;
  assert jsonb_array_length(stats_daily('America/Fortaleza')->'answers') = 1;
  assert jsonb_array_length(topic_stats()) = 2;
end $$;

-- simulado corrigido no servidor uma única vez
insert into exams (id, title) values ('30000000-0000-0000-0000-000000000001', 'S1');
insert into exam_items (exam_id, question_id, position, selected) select '30000000-0000-0000-0000-000000000001', id, 0, 'b' from questions where type='mcq';
select finish_exam('30000000-0000-0000-0000-000000000001', 60);
select finish_exam('30000000-0000-0000-0000-000000000001', 60);
do $$ begin assert (select correct from exam_items); assert (select count(*) from answers) = 2; end $$;

-- Backup inclui a agenda; merge é idempotente e replace reproduz o estado exportado.
create temp table bk as select export_backup() as b;
do $body$ begin assert jsonb_array_length((select b->'tables'->'events' from bk)) = 1; end $body$;
insert into events(title,date) values ('Evento temporário','2026-12-27');
delete from answers;
do $body$ begin
  perform restore_backup((select b from bk),'merge');
  perform restore_backup((select b from bk),'merge');
  assert (select count(*) from answers)=2,'merge duplicou ou não recuperou respostas';
  assert (select count(*) from events)=2,'merge deveria preservar evento atual';
end $body$;
do $body$ begin perform restore_backup((select b from bk),'replace'); end $body$;
do $body$ declare a jsonb := (select b->'tables' from bk); b jsonb := export_backup()->'tables'; t text; begin
  foreach t in array backup_tables() loop
    if t <> 'activity_log' then
      assert (select coalesce(jsonb_agg(e order by e::text),'[]') from jsonb_array_elements(a->t) e)
           = (select coalesce(jsonb_agg(e order by e::text),'[]') from jsonb_array_elements(b->t) e),'diferença em '||t;
    end if;
  end loop;
  assert (select count(*) from events)=1,'replace não substituiu eventos';
end $body$;
select expect_error($q$select restore_backup('{"app":"study-system","version":1,"tables":{}}','replace')$q$);
-- Estruturas malformadas são rejeitadas antes de alterar os dados existentes.
create temp table invalid_backup_cases as
select
  jsonb_set(b, ARRAY['tables','unexpected'], '[]'::jsonb, true) as unknown_table,
  jsonb_set(
    b, ARRAY['tables','questions'],
    (b->'tables'->'questions') || jsonb_build_array('nao-e-objeto')
  ) as invalid_row,
  jsonb_set(
    b, ARRAY['tables','questions'],
    (b->'tables'->'questions') || jsonb_build_array(
      jsonb_build_object('type','mcq','statement','registro incompleto')
    )
  ) as broken_replace
from bk;
select expect_error($q$select restore_backup((select unknown_table from invalid_backup_cases),'merge')$q$);
select expect_error($q$select restore_backup((select invalid_row from invalid_backup_cases),'replace')$q$);
-- Falha depois dos DELETEs precisa reverter a restauração inteira.
select expect_error($q$select restore_backup((select broken_replace from invalid_backup_cases),'replace')$q$);
do $body$ begin
  assert (select count(*) from questions) = 2, 'replace inválido apagou questões existentes';
  assert (select count(*) from events) = 1, 'replace inválido apagou eventos existentes';
  assert (select count(*) from answers) = 2, 'replace inválido apagou respostas existentes';
end $body$;

-- As sequências continuam acima dos IDs restaurados.
do $body$
declare
  previous_version bigint;
  next_version bigint;
  previous_activity bigint;
  next_activity bigint;
begin
  select coalesce(max(id),0) into previous_version from question_versions;
  update questions set statement = statement || ' ' where type = 'mcq';
  select max(id) into next_version from question_versions;
  assert next_version > previous_version, 'sequência de question_versions não avançou';

  select coalesce(max(id),0) into previous_activity from activity_log;
  insert into activity_log(action) values ('sequence-test') returning id into next_activity;
  assert next_activity > previous_activity, 'sequência de activity_log não avançou';
end $body$;

select expect_error($q$select export_backup('00000000-0000-0000-0000-000000000002'::uuid$q$);
do $body$ begin assert (select count(*) from questions)=2; end $body$;

select undo_import((select id from imports limit 1));
do $$ begin assert (select count(*) from question_overview) = 0; assert (select count(*) from answers) = 2; end $$;

-- isolamento: outro usuário (não autorizado) não lê nem grava
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $body$ begin
  assert (select count(*) from subjects) = 0 and (select count(*) from questions) = 0;
end $body$;
select expect_error($q$select restore_backup((select b from bk),'replace')$q$);
select expect_error($q$select export_backup()$q$);
select expect_error($q$insert into subjects (name) values ('x')$q$);
select expect_error($q$select * from allowed_emails$q$);
reset role;
set role anon;
select expect_error($q$select * from questions$q$);
select expect_error($q$select public.is_authorized()$q$);
select expect_error($q$select public.export_backup()$q$);
reset role;
\echo TESTES DE BANCO: OK
