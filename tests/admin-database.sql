begin;
insert into auth.users(id) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into editorial.admin_users(user_id) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
do $$
declare imported jsonb;job editorial.jobs;begin
 if public.is_admin_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then raise exception 'non-admin authorized';end if;
 begin
 perform public.create_import('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',gen_random_uuid(),'texte.txt','text','text',20,'https://www.assemblee-nationale.fr/test',null,array['PIONTEST123']);
 raise exception 'non-admin import accepted';exception when raise_exception then if sqlerrm<>'admin_required' then raise;end if;end;
 imported:=public.create_import('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','texte.txt','text','text',20,'https://www.assemblee-nationale.fr/test',null,array['PIONTEST123']);
 begin
 perform public.queue_import('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc');raise exception 'missing file queued';
 exception when raise_exception then if sqlerrm<>'uploaded_file_missing_or_wrong_size' then raise;end if;end;
 insert into storage.objects(bucket_id,name,metadata) values('prisme-imports',imported->>'path','{"size":20}');
 perform public.queue_import('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc');
 perform public.queue_import('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc');
 if (select count(*) from editorial.jobs where kind='manual_import')<>1 then raise exception 'duplicate manual import job';end if;
 select * into job from public.claim_job();
 begin
 perform public.complete_import('cccccccc-cccc-4ccc-8ccc-cccccccccccc',job.id,gen_random_uuid());raise exception 'stale lease completed';
 exception when raise_exception then if sqlerrm<>'stale_lease' then raise;end if;end;
 perform public.complete_import('cccccccc-cccc-4ccc-8ccc-cccccccccccc',job.id,job.lease_token,'held:unsupported_source_format');
 perform public.finish_job(job.id,job.lease_token,'held:unsupported_source_format',true);
 if not public.retry_import('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc') then raise exception 'retry failed';end if;
 select * into job from public.claim_job();
 perform public.finish_job(job.id,job.lease_token);
 perform public.enqueue_job('archive-regression','archive_batch',jsonb_build_object('importId','cccccccc-cccc-4ccc-8ccc-cccccccccccc'));
 select * into job from public.claim_job();
 if job.kind<>'archive_batch' then raise exception 'expected archive lease';end if;
 perform public.complete_import('cccccccc-cccc-4ccc-8ccc-cccccccccccc',job.id,job.lease_token,'held:archive_fixture_error');
 perform public.finish_job(job.id,job.lease_token,'held:archive_fixture_error',true);
 if not public.retry_import('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc') then raise exception 'archive retry failed';end if;
 if not exists(select 1 from editorial.jobs where key='archive-regression' and state='queued') then raise exception 'archive was not resumed';end if;
 delete from auth.users where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 if exists(select 1 from editorial.admin_users) then raise exception 'admin membership not deleted';end if;
 if exists(select 1 from editorial.imports where created_by is not null) then raise exception 'uploader identity not anonymized';end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform public.is_admin_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');raise exception 'admin RPC public';exception when insufficient_privilege then null;end;
 begin perform * from editorial.imports;raise exception 'uploads public';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
\echo 'Admin database passed: authorization, upload validation, idempotent enqueue, lease fencing, retry, deletion and private RPCs.'
