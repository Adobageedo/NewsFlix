-- Official votes are linked by the identifier of the scrutiny page cited by publications.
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
 if jsonb_array_length(refs)=0 then perform public.enqueue_job('version:'||v,'prepare',jsonb_build_object('versionId',v));end if;
 for measure_ref in select jsonb_array_elements_text(refs) limit 20 loop
 perform public.enqueue_job('version:'||v||':'||measure_ref,'prepare',jsonb_build_object('versionId',v,'measureRefs',jsonb_build_array(measure_ref)));
 end loop;
 return v;
end $$;

create or replace function public.store_vote(p_vote jsonb,p_version uuid,p_job uuid default null,p_token uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;g jsonb;m jsonb;publication uuid;begin
 perform editorial.assert_lease(p_job,p_token);
 insert into editorial.scrutins(id,legislature,number,date) values(p_vote->>'id',(p_vote->>'legislature')::int,p_vote->>'number',(p_vote->>'date')::date) on conflict(id) do nothing;
 insert into editorial.vote_revisions(scrutin_id,source_version,official) values(p_vote->>'id',p_version,p_vote) on conflict(scrutin_id,source_version) do update set official=excluded.official returning id into v;
 for g in select * from jsonb_array_elements(p_vote->'groups') loop
 insert into editorial.group_votes values(v,g->>'id',(g->>'size')::int,g->'counts') on conflict do nothing;
 for m in select * from jsonb_array_elements(g->'members') loop
 insert into editorial.individual_votes values(v,m->>'actorId',m->>'mandateId',m->>'groupId',m->>'position') on conflict do nothing;
 end loop;end loop;
 update editorial.scrutins set current_revision=v where id=p_vote->>'id';
 -- Publications may be collected before the official archive contains their vote.
 for publication in select ver.id from editorial.versions ver join editorial.documents d on d.current_version=ver.id
 where (ver.metadata->'measureRefs') ? (p_vote->>'id') and coalesce(ver.metadata->>'kind','') not in ('scrutin','actor','official') order by ver.collected_at desc,ver.id limit 1 loop
 perform public.enqueue_job('vote:'||v||':'||publication,'prepare',jsonb_build_object('versionId',publication,'measureRefs',jsonb_build_array(p_vote->>'id')));
 end loop;
 return v;
end $$;

create or replace function public.candidate_votes(p_refs text[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(v)||jsonb_build_object('group_names',(select coalesce(jsonb_object_agg(g.id,g.name),'{}') from editorial.group_votes gv join editorial.groups g on g.id=gv.group_id where gv.revision_id=v.id))),'[]') from editorial.vote_revisions v join editorial.scrutins s on s.current_revision=v.id where s.id=any(p_refs) or v.official->>'text'=any(p_refs);
$$;
create or replace function public.candidate_versions(p_version uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]') from (
 select v.id,v.hash,v.content,v.author,v.access,o.name as origin,true as current,d.url,v.metadata
 from editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where v.id=p_version or (v.metadata->'measureRefs') ?| array(select jsonb_array_elements_text(metadata->'measureRefs') from editorial.versions where id=p_version)
 order by (v.id=p_version) desc,(v.metadata->>'kind'='scrutin') desc nulls last,v.collected_at desc,v.id limit 6
 ) x;
$$;
-- The official record and one publication per origin come before repeated origins.
create or replace function public.candidate_versions_for_measure(p_version uuid,p_ref text) returns jsonb language sql stable security definer set search_path='' as $$
 with anchor as (
 select v.id from editorial.versions v join editorial.documents d on d.current_version=v.id
 where v.id=p_version and (v.metadata->'measureRefs') ? p_ref
 ), ranked as (
 select v.id,v.hash,v.content,v.author,v.access,o.name as origin,true as current,d.url,v.metadata,v.collected_at,
 row_number() over(partition by d.origin_id order by (v.id=p_version) desc,v.collected_at desc,v.id) as origin_rank
 from anchor cross join editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where (v.metadata->'measureRefs') ? p_ref and v.access<>'unavailable'
 ) select coalesce(jsonb_agg(x),'[]') from (
 select id,hash,content,author,access,origin,current,url,metadata from ranked
 order by (id=p_version) desc,(metadata->>'kind'='scrutin') desc nulls last,origin_rank,collected_at desc,id limit 6
 ) x;
$$;
