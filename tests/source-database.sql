begin;
do $$ declare source jsonb;feed uuid;job editorial.jobs;n int;previous_success timestamptz;stored_version uuid;origin uuid;next_job editorial.jobs;begin
 source:='[{"name":"Synthetic source","url":"https://data.assemblee-nationale.fr/synthetic-test.zip","format":"scrutins","legislature":17,"intervalSeconds":900}]';
 perform public.configure_official_sources(source);
 select id into feed from editorial.feeds where url='https://data.assemblee-nationale.fr/synthetic-test.zip';
 if feed is null then raise exception 'source not configured';end if;
 if public.queue_due_feeds()<>1 or public.queue_due_feeds()<>0 then raise exception 'duplicate collection scheduled';end if;
 select * into job from public.claim_job();
 begin
 perform public.record_feed_collection(gen_random_uuid(),'{"state":"downloaded"}',job.id,job.lease_token);
 raise exception 'cross-feed write accepted';exception when raise_exception then if sqlerrm<>'collection_job_mismatch' then raise;end if;end;
 begin
 perform public.record_feed_collection(feed,'{}',job.id,job.lease_token);
 raise exception 'invalid state accepted';exception when raise_exception then if sqlerrm<>'invalid_collection_state' then raise;end if;end;
 perform public.record_feed_collection(feed,'{"state":"downloaded","etag":"v1","hash":"test-hash","bytes":100,"fileCount":2,"path":"synthetic/archive.zip"}',job.id,job.lease_token);
 perform public.finish_job(job.id,job.lease_token);
 if public.queue_due_feeds()<>0 then raise exception 'interval ignored';end if;
 begin
 perform public.record_feed_collection(feed,'{"state":"failed","error":"late write"}',job.id,job.lease_token);
 raise exception 'stale collection accepted';exception when raise_exception then if sqlerrm<>'stale_lease' then raise;end if;end;
 update editorial.feed_checks set checked_at=now()-interval '2 hours' where feed_id=feed;
 if public.queue_due_feeds()<>1 or public.queue_due_feeds()<>0 then raise exception 'due collection not coalesced';end if;
 select * into job from public.claim_job();
 perform public.record_feed_collection(feed,'{"state":"not_modified"}',job.id,job.lease_token);
 perform public.finish_job(job.id,job.lease_token);
 if (public.feed_cache(feed)->>'hash')<>'test-hash' or (public.feed_cache(feed)->>'etag')<>'v1' then raise exception '304 discarded validators';end if;
 update editorial.feed_checks set last_success=now()-interval '1 day' where feed_id=feed;
 select last_success into previous_success from editorial.feed_checks where feed_id=feed;
 update editorial.feed_checks set checked_at=now()-interval '2 hours' where feed_id=feed;
 perform public.queue_due_feeds();select * into job from public.claim_job();
 perform public.record_feed_collection(feed,'{"state":"failed","error":"source_http_503"}',job.id,job.lease_token);
 if (select last_success from editorial.feed_checks where feed_id=feed) is distinct from previous_success then raise exception 'failure reported as success';end if;
 if (public.feed_cache(feed)->>'hash')<>'test-hash' then raise exception 'failure lost cached source';end if;
 perform public.configure_official_sources(source);
 if (select count(*) from editorial.feeds where id=feed)<>1 or (public.feed_cache(feed)->>'etag')<>'v1' then raise exception 'repeat configuration reset history';end if;
 begin
 perform public.configure_official_sources('[{"url":"https://data.assemblee-nationale.fr.evil.test/file.zip","format":"scrutins","legislature":17,"intervalSeconds":900}]');
 raise exception 'unofficial destination accepted';exception when raise_exception then if sqlerrm<>'invalid_official_source' then raise;end if;end;
 begin
 perform public.configure_source_schedule('https://evil.test/functions/v1/worker',repeat('x',40));
 raise exception 'arbitrary worker accepted';exception when raise_exception then if sqlerrm<>'invalid_worker_url' then raise;end if;end;
 select count(*) into n from editorial.feeds;
 begin
 perform public.enable_official_automation('[{"url":"https://data.assemblee-nationale.fr/new-synthetic.zip","format":"scrutins","legislature":17,"intervalSeconds":900}]','https://abcdefghijklmnopqrst.supabase.co/functions/v1/worker',repeat('x',40));
 raise exception 'missing scheduler prerequisites accepted';exception when raise_exception then if sqlerrm<>'enable_pg_cron_pg_net_and_vault_first' then raise;end if;end;
 if (select count(*) from editorial.feeds)<>n then raise exception 'failed activation left partial sources';end if;
 perform public.finish_job(job.id,job.lease_token);
 update editorial.feed_checks set checked_at=now()-interval '2 hours' where feed_id=feed;
 perform public.enqueue_job('synthetic-active-archive','archive_batch',jsonb_build_object('feed',jsonb_build_object('id',feed)));
 if public.queue_due_feeds()<>0 then raise exception 'collection overtook its active archive';end if;
 select * into job from public.claim_job();
 if job.kind<>'archive_batch' then raise exception 'archive batch not claimed';end if;
 select origin_id into origin from editorial.feeds where id=feed;
 stored_version:=public.ingest_document('https://data.assemblee-nationale.fr/synthetic-test.zip?record=GP',origin,'synthetic-group-version','Synthetic group','Assemblée nationale','full','{}',job.id,job.lease_token);
 perform public.store_group('{"uid":"GP-SYNTHETIC","codeType":"GP","libelle":"Synthetic group","legislature":17,"viMoDe":{"dateDebut":"2024-07-18","dateFin":null}}',job.id,job.lease_token);
 stored_version:=public.ingest_document('https://data.assemblee-nationale.fr/synthetic-test.zip?record=PA',origin,'synthetic-actor-version','Synthetic actor','Assemblée nationale','full','{}',job.id,job.lease_token);
 perform public.store_actor('{"id":"PA-SYNTHETIC","name":"Synthetic actor","mandates":[{"id":"PM-SYNTHETIC","legislature":17,"start":"2024-07-18","end":null,"organs":["GP-SYNTHETIC"]}]}',stored_version,job.id,job.lease_token);
 if not exists(select 1 from editorial.memberships where group_id='GP-SYNTHETIC' and mandate_id='PM-SYNTHETIC' and source_version=stored_version) then raise exception 'official membership not persisted';end if;
 perform public.enqueue_job('synthetic-next-archive','archive_batch',jsonb_build_object('feed',jsonb_build_object('id',feed)));
 select * into next_job from public.claim_job();
 if next_job.kind<>'archive_batch' then raise exception 'editorial preparation starved source imports';end if;
end $$;
set local role anon;
do $$ begin
 begin perform public.configure_official_sources('[]');raise exception 'anonymous configuration accepted';exception when insufficient_privilege then null;end;
 begin perform public.configure_source_schedule('https://abcdefghijklmnopqrst.supabase.co/functions/v1/worker',repeat('x',40));raise exception 'anonymous scheduling accepted';exception when insufficient_privilege then null;end;
 begin perform public.official_source_status();raise exception 'private monitoring exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
\echo 'Source database passed: interval/coalescing, lease fencing, conditional requests, private configuration, failed activation rollback.'
