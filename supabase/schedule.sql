-- Run in the Supabase SQL editor after deployment and configuring Vault.
-- Vault names: prisme_worker_url (full /functions/v1/worker URL), prisme_worker_token.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin
 if not exists(select 1 from vault.decrypted_secrets where name='prisme_worker_url') or not exists(select 1 from vault.decrypted_secrets where name='prisme_worker_token') then raise exception 'Configure prisme_worker_url and prisme_worker_token in Vault first';end if;
end $$;
select editorial.schedule_worker();
