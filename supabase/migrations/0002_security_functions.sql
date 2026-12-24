-- Autorização: somente e-mails listados em allowed_emails.
create or replace function public.is_authorized() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.allowed_emails a
    join auth.users u on lower(u.email) = a.email
    where u.id = auth.uid()
  )
$$;

-- Bloqueia a criação de contas não autorizadas (inclusive via Google).
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'Conta não autorizada';
  end if;
  return new;
end $$;
create trigger guard_signup before insert or update of email on auth.users
  for each row execute function public.guard_signup();

alter table public.allowed_emails enable row level security; -- sem políticas: só SQL/service role
revoke all on public.allowed_emails from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles','preferences','subjects','topics','imports','questions','tags','question_versions',
    'card_states','review_logs','study_sessions','exams','exam_items','exam_templates','answers','goals','achievements',
    'notifications','drafts','files','backups','activity_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner on public.%I for all to authenticated
      using (user_id = auth.uid() and public.is_authorized())
      with check (user_id = auth.uid() and public.is_authorized())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;
grant select, insert, delete on public.allowed_emails to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Chaves estrangeiras não passam por RLS: impede referenciar registros de outro dono.
create or replace function public.check_question_owner() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.questions q where q.id = new.question_id and q.user_id = new.user_id) then
    raise exception 'Questão inexistente';
  end if;
  return new;
end $$;
create trigger owner_chk before insert or update on public.card_states for each row execute function public.check_question_owner();
create trigger owner_chk before insert or update on public.review_logs for each row execute function public.check_question_owner();
create trigger owner_chk before insert or update on public.answers for each row execute function public.check_question_owner();
create trigger owner_chk before insert or update on public.exam_items for each row execute function public.check_question_owner();

create or replace function public.validate_question() returns trigger
language plpgsql as $$
begin
  if new.type = 'mcq' then
    if jsonb_typeof(new.options) <> 'array' or jsonb_array_length(new.options) < 2 then
      raise exception 'Múltipla escolha exige ao menos 2 alternativas';
    end if;
    if (select count(*) from jsonb_array_elements(new.options) o
        where o->>'id' = new.correct_option) <> 1 then
      raise exception 'A resposta correta deve ser exatamente uma das alternativas';
    end if;
    if exists (select 1 from jsonb_array_elements(new.options) o where coalesce(trim(o->>'text'),'') = '') then
      raise exception 'Alternativa vazia';
    end if;
  elsif trim(new.back) = '' and new.statement !~ '\{\{c\d+::' then
    raise exception 'Flashcard exige verso ou lacunas cloze';
  end if;
  return new;
end $$;
create trigger validate_question before insert or update on public.questions
  for each row execute function public.validate_question();

create or replace function public.version_question() returns trigger
language plpgsql as $$
begin
  if (old.statement, old.back, old.options, old.correct_option, old.explanation, old.type)
     is distinct from (new.statement, new.back, new.options, new.correct_option, new.explanation, new.type) then
    insert into public.question_versions (user_id, question_id, snapshot) values (old.user_id, old.id, to_jsonb(old));
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger version_question before update on public.questions
  for each row execute function public.version_question();

-- Visão da biblioteca (security_invoker: respeita o RLS).
create view public.question_overview with (security_invoker = true) as
select q.*,
  coalesce(a.attempts, 0) as attempts,
  coalesce(a.hits, 0) as hits,
  coalesce(a.misses, 0) as misses,
  a.last_correct,
  a.last_answered,
  coalesce(c.state, 0) as fsrs_state,
  c.due
from public.questions q
left join lateral (
  select count(*)::int as attempts,
         count(*) filter (where correct)::int as hits,
         count(*) filter (where not correct)::int as misses,
         (array_agg(correct order by answered_at desc))[1] as last_correct,
         max(answered_at) as last_answered
  from public.answers where question_id = q.id
) a on true
left join public.card_states c on c.question_id = q.id
where q.deleted_at is null;
grant select on public.question_overview to authenticated, service_role;

-- Registra resposta + agendamento FSRS atomicamente. Repetir o mesmo id não conta duas vezes.
create or replace function public.record_answer(p jsonb) returns boolean
language plpgsql as $$
declare v_rows int; v_reps int; c jsonb := p->'card'; l jsonb := p->'log';
begin
  insert into public.answers (id, question_id, session_id, correct, selected, rating, duration_ms)
  values ((p->>'id')::uuid, (p->>'question_id')::uuid, (p->>'session_id')::uuid,
          (p->>'correct')::boolean, p->>'selected', (p->>'rating')::smallint,
          least(greatest(coalesce((p->>'duration_ms')::int, 0), 0), 600000))
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return false; end if;

  if c is not null and jsonb_typeof(c) = 'object' then
    perform pg_advisory_xact_lock(hashtext(p->>'question_id'));
    select reps into v_reps from public.card_states where question_id = (p->>'question_id')::uuid;
    if coalesce(v_reps, 0) <> (p->>'expected_reps')::int then
      raise exception 'Este cartão foi revisado em outro dispositivo. Recarregue a sessão.';
    end if;
    insert into public.card_states (question_id, due, stability, difficulty, elapsed_days, scheduled_days,
      learning_steps, reps, lapses, state, last_review)
    values ((p->>'question_id')::uuid, (c->>'due')::timestamptz, (c->>'stability')::float8,
      (c->>'difficulty')::float8, (c->>'elapsed_days')::int, (c->>'scheduled_days')::int,
      (c->>'learning_steps')::int, (c->>'reps')::int, (c->>'lapses')::int, (c->>'state')::smallint,
      (c->>'last_review')::timestamptz)
    on conflict (question_id) do update set due = excluded.due, stability = excluded.stability,
      difficulty = excluded.difficulty, elapsed_days = excluded.elapsed_days,
      scheduled_days = excluded.scheduled_days, learning_steps = excluded.learning_steps,
      reps = excluded.reps, lapses = excluded.lapses, state = excluded.state, last_review = excluded.last_review;
    insert into public.review_logs (id, question_id, rating, state, due, stability, difficulty, elapsed_days,
      scheduled_days, learning_steps, review)
    values ((p->>'id')::uuid, (p->>'question_id')::uuid, (l->>'rating')::smallint, (l->>'state')::smallint,
      (l->>'due')::timestamptz, (l->>'stability')::float8, (l->>'difficulty')::float8,
      (l->>'elapsed_days')::int, (l->>'scheduled_days')::int, (l->>'learning_steps')::int,
      (l->>'review')::timestamptz);
  end if;
  return true;
end $$;

-- Importação em lote: tudo ou nada (uma função = uma transação).
create or replace function public.import_questions(p_filename text, p_format text, p_items jsonb, p_errors jsonb)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 5000 then
    raise exception 'Importe entre 1 e 5000 questões';
  end if;
  insert into public.imports (filename, format, total, imported, errors)
  values (p_filename, p_format, jsonb_array_length(p_items) + jsonb_array_length(p_errors),
          jsonb_array_length(p_items), p_errors)
  returning id into v_id;
  insert into public.questions (type, statement, back, options, correct_option, explanation, subject_id, topic_id,
    tags, difficulty, source, dedupe_key, import_id)
  select x.type, x.statement, coalesce(x.back,''), coalesce(x.options,'[]'), x.correct_option,
    coalesce(x.explanation,''), x.subject_id, x.topic_id, coalesce(x.tags,'{}'), coalesce(x.difficulty,2),
    coalesce(x.source,''), coalesce(x.dedupe_key,''), v_id
  from jsonb_to_recordset(p_items) as x(type text, statement text, back text, options jsonb, correct_option text,
    explanation text, subject_id uuid, topic_id uuid, tags text[], difficulty smallint, source text, dedupe_key text);
  insert into public.activity_log (action, details) values ('import', jsonb_build_object('file', p_filename, 'count', jsonb_array_length(p_items)));
  return v_id;
end $$;

-- Desfazer = lixeira (preserva qualquer histórico já criado).
create or replace function public.undo_import(p_id uuid) returns int language plpgsql as $$
declare n int;
begin
  update public.questions set deleted_at = now() where import_id = p_id and deleted_at is null;
  get diagnostics n = row_count;
  update public.imports set status = 'undone' where id = p_id;
  insert into public.activity_log (action, details) values ('undo_import', jsonb_build_object('import', p_id, 'count', n));
  return n;
end $$;

-- Corrige o simulado no servidor e grava as respostas uma única vez.
create or replace function public.finish_exam(p_exam uuid, p_elapsed int) returns void language plpgsql as $$
begin
  perform 1 from public.exams where id = p_exam and status <> 'finished' for update;
  if not found then return; end if;
  update public.exam_items i set correct = (i.selected = q.correct_option)
  from public.questions q where q.id = i.question_id and i.exam_id = p_exam and i.selected is not null;
  insert into public.answers (id, question_id, exam_id, correct, selected, duration_ms)
  select gen_random_uuid(), question_id, p_exam, correct, selected,
    least(p_elapsed * 1000 / greatest(count(*) over (), 1), 600000)::int
  from public.exam_items where exam_id = p_exam and selected is not null;
  update public.exams set status = 'finished', finished_at = now(), elapsed_s = p_elapsed where id = p_exam;
end $$;

-- Estatísticas agregadas no banco (dias no fuso do usuário).
create or replace function public.stats_daily(p_tz text) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'answers', coalesce((select jsonb_agg(t) from (
        select (a.answered_at at time zone p_tz)::date as day, q.subject_id,
               count(*)::int as total, count(*) filter (where a.correct)::int as correct,
               sum(a.duration_ms)::bigint as ms
        from public.answers a join public.questions q on q.id = a.question_id
        where a.user_id = auth.uid() group by 1, 2 order by 1) t), '[]'),
    'reviews', coalesce((select jsonb_agg(t) from (
        select (review at time zone p_tz)::date as day, count(*)::int as total,
               count(*) filter (where state = 0)::int as new,
               count(*) filter (where state = 2)::int as review,
               count(*) filter (where state in (1,3))::int as learning
        from public.review_logs where user_id = auth.uid() group by 1 order by 1) t), '[]'))
$$;

create or replace function public.topic_stats() returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(t), '[]') from (
    select q.subject_id, q.topic_id,
      count(distinct q.id)::int as questions,
      count(distinct a.question_id)::int as answered,
      count(a.id)::int as attempts,
      count(a.id) filter (where a.correct)::int as hits,
      coalesce(sum(power(0.5, extract(epoch from now() - a.answered_at) / 86400 / 30)), 0) as w_total,
      coalesce(sum(power(0.5, extract(epoch from now() - a.answered_at) / 86400 / 30)) filter (where a.correct), 0) as w_hits
    from public.questions q left join public.answers a on a.question_id = q.id
    where q.user_id = auth.uid() and q.deleted_at is null
    group by 1, 2) t
$$;
