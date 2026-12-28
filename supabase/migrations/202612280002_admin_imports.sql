create table editorial.admin_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table editorial.imports (
 id uuid primary key,
 created_by uuid references auth.users(id) on delete set null,
 filename text not null check(length(filename) between 1 and 150),
 kind text not null check(kind in ('debate','amendment','text','scrutins','actors')),
 format text not null check(format in ('json','xml','text','zip')),
 size bigint not null check(size between 1 and 20000000),
 path text unique not null,
 source_url text not null check(source_url ~ '^https://(data\.assemblee-nationale\.fr|www\.assemblee-nationale\.fr|www\.senat\.fr|data\.senat\.fr|www\.legifrance\.gouv\.fr)/'),
 origin_id uuid not null references editorial.origins,
 author text,
 measure_refs text[] not null default '{}',
 status text not null default 'uploading' check(status in ('uploading','queued','processing','done','held')),
 error text,
 created_at timestamptz not null default now(),
 finished_at timestamptz
);
alter table editorial.admin_users enable row level security;
alter table editorial.imports enable row level security;
revoke all on editorial.admin_users,editorial.imports from public,anon,authenticated;
create function public.is_admin_user(p_user_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from editorial.admin_users where user_id=p_user_id);
$$;
create function public.create_import(p_user_id uuid,p_import_id uuid,p_filename text,p_kind text,p_format text,p_size bigint,p_source_url text,p_author text,p_measure_refs text[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare origin uuid;created editorial.imports;begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 -- Serialize quota checks and insertions for the same administrator across requests.
 perform 1 from editorial.admin_users where user_id=p_user_id for no key update;
 if (select count(*) from editorial.imports where created_by=p_user_id and (status in ('queued','processing') or status='uploading' and created_at>now()-interval '2 hours'))>=10 then raise exception 'active_import_limit';end if;
 if (select count(*) from editorial.imports where created_by=p_user_id and created_at>=now()-interval '1 day')>=100 then raise exception 'daily_import_limit';end if;
 if cardinality(p_measure_refs)>20 then raise exception 'too_many_measure_refs';end if;
 insert into editorial.origins(name,kind) values('Assemblée nationale','institution') on conflict(name) do update set name=excluded.name returning id into origin;
 if p_source_url like 'https://www.senat.fr/%' or p_source_url like 'https://data.senat.fr/%' then
 insert into editorial.origins(name,kind) values('Sénat','institution') on conflict(name) do update set name=excluded.name returning id into origin;
 elsif p_source_url like 'https://www.legifrance.gouv.fr/%' then
 insert into editorial.origins(name,kind) values('Légifrance','institution') on conflict(name) do update set name=excluded.name returning id into origin;
 end if;
 insert into editorial.imports(id,created_by,filename,kind,format,size,path,source_url,origin_id,author,measure_refs)
 values(p_import_id,p_user_id,p_filename,p_kind,p_format,p_size,'manual/'||p_import_id||'.'||case when p_format='text' then 'txt' else p_format end,p_source_url,origin,p_author,p_measure_refs) returning * into created;
 return to_jsonb(created);
end $$;
create function public.queue_import(p_user_id uuid,p_import_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare imported editorial.imports;begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 -- Keep upload validation and enqueue atomic with respect to retries and duplicate submissions.
 select * into imported from editorial.imports where id=p_import_id and created_by=p_user_id for no key update;
 if imported.id is null then raise exception 'import_not_found';end if;
 if imported.status<>'uploading' then return imported.status in ('queued','processing','done');end if;
 if not exists(select 1 from storage.objects where bucket_id='prisme-imports' and name=imported.path and (metadata->>'size')::bigint=imported.size) then raise exception 'uploaded_file_missing_or_wrong_size';end if;
 perform public.enqueue_job('manual-import:'||imported.id,'manual_import',jsonb_build_object('importId',imported.id));
 update editorial.imports set status='queued',error=null where id=imported.id;
 return true;
end $$;
create function public.get_import(p_import_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(i) from editorial.imports i where id=p_import_id and status<>'uploading';
$$;
create function public.complete_import(p_import_id uuid,p_job uuid,p_token uuid,p_error text default null) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform editorial.assert_lease(p_job,p_token);
 if p_job is null or not exists(select 1 from editorial.jobs where id=p_job and kind in ('manual_import','archive_batch') and payload->>'importId'=p_import_id::text) then raise exception 'import_job_mismatch';end if;
 update editorial.imports set status=case when p_error is null then 'done' when p_error like 'held:%' or exists(select 1 from editorial.jobs where id=p_job and attempts>=max_attempts) then 'held' else 'queued' end,error=left(p_error,500),finished_at=case when p_error is null or p_error like 'held:%' then now() else null end where id=p_import_id;
 return found;
end $$;
create function public.retry_import(p_user_id uuid,p_import_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 update editorial.jobs j set state='queued',attempts=0,run_after=now(),lease_until=null,lease_token=null,error=null
 where (j.key='manual-import:'||p_import_id or j.kind='archive_batch' and j.payload->>'importId'=p_import_id::text) and j.state='held' and exists(select 1 from editorial.imports i where i.id=p_import_id and i.status='held');
 if not found then return false;end if;
 update editorial.imports set status='queued',error=null,finished_at=null where id=p_import_id;return true;
end $$;
create function public.admin_overview(p_user_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin_user(p_user_id) then raise exception 'admin_required';end if;
 return jsonb_build_object(
 'imports',(select coalesce(jsonb_agg(x),'[]') from (select * from editorial.imports order by created_at desc,id limit 100) x),
 'jobs',(select coalesce(jsonb_agg(x),'[]') from (select id,kind,state,attempts,error,created_at from editorial.jobs order by created_at desc,id limit 100) x),
 'pending',(select coalesce(jsonb_agg(x),'[]') from (select id,reason,created_at from editorial.revisions where status='pending' order by created_at desc,id limit 100) x)
 );
end $$;
revoke execute on function public.is_admin_user(uuid),public.create_import(uuid,uuid,text,text,text,bigint,text,text,text[]),public.queue_import(uuid,uuid),public.get_import(uuid),public.complete_import(uuid,uuid,uuid,text),public.retry_import(uuid,uuid),public.admin_overview(uuid) from public,anon,authenticated;
grant execute on function public.is_admin_user(uuid),public.create_import(uuid,uuid,text,text,text,bigint,text,text,text[]),public.queue_import(uuid,uuid),public.get_import(uuid),public.complete_import(uuid,uuid,uuid,text),public.retry_import(uuid,uuid),public.admin_overview(uuid) to service_role;
