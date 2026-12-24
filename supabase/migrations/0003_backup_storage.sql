-- Ordem respeita as chaves estrangeiras.
create or replace function public.backup_tables() returns text[] language sql immutable as $$
  select array['profiles','preferences','subjects','topics','imports','questions','tags','question_versions',
    'card_states','review_logs','study_sessions','exams','exam_items','exam_templates','answers','goals',
    'achievements','notifications','drafts','files','activity_log']
$$;

create or replace function public.export_backup(p_user uuid default auth.uid()) returns jsonb
language plpgsql stable as $$
declare t text; rows jsonb; result jsonb := '{}';
begin
  foreach t in array public.backup_tables() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where user_id = $1', t)
      into rows using p_user;
    result := result || jsonb_build_object(t, rows);
  end loop;
  return jsonb_build_object('app', 'study-system', 'version', 1, 'exported_at', now(), 'tables', result);
end $$;

-- p_mode 'merge': adiciona o que falta. 'replace': apaga tudo e recria. Qualquer erro reverte tudo.
create or replace function public.restore_backup(p jsonb, p_mode text) returns jsonb
language plpgsql as $$
declare t text; tables text[] := public.backup_tables(); i int; n int; counts jsonb := '{}'; rows jsonb;
begin
  if p->>'app' is distinct from 'study-system' or (p->>'version')::int is distinct from 1 then
    raise exception 'Arquivo de backup incompatível';
  end if;
  if p_mode not in ('merge','replace') then raise exception 'Modo inválido'; end if;
  foreach t in array tables loop
    if jsonb_typeof(p->'tables'->t) is distinct from 'array' then raise exception 'Backup incompleto: %', t; end if;
  end loop;

  if p_mode = 'replace' then
    for i in reverse array_length(tables, 1)..1 loop
      execute format('delete from public.%I where user_id = auth.uid()', tables[i]);
    end loop;
  end if;

  foreach t in array tables loop
    select coalesce(jsonb_agg(r || jsonb_build_object('user_id', auth.uid())), '[]')
      into rows from jsonb_array_elements(p->'tables'->t) r;
    execute format('insert into public.%I overriding system value select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', t, t)
      using rows;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object(t, n);
  end loop;

  -- mantém as sequências à frente dos ids restaurados
  perform setval(pg_get_serial_sequence('public.question_versions','id'), greatest((select max(id) from public.question_versions), 1));
  perform setval(pg_get_serial_sequence('public.activity_log','id'), greatest((select max(id) from public.activity_log), 1));
  insert into public.activity_log (action, details) values ('restore', jsonb_build_object('mode', p_mode, 'counts', counts));
  return counts;
end $$;
grant update on all sequences in schema public to authenticated;

-- Buckets privados; cada usuário só acessa a própria pasta (<uid>/...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media', 'media', false, 5242880, array['image/png','image/jpeg','image/webp','image/gif']),
  ('backups', 'backups', false, 52428800, array['application/json'])
on conflict (id) do nothing;

create policy own_folder on storage.objects for all to authenticated
  using (bucket_id in ('media','backups') and (storage.foldername(name))[1] = auth.uid()::text and public.is_authorized())
  with check (bucket_id in ('media','backups') and (storage.foldername(name))[1] = auth.uid()::text and public.is_authorized());
