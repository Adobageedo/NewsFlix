alter table editorial.feeds drop constraint feeds_format_check;
alter table editorial.feeds add constraint feeds_format_check check(format in ('rss','scrutins','official_json','official_archive'));
alter table editorial.feeds add column interval_seconds int not null default 900 check(interval_seconds between 900 and 604800);
create table editorial.feed_checks(
 feed_id uuid primary key references editorial.feeds on delete cascade,
 checked_at timestamptz not null default now(),last_success timestamptz,
 etag text,last_modified text,hash text,path text,bytes bigint check(bytes>=0),file_count int check(file_count>=0),error text
);
alter table editorial.feed_checks enable row level security;
revoke all on editorial.feed_checks from public,anon,authenticated;

create function public.feed_cache(p_feed uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',f.enabled,'url',f.url,'format',f.format,'etag',c.etag,'last_modified',c.last_modified,'hash',c.hash)
 from editorial.feeds f left join editorial.feed_checks c on c.feed_id=f.id where f.id=p_feed;
$$;
create function public.record_feed_collection(p_feed uuid,p_result jsonb,p_job uuid,p_token uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform editorial.assert_lease(p_job,p_token);
 if p_job is null or not exists(select 1 from editorial.jobs where id=p_job and kind='collect' and payload->>'id'=p_feed::text) then raise exception 'collection_job_mismatch';end if;
 if not coalesce(p_result->>'state' in ('downloaded','not_modified','failed'),false) then raise exception 'invalid_collection_state';end if;
 insert into editorial.feed_checks(feed_id) values(p_feed) on conflict do nothing;
 update editorial.feed_checks set checked_at=now(),
 last_success=case when p_result->>'state'='failed' then last_success else now() end,
 error=case when p_result->>'state'='failed' then left(p_result->>'error',500) else null end,
 etag=case when p_result->>'state'='downloaded' then p_result->>'etag' else coalesce(p_result->>'etag',etag) end,
 last_modified=case when p_result->>'state'='downloaded' then p_result->>'lastModified' else coalesce(p_result->>'lastModified',last_modified) end,
 hash=coalesce(p_result->>'hash',hash),path=coalesce(p_result->>'path',path),
 bytes=coalesce((p_result->>'bytes')::bigint,bytes),file_count=coalesce((p_result->>'fileCount')::int,file_count)
 where feed_id=p_feed;
 if p_result->>'state'<>'failed' then update editorial.feeds set last_collected=now() where id=p_feed;end if;
end $$;

create function public.queue_due_feeds() returns int language plpgsql security definer set search_path='' as $$
declare feed_row editorial.feeds;n int:=0;begin
 perform pg_advisory_xact_lock(738124);
 for feed_row in select f.* from editorial.feeds f left join editorial.feed_checks c on c.feed_id=f.id
 where f.enabled and (c.checked_at is null or c.checked_at<now()-make_interval(secs=>f.interval_seconds))
 and not exists(select 1 from editorial.jobs j where j.state in ('queued','running') and (
 (j.kind='collect' and j.payload->>'id'=f.id::text) or
 (j.kind='archive_batch' and j.payload->'feed'->>'id'=f.id::text)))
 loop
 perform public.enqueue_job('collect:'||feed_row.id||':'||gen_random_uuid(),'collect',to_jsonb(feed_row));n:=n+1;
 end loop;
 return n;
end $$;
create function public.official_source_status() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('url',f.url,'format',f.format,'enabled',f.enabled,'intervalSeconds',f.interval_seconds,
 'checkedAt',c.checked_at,'lastSuccess',c.last_success,'bytes',c.bytes,'fileCount',c.file_count,'error',c.error) order by f.url),'[]')
 from editorial.feeds f left join editorial.feed_checks c on c.feed_id=f.id join editorial.origins o on o.id=f.origin_id where o.kind='institution';
$$;

create function public.configure_official_sources(p_sources jsonb) returns void language plpgsql security definer set search_path='' as $$
declare source jsonb;origin uuid;origin_name text;begin
 if p_sources is null or jsonb_typeof(p_sources) is distinct from 'array' or jsonb_array_length(p_sources) not between 1 and 20 then raise exception 'invalid_source_list';end if;
 for source in select * from jsonb_array_elements(p_sources) loop
 if source->>'url' !~ '^https://(data\.assemblee-nationale\.fr|www\.assemblee-nationale\.fr|data\.senat\.fr|www\.senat\.fr|www\.legifrance\.gouv\.fr)/[^[:space:]#]+$'
 or source->>'format' not in ('scrutins','official_json','official_archive') or (source->>'legislature')::int<1
 or (source->>'intervalSeconds')::int not between 900 and 604800
 or source->>'url' is null or source->>'format' is null or source->>'legislature' is null or source->>'intervalSeconds' is null then raise exception 'invalid_official_source';end if;
 origin_name:=case when source->>'url' like 'https://%assemblee-nationale.fr/%' then 'Assemblée nationale' when source->>'url' like 'https://%senat.fr/%' then 'Sénat' else 'Légifrance' end;
 insert into editorial.origins(name,kind) values(origin_name,'institution') on conflict(name) do update set kind='institution' returning id into origin;
 insert into editorial.feeds(origin_id,url,enabled,access,allowed_hosts,format,legislature,interval_seconds)
 values(origin,source->>'url',true,'full',array[split_part(source->>'url','/',3)],source->>'format',(source->>'legislature')::int,(source->>'intervalSeconds')::int)
 on conflict(url) do update set enabled=true,interval_seconds=excluded.interval_seconds
 where editorial.feeds.format=excluded.format and editorial.feeds.origin_id=excluded.origin_id and editorial.feeds.legislature=excluded.legislature;
 if not found then raise exception 'existing_source_configuration_conflict';end if;
 end loop;
end $$;
revoke execute on function public.feed_cache(uuid),public.record_feed_collection(uuid,jsonb,uuid,uuid),public.queue_due_feeds(),public.official_source_status(),public.configure_official_sources(jsonb) from public,anon,authenticated;
grant execute on function public.feed_cache(uuid),public.record_feed_collection(uuid,jsonb,uuid,uuid),public.queue_due_feeds(),public.official_source_status(),public.configure_official_sources(jsonb) to service_role;
create index active_feed_collection on editorial.jobs((payload->>'id')) where kind='collect' and state in ('queued','running');
create index active_feed_archive on editorial.jobs((payload->'feed'->>'id')) where kind='archive_batch' and state in ('queued','running');

create or replace function public.claim_job() returns setof editorial.jobs language plpgsql security definer set search_path='' as $$
declare j editorial.jobs;begin
 perform pg_advisory_xact_lock(738123);
 update editorial.jobs set state='held',error='lease_expired_max_attempts' where state='running' and lease_until<now() and attempts>=max_attempts;
 if (select count(*) from editorial.jobs where state='running' and lease_until>now())>=3 then return;end if;
 select * into j from editorial.jobs where (state='queued' and run_after<=now() or state='running' and lease_until<now()) and attempts<max_attempts
 order by case kind when 'collect' then 0 when 'archive_batch' then 1 when 'manual_import' then 1 else 2 end,run_after,id for update skip locked limit 1;
 if j.id is null then return;end if;
 update editorial.jobs set state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '90 seconds' where id=j.id returning * into j;
 insert into editorial.attempts(job_id,token) values(j.id,j.lease_token);return next j;
end $$;

create or replace function public.admin_overview(p_user_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 return jsonb_build_object(
 'sources',public.official_source_status(),
 'imports',(select coalesce(jsonb_agg(x),'[]') from (select * from editorial.imports order by created_at desc,id limit 100) x),
 'jobs',(select coalesce(jsonb_agg(x),'[]') from (select id,kind,state,attempts,error,created_at from editorial.jobs order by created_at desc,id limit 100) x),
 'pending',(select coalesce(jsonb_agg(x),'[]') from (select id,reason,created_at from editorial.revisions where status='pending' order by created_at desc,id limit 100) x)
 );
end $$;
