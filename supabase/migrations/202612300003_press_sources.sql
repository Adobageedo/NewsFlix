create or replace function public.ingest_document(p_url text,p_origin uuid,p_hash text,p_content text,p_author text,p_access text,p_metadata jsonb,p_job uuid default null,p_token uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare doc editorial.documents;v uuid;old uuid;r record;measure_ref text;refs jsonb:=coalesce(p_metadata->'measureRefs','[]');begin
 perform editorial.assert_lease(p_job,p_token);
 insert into editorial.documents(url,origin_id) values(p_url,p_origin) on conflict(url) do nothing;
 select * into doc from editorial.documents where url=p_url for update;old:=doc.current_version;
 insert into editorial.versions(document_id,hash,content,author,access,metadata) values(doc.id,p_hash,p_content,p_author,p_access,p_metadata) on conflict(document_id,hash) do nothing;
 select id into v from editorial.versions where document_id=doc.id and hash=p_hash;
 if v is not distinct from old then return v;end if;
 update editorial.documents set current_version=v where id=doc.id;
 for r in select rev.id,rev.dossier_id,rev.payload->'relation'->>'measureId' as measure_id from editorial.revisions rev join editorial.revision_sources rs on rs.revision_id=rev.id where rs.version_id=old loop
 update editorial.revisions set status='withdrawn',reason='source_corrected' where id=r.id;
 delete from public.publications where revision_id=r.id;
 -- A corrected scrutiny schedules its dossiers once its normalized vote is stored.
 if p_metadata->>'kind' is distinct from 'scrutin' then
 perform public.enqueue_job('correct:'||r.id||':'||v,'prepare',jsonb_build_object('dossierId',r.dossier_id,'versionId',v)||case when r.measure_id is null then '{}' else jsonb_build_object('measureRefs',jsonb_build_array(r.measure_id)) end);
 end if;
 end loop;
 -- Reference records support dossiers but never start one.
 if p_metadata->>'kind' in ('scrutin','actor','official') then return v;end if;
 -- Without an official reference no preparation can succeed: keep the reason without using the worker.
 if jsonb_array_length(refs)=0 then
 insert into editorial.jobs(key,kind,payload,state,error) values('version:'||v,'prepare',jsonb_build_object('versionId',v),'held','held:precise_measure_and_independent_sources_required') on conflict(key) do nothing;
 end if;
 for measure_ref in select jsonb_array_elements_text(refs) limit 20 loop
 perform public.enqueue_job('version:'||v||':'||measure_ref,'prepare',jsonb_build_object('versionId',v,'measureRefs',jsonb_build_array(measure_ref)));
 end loop;
 return v;
end $$;

create function public.configure_press_sources(p_sources jsonb,p_interval_seconds int) returns int language plpgsql security definer set search_path='' as $$
declare source jsonb;origin uuid;n int:=0;begin
 if p_sources is null or jsonb_typeof(p_sources) is distinct from 'array' or jsonb_array_length(p_sources) not between 1 and 50 then raise exception 'invalid_source_list';end if;
 for source in select * from jsonb_array_elements(p_sources) loop
 if coalesce(source->>'name','')='' or coalesce(source->>'url','') !~ '^https://[a-z0-9.-]+/[^[:space:]#]*$' then raise exception 'invalid_press_source';end if;
 insert into editorial.origins(name,kind) values(source->>'name','media') on conflict(name) do nothing;
 select id into origin from editorial.origins where name=source->>'name' and kind='media';
 if origin is null then raise exception 'existing_origin_is_not_a_media';end if;
 insert into editorial.feeds(origin_id,url,enabled,access,allowed_hosts,format,interval_seconds)
 values(origin,source->>'url',true,'preview',array[split_part(source->>'url','/',3)],'rss',p_interval_seconds)
 on conflict(url) do update set enabled=true,interval_seconds=excluded.interval_seconds where editorial.feeds.format='rss' and editorial.feeds.origin_id=excluded.origin_id;
 if not found then raise exception 'existing_source_configuration_conflict';end if;
 n:=n+1;
 end loop;
 return n;
end $$;
revoke execute on function public.configure_press_sources(jsonb,int) from public,anon,authenticated;
grant execute on function public.configure_press_sources(jsonb,int) to service_role;
