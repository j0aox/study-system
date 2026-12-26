-- Alinha o backup ao esquema atual e valida autenticação, propriedade e estrutura.
-- Ordem: tabelas-pai antes das dependentes; replace exclui na ordem inversa.
create or replace function public.backup_tables()
returns text[] language sql immutable as $$
  select array[
    'profiles','preferences','subjects','events','topics','imports','questions','tags',
    'question_versions','card_states','review_logs','study_sessions','exams','exam_items',
    'exam_templates','answers','goals','achievements','notifications','drafts','files','activity_log'
  ]
$$;

create or replace function public.export_backup(p_user uuid default auth.uid())
returns jsonb language plpgsql stable as $$
declare t text; rows jsonb; result jsonb := '{}';
begin
  if auth.uid() is null or not public.is_authorized() then
    raise exception 'Usuário não autenticado ou não autorizado';
  end if;
  if p_user is distinct from auth.uid() then
    raise exception 'Não é permitido exportar dados de outra conta';
  end if;

  foreach t in array public.backup_tables() loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where user_id = $1',
      t
    ) into rows using auth.uid();
    result := result || jsonb_build_object(t, rows);
  end loop;

  return jsonb_build_object(
    'app','study-system','version',1,'exported_at',now(),'tables',result
  );
end $$;

create or replace function public.restore_backup(p jsonb, p_mode text)
returns jsonb language plpgsql as $$
declare
  t text; tables text[] := public.backup_tables();
  i integer; n integer; counts jsonb := '{}'; rows jsonb; sequence_name text;
begin
  if auth.uid() is null or not public.is_authorized() then
    raise exception 'Usuário não autenticado ou não autorizado';
  end if;
  if jsonb_typeof(p) is distinct from 'object'
     or p->>'app' is distinct from 'study-system'
     or p->>'version' is distinct from '1'
     or jsonb_typeof(p->'tables') is distinct from 'object' then
    raise exception 'Arquivo de backup incompatível ou inválido';
  end if;
  if p_mode is null or p_mode not in ('merge','replace') then raise exception 'Modo inválido'; end if;

  if exists (
    select 1 from jsonb_object_keys(p->'tables') as supplied(key)
    where not (supplied.key = any(tables))
  ) then
    raise exception 'O backup contém tabelas desconhecidas';
  end if;

  -- events é opcional somente para compatibilidade com backups anteriores à agenda.
  foreach t in array tables loop
    if t = 'events' and not (p->'tables' ? 'events') then continue; end if;
    if jsonb_typeof(p->'tables'->t) is distinct from 'array' then
      raise exception 'Backup incompleto ou inválido: %', t;
    end if;
    if exists (
      select 1 from jsonb_array_elements(p->'tables'->t) as item(value)
      where jsonb_typeof(item.value) is distinct from 'object'
    ) then
      raise exception 'A tabela % contém registros inválidos', t;
    end if;
  end loop;

  if p_mode = 'replace' then
    for i in reverse array_length(tables,1)..1 loop
      execute format('delete from public.%I where user_id = $1', tables[i])
        using auth.uid();
    end loop;
  end if;

  foreach t in array tables loop
    rows := coalesce(p->'tables'->t, '[]'::jsonb);
    select coalesce(
      jsonb_agg(item.value || jsonb_build_object('user_id', auth.uid())),
      '[]'::jsonb
    ) into rows
    from jsonb_array_elements(rows) as item(value);

    execute format(
      'insert into public.%I overriding system value
       select * from jsonb_populate_recordset(null::public.%I, $1)
       on conflict do nothing',
      t,t
    ) using rows;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object(t,n);
  end loop;

  sequence_name := pg_get_serial_sequence('public.question_versions','id');
  if sequence_name is not null then
    perform setval(sequence_name::regclass,
      greatest(coalesce((select max(id) from public.question_versions),0),1), true);
  end if;
  sequence_name := pg_get_serial_sequence('public.activity_log','id');
  if sequence_name is not null then
    perform setval(sequence_name::regclass,
      greatest(coalesce((select max(id) from public.activity_log),0),1), true);
  end if;

  insert into public.activity_log(action,details)
  values ('restore',jsonb_build_object('mode',p_mode,'counts',counts));
  return counts;
end $$;

-- RPCs como invoker: as políticas RLS continuam sendo aplicadas.
revoke all on function public.export_backup(uuid) from public, anon;
revoke all on function public.restore_backup(jsonb,text) from public, anon;
grant execute on function public.export_backup(uuid) to authenticated, service_role;
grant execute on function public.restore_backup(jsonb,text) to authenticated, service_role;

-- is_authorized é chamada pelas políticas, mas não precisa ser pública.
revoke all on function public.is_authorized() from public, anon;
grant execute on function public.is_authorized() to authenticated, service_role;

-- A restauração só precisa reposicionar estas duas sequências.
revoke update on all sequences in schema public from authenticated;
do $$
declare seq_name text;
begin
  foreach seq_name in array array[
    pg_get_serial_sequence('public.question_versions','id'),
    pg_get_serial_sequence('public.activity_log','id')
  ] loop
    if seq_name is not null then
      execute format('grant update on sequence %s to authenticated',seq_name);
    end if;
  end loop;
end $$;
