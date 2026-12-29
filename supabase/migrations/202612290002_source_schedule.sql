-- Hosted Supabase supplies these extensions; the plain PostgreSQL test harness does not.
do $$ begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then create extension if not exists pg_cron;end if;
 if exists(select 1 from pg_available_extensions where name='pg_net') then create extension if not exists pg_net;end if;
end $$;

create function public.configure_source_schedule(p_worker_url text,p_worker_token text) returns void language plpgsql security definer set search_path='' as $$
declare secret_id uuid;begin
 if p_worker_url is null or p_worker_url !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/worker$' then raise exception 'invalid_worker_url';end if;
 if p_worker_token is null or length(p_worker_token)<32 or length(p_worker_token)>8192 then raise exception 'invalid_worker_token';end if;
 if not exists(select 1 from pg_extension where extname='pg_cron') or not exists(select 1 from pg_extension where extname='pg_net') or to_regnamespace('vault') is null then raise exception 'enable_pg_cron_pg_net_and_vault_first';end if;
 select id into secret_id from vault.secrets where name='prisme_worker_url';
 if secret_id is null then perform vault.create_secret(p_worker_url,'prisme_worker_url');else perform vault.update_secret(secret_id,p_worker_url);end if;
 select id into secret_id from vault.secrets where name='prisme_worker_token';
 if secret_id is null then perform vault.create_secret(p_worker_token,'prisme_worker_token');else perform vault.update_secret(secret_id,p_worker_token);end if;
 perform cron.schedule('prisme-collect','*/15 * * * *', $cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_token')),body:='{"action":"collect"}'::jsonb,timeout_milliseconds:=60000);
 $cron$);
 perform cron.schedule('prisme-work','* * * * *', $cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_token')),body:='{"action":"work"}'::jsonb,timeout_milliseconds:=60000);
 $cron$);
end $$;
revoke execute on function public.configure_source_schedule(text,text) from public,anon,authenticated;
grant execute on function public.configure_source_schedule(text,text) to service_role;

create function public.enable_official_automation(p_sources jsonb,p_worker_url text,p_worker_token text) returns int language plpgsql security definer set search_path='' as $$
begin
 perform public.configure_source_schedule(p_worker_url,p_worker_token);
 perform public.configure_official_sources(p_sources);
 return public.queue_due_feeds();
end $$;
revoke execute on function public.enable_official_automation(jsonb,text,text) from public,anon,authenticated;
grant execute on function public.enable_official_automation(jsonb,text,text) to service_role;
