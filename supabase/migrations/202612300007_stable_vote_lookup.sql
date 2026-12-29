-- The text reference lives beside the identifier, so a lookup never opens the vote records.
alter table editorial.scrutins add column text_ref text;
create index scrutins_text_ref on editorial.scrutins(text_ref) where text_ref is not null;
update editorial.scrutins s set text_ref=v.official->>'text' from editorial.vote_revisions v where v.id=s.current_revision and v.official->>'text' is not null;
drop index editorial.vote_revisions_text;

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
 update editorial.scrutins set current_revision=v,text_ref=p_vote->>'text' where id=p_vote->>'id';
 -- Publications may be collected before the official archive contains their vote.
 for publication in select ver.id from editorial.versions ver join editorial.documents d on d.current_version=ver.id
 where (ver.metadata->'measureRefs') ? (p_vote->>'id') and coalesce(ver.metadata->>'kind','') not in ('scrutin','actor','official') order by ver.collected_at desc,ver.id limit 1 loop
 perform public.enqueue_job('vote:'||v||':'||publication,'prepare',jsonb_build_object('versionId',publication,'measureRefs',jsonb_build_array(p_vote->>'id')));
 end loop;
 return v;
end $$;

-- Scalar subqueries read each selected vote by primary key: a join let the planner scan every record.
create or replace function public.candidate_votes(p_refs text[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(
 (select to_jsonb(v) from editorial.vote_revisions v where v.id=s.current_revision)
 ||jsonb_build_object('group_names',(select coalesce(jsonb_object_agg(gv.group_id,(select g.name from editorial.groups g where g.id=gv.group_id)) filter(where exists(select 1 from editorial.groups g where g.id=gv.group_id)),'{}') from editorial.group_votes gv where gv.revision_id=s.current_revision))
 ),'[]') from editorial.scrutins s where s.current_revision is not null and (s.id=any(p_refs) or s.text_ref=any(p_refs));
$$;
