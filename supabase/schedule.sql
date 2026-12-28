-- Run in the Supabase SQL editor after deployment and configuring Vault.
-- Vault names: prisme_worker_url (full /functions/v1/worker URL), prisme_worker_token.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin
 if not exists(select 1 from vault.decrypted_secrets where name='prisme_worker_url') or not exists(select 1 from vault.decrypted_secrets where name='prisme_worker_token') then raise exception 'Configure prisme_worker_url and prisme_worker_token in Vault first';end if;
end $$;
select cron.schedule('prisme-collect','*/15 * * * *', $cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_token')),body:='{"action":"collect"}'::jsonb,timeout_milliseconds:=60000);
$cron$);
select cron.schedule('prisme-work','* * * * *', $cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_token')),body:='{"action":"work"}'::jsonb,timeout_milliseconds:=60000);
$cron$);
