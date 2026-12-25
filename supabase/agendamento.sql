-- Rode UMA VEZ no SQL Editor, DEPOIS de publicar a aplicação. Troque os dois valores.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://SEU-APP.vercel.app', 'app_url');
select vault.create_secret('O-MESMO-VALOR-DE-CRON_SECRET', 'cron_secret');

create or replace function public.call_cron(path text) returns void language sql security definer set search_path = public as $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || path,
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 30000)
$$;
revoke execute on function public.call_cron(text) from public, anon, authenticated;

select cron.schedule('lembretes', '5 * * * *', $$select public.call_cron('/api/cron/reminders')$$);
select cron.schedule('backup', '30 6 * * *', $$select public.call_cron('/api/cron/backup')$$);
