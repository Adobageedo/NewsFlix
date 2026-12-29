-- The worker is called every fifteen seconds, only while a job is ready.
create function editorial.schedule_worker() returns void language plpgsql set search_path='' as $$
begin
 perform cron.schedule('prisme-collect','*/15 * * * *', $cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_token')),body:='{"action":"collect"}'::jsonb,timeout_milliseconds:=60000);
 $cron$);
 perform cron.schedule('prisme-work','15 seconds', $cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='prisme_worker_token')),body:='{"action":"work"}'::jsonb,timeout_milliseconds:=60000) where exists(select 1 from editorial.jobs where state='queued' and run_after<=now() or state='running' and lease_until<now());
 $cron$);
 -- Frequent runs would otherwise grow the scheduler history without bound.
 perform cron.schedule('prisme-schedule-history','20 3 * * *', $cron$
 delete from cron.job_run_details where end_time<now()-interval '3 days' and jobid in (select jobid from cron.job where jobname like 'prisme-%');
 $cron$);
end $$;
revoke execute on function editorial.schedule_worker() from public;
create or replace function public.configure_source_schedule(p_worker_url text,p_worker_token text) returns void language plpgsql security definer set search_path='' as $$
declare secret_id uuid;begin
 if p_worker_url is null or p_worker_url !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/worker$' then raise exception 'invalid_worker_url';end if;
 if p_worker_token is null or length(p_worker_token)<32 or length(p_worker_token)>8192 then raise exception 'invalid_worker_token';end if;
 if not exists(select 1 from pg_extension where extname='pg_cron') or not exists(select 1 from pg_extension where extname='pg_net') or to_regnamespace('vault') is null then raise exception 'enable_pg_cron_pg_net_and_vault_first';end if;
 select id into secret_id from vault.secrets where name='prisme_worker_url';
 if secret_id is null then perform vault.create_secret(p_worker_url,'prisme_worker_url');else perform vault.update_secret(secret_id,p_worker_url);end if;
 select id into secret_id from vault.secrets where name='prisme_worker_token';
 if secret_id is null then perform vault.create_secret(p_worker_token,'prisme_worker_token');else perform vault.update_secret(secret_id,p_worker_token);end if;
 perform editorial.schedule_worker();
end $$;

-- Identities come before votes: no vote can be published without them.
create or replace function public.claim_job() returns setof editorial.jobs language plpgsql security definer set search_path='' as $$
declare j editorial.jobs;begin
 perform pg_advisory_xact_lock(738123);
 update editorial.jobs set state='held',error='lease_expired_max_attempts' where state='running' and lease_until<now() and attempts>=max_attempts;
 if (select count(*) from editorial.jobs where state='running' and lease_until>now())>=3 then return;end if;
 select * into j from editorial.jobs where (state='queued' and run_after<=now() or state='running' and lease_until<now()) and attempts<max_attempts
 order by case when kind='collect' then 0 when kind='archive_batch' and payload->'feed'->>'format'='official_json' then 1 when kind in ('archive_batch','manual_import') then 2 else 3 end,run_after,id for update skip locked limit 1;
 if j.id is null then return;end if;
 update editorial.jobs set state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '90 seconds' where id=j.id returning * into j;
 insert into editorial.attempts(job_id,token) values(j.id,j.lease_token);return next j;
end $$;

-- This publisher refuses requests from the server (HTTP 403).
update editorial.feeds set enabled=false where url='https://www.lefigaro.fr/rss/figaro_actualites.xml';

do $$ declare is_scheduled boolean:=false;begin
 if to_regclass('cron.job') is not null then execute 'select exists(select 1 from cron.job where jobname=''prisme-work'')' into is_scheduled;end if;
 if is_scheduled then perform editorial.schedule_worker();end if;
end $$;
