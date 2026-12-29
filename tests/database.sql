-- Entire suite rolls back fixture data.
begin;
insert into editorial.origins(id,name,kind) values('11111111-1111-4111-8111-111111111111','Test institution','institution');
do $$
declare v uuid;v2 uuid;job editorial.jobs;rev uuid;payload jsonb;checks jsonb;begin
 v:=public.ingest_document('https://example.org/a','11111111-1111-4111-8111-111111111111','hash-1','Version 1','Auteur','full','{"measureRefs":["m"]}');
 v2:=public.ingest_document('https://example.org/a','11111111-1111-4111-8111-111111111111','hash-1','Version 1','Auteur','full','{"measureRefs":["m"]}');
 if v<>v2 or (select count(*) from editorial.versions)<>1 then raise exception 'idempotence failed';end if;
 select * into job from public.claim_job();
 if job.id is null or job.attempts<>1 then raise exception 'claim failed';end if;
 if public.finish_job(job.id,gen_random_uuid()) then raise exception 'stale token accepted';end if;
 payload:=jsonb_build_object('id','22222222-2222-4222-8222-222222222222','revision',1,'articles','[]'::jsonb,'arguments','[]'::jsonb);
 select jsonb_agg(jsonb_build_object('code',code,'pass',true,'detail','test')) into checks from unnest(array['source_versions','argument_evidence','article_evidence','independent_origins','grounded_narrative','intro_budget','measure_link','bounded_sources','official_numbers','measure_identity']) code;
 rev:=public.save_revision(payload,checks,array[v],job.id,job.lease_token);
 if (select count(*) from public.publications)<>1 then raise exception 'publication failed';end if;
 v2:=public.ingest_document('https://example.org/a','11111111-1111-4111-8111-111111111111','hash-2','Version 2 corrigée','Auteur','full','{}');
 if v=v2 or exists(select 1 from public.publications) or (select status from editorial.revisions where id=rev)<>'withdrawn' then raise exception 'correction did not invalidate';end if;
 if not exists(select 1 from editorial.jobs where key like 'correct:%') then raise exception 'correction not scheduled';end if;
 if not public.finish_job(job.id,job.lease_token,'retry me') then raise exception 'retry failed';end if;
 if (select state from editorial.jobs where id=job.id)<>'queued' then raise exception 'retry not queued';end if;
end $$;
-- RLS, RPC and public write boundary.
set local role anon;
do $$ begin
 perform * from public.feed_page();
 begin perform * from editorial.versions;raise exception 'private data exposed';exception when insufficient_privilege then null;end;
 begin perform public.editorial_read('versions');raise exception 'private RPC exposed';exception when insufficient_privilege then null;end;
 begin insert into public.publications(dossier_id,revision_id,payload) values(gen_random_uuid(),gen_random_uuid(),'{}');raise exception 'anonymous write allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Stable descending cursor, excludes newer rows added between pages.
insert into public.publications(dossier_id,revision_id,payload) select gen_random_uuid(),gen_random_uuid(),jsonb_build_object('n',i) from generate_series(1,25) i;
do $$ declare cursor_id bigint;n int;begin
 select min(id) into cursor_id from public.feed_page(null,10);
 insert into public.publications(dossier_id,revision_id,payload) values(gen_random_uuid(),gen_random_uuid(),'{}');
 select count(*) into n from public.feed_page(cursor_id,10);if n<>10 then raise exception 'cursor pagination failed';end if;
 if exists(select 1 from public.feed_page(cursor_id,10) where id>=cursor_id) then raise exception 'duplicate cursor entries';end if;
end $$;
-- No job can be claimed twice while its lease is valid; concurrency cap enforced.
do $$ declare a uuid;b uuid;c uuid;d uuid;begin
 perform public.enqueue_job('concurrency-1','test','{}');perform public.enqueue_job('concurrency-2','test','{}');perform public.enqueue_job('concurrency-3','test','{}');perform public.enqueue_job('concurrency-4','test','{}');
 select id into a from public.claim_job();select id into b from public.claim_job();select id into c from public.claim_job();select id into d from public.claim_job();
 if a=b or b=c or a=c or d is not null then raise exception 'concurrency cap failed';end if;
end $$;
rollback;
\echo 'Database assertions passed: idempotence, leases, correction, RLS, pagination, concurrency cap.'
