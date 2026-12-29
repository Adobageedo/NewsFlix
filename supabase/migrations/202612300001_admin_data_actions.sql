create view editorial.collectable_feeds as
 select f.*,case
 when o.kind='institution' and f.url ~ '^https://(data|www)\.assemblee-nationale\.fr/' then 'assembly'
 when o.kind in ('media','agency') and f.format='rss' then 'press'
 end as category from editorial.feeds f join editorial.origins o on o.id=f.origin_id;
revoke all on editorial.collectable_feeds from public,anon,authenticated;

create view editorial.todays_editorial_versions as
 select v.*,d.origin_id from editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where (o.kind in ('media','agency') or v.metadata->>'kind' in ('debate','amendment','text'))
 and v.access<>'unavailable' and length(btrim(v.content))>0
 and v.collected_at>=((now() at time zone 'Europe/Paris')::date::timestamp at time zone 'Europe/Paris')
 and v.collected_at<(((now() at time zone 'Europe/Paris')::date+1)::timestamp at time zone 'Europe/Paris');
revoke all on editorial.todays_editorial_versions from public,anon,authenticated;

create function editorial.worker_schedule_ready() returns boolean language plpgsql stable security definer set search_path='' as $$
declare ready boolean:=false;begin
 if to_regclass('cron.job') is not null then
 execute 'select exists(select 1 from cron.job where jobname=''prisme-work'' and active)' into ready;
 end if;
 return ready;
end $$;
revoke execute on function editorial.worker_schedule_ready() from public,anon,authenticated;

create function public.data_inventory() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'documents',(select count(*) from editorial.documents),'versions',(select count(*) from editorial.versions),
 'pressArticles',(select count(*) from editorial.documents d join editorial.origins o on o.id=d.origin_id where o.kind in ('media','agency')),
 'actors',(select count(*) from editorial.actors),'groups',(select count(*) from editorial.groups),'scrutins',(select count(*) from editorial.scrutins),
 'imports',(select count(*) from editorial.imports),'publications',(select count(*) from public.publications),
 'pendingRevisions',(select count(*) from editorial.revisions where status='pending'),
 'queuedJobs',(select count(*) from editorial.jobs where state in ('queued','running')),'heldJobs',(select count(*) from editorial.jobs where state='held'),
 'assemblySources',(select count(*) from editorial.collectable_feeds where enabled and category='assembly'),
 'pressSources',(select count(*) from editorial.collectable_feeds where enabled and category='press'),
 'downloads',(select count(*) from editorial.feed_checks where last_success is not null),
 'workerScheduled',editorial.worker_schedule_ready(),'day',(now() at time zone 'Europe/Paris')::date,
 'sourcesToday',(select count(*) from editorial.todays_editorial_versions)
 );
$$;

create function public.admin_fetch_sources(p_user_id uuid,p_assembly boolean,p_press boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare feed_row record;selected_count int:=0;queued_count int:=0;assembly_count int:=0;press_count int:=0;begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 if p_assembly is null or p_press is null or not(p_assembly or p_press) then raise exception 'empty_selection';end if;
 perform pg_advisory_xact_lock(738124);
 for feed_row in select * from editorial.collectable_feeds where enabled and ((p_assembly and category='assembly') or (p_press and category='press')) loop
 selected_count:=selected_count+1;
 if feed_row.category='assembly' then assembly_count:=assembly_count+1;else press_count:=press_count+1;end if;
 if exists(select 1 from editorial.jobs j where j.state in ('queued','running') and (
 (j.kind='collect' and j.payload->>'id'=feed_row.id::text) or
 (j.kind='archive_batch' and j.payload->'feed'->>'id'=feed_row.id::text))) then continue;end if;
 perform public.enqueue_job('collect:'||feed_row.id||':'||gen_random_uuid(),'collect',to_jsonb(feed_row)-'category');
 queued_count:=queued_count+1;
 end loop;
 return jsonb_build_object('selected',selected_count,'queued',queued_count,'busy',selected_count-queued_count,'assembly',assembly_count,'press',press_count,'workerScheduled',editorial.worker_schedule_ready());
end $$;

create view editorial.daily_generation_candidates as
 with candidates as (
 select distinct on (ref) v.id as version_id,ref as measure_ref
 from editorial.todays_editorial_versions v
 cross join lateral jsonb_array_elements_text(case when jsonb_typeof(v.metadata->'measureRefs')='array' then v.metadata->'measureRefs' else '[]'::jsonb end) r(ref)
 where length(ref) between 1 and 200 and exists(
 select 1 from editorial.versions other_version join editorial.documents other_document on other_document.current_version=other_version.id
 where other_document.origin_id<>v.origin_id and other_version.access<>'unavailable' and length(btrim(other_version.content))>0
 and (other_version.metadata->'measureRefs') ? ref)
 order by ref,v.collected_at desc,v.id desc
 ), keyed as (
 select *, 'daily:'||(now() at time zone 'Europe/Paris')::date||':'||measure_ref||':'||version_id as job_key from candidates
 )
 select *,(
 exists(select 1 from editorial.jobs j where j.key=keyed.job_key or (j.kind='prepare' and j.state in ('queued','running') and j.payload->>'versionId'=keyed.version_id::text and (not(j.payload ? 'measureRefs') or (j.payload->'measureRefs') ? keyed.measure_ref)))
 or exists(select 1 from public.publications p join editorial.revision_sources rs on rs.revision_id=p.revision_id
 where rs.version_id=keyed.version_id and p.payload->'relation'->>'measureId'=keyed.measure_ref
 and (p.published_at at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date)
 ) as already_requested from keyed;
revoke all on editorial.daily_generation_candidates from public,anon,authenticated;

create function public.admin_generate_today(p_user_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare candidate record;eligible_count int;existing_count int;queued_count int:=0;begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 perform pg_advisory_xact_lock(738125);
 select count(*),count(*) filter(where already_requested) into eligible_count,existing_count from editorial.daily_generation_candidates;
 for candidate in select * from editorial.daily_generation_candidates where not already_requested order by measure_ref limit 50 loop
 perform public.enqueue_job(candidate.job_key,'prepare',jsonb_build_object('versionId',candidate.version_id,'measureRefs',jsonb_build_array(candidate.measure_ref),'requestedDay',(now() at time zone 'Europe/Paris')::date));
 queued_count:=queued_count+1;
 end loop;
 return jsonb_build_object('day',(now() at time zone 'Europe/Paris')::date,'sourcesToday',(select count(*) from editorial.todays_editorial_versions),
 'eligible',eligible_count,'queued',queued_count,'existing',existing_count,'remaining',greatest(0,eligible_count-existing_count-queued_count),'workerScheduled',editorial.worker_schedule_ready());
end $$;

create function public.candidate_versions_for_measure(p_version uuid,p_ref text) returns jsonb language sql stable security definer set search_path='' as $$
 with anchor as (
 select v.*,d.origin_id from editorial.versions v join editorial.documents d on d.current_version=v.id
 where v.id=p_version and (v.metadata->'measureRefs') ? p_ref
 ) select coalesce(jsonb_agg(x),'[]') from (
 select v.id,v.hash,v.content,v.author,v.access,o.name as origin,true as current,d.url,v.metadata
 from anchor a cross join editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where (v.metadata->'measureRefs') ? p_ref and v.access<>'unavailable'
 order by (v.id=p_version) desc,(d.origin_id<>a.origin_id) desc,v.collected_at desc,v.id limit 6
 ) x;
$$;

create or replace function public.admin_overview(p_user_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 return jsonb_build_object(
 'inventory',public.data_inventory(),'sources',public.official_source_status(),
 'imports',(select coalesce(jsonb_agg(x),'[]') from (select * from editorial.imports order by created_at desc,id limit 100) x),
 'jobs',(select coalesce(jsonb_agg(x),'[]') from (select id,kind,state,attempts,error,created_at from editorial.jobs order by created_at desc,id limit 100) x),
 'pending',(select coalesce(jsonb_agg(x),'[]') from (select id,reason,created_at from editorial.revisions where status='pending' order by created_at desc,id limit 100) x));
end $$;
revoke execute on function public.data_inventory(),public.admin_fetch_sources(uuid,boolean,boolean),public.admin_generate_today(uuid),public.candidate_versions_for_measure(uuid,text) from public,anon,authenticated;
grant execute on function public.data_inventory(),public.admin_fetch_sources(uuid,boolean,boolean),public.admin_generate_today(uuid),public.candidate_versions_for_measure(uuid,text) to service_role;
