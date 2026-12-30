-- Nominal votes are read from the official record; this table only duplicated them.
set statement_timeout='10min';
create or replace function public.store_vote(p_vote jsonb,p_version uuid,p_job uuid default null,p_token uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;g jsonb;publication uuid;begin
 perform editorial.assert_lease(p_job,p_token);
 insert into editorial.scrutins(id,legislature,number,date) values(p_vote->>'id',(p_vote->>'legislature')::int,p_vote->>'number',(p_vote->>'date')::date) on conflict(id) do nothing;
 insert into editorial.vote_revisions(scrutin_id,source_version,official) values(p_vote->>'id',p_version,p_vote) on conflict(scrutin_id,source_version) do update set official=excluded.official returning id into v;
 for g in select * from jsonb_array_elements(p_vote->'groups') loop
 insert into editorial.group_votes values(v,g->>'id',(g->>'size')::int,g->'counts') on conflict do nothing;
 end loop;
 update editorial.scrutins set current_revision=v,text_ref=p_vote->>'text' where id=p_vote->>'id';
 -- Publications may be collected before the official archive contains their vote.
 for publication in select ver.id from editorial.versions ver join editorial.documents d on d.current_version=ver.id
 where (ver.metadata->'measureRefs') ? (p_vote->>'id') and coalesce(ver.metadata->>'kind','') not in ('scrutin','actor','official') order by ver.collected_at desc,ver.id limit 1 loop
 perform public.enqueue_job('vote:'||v||':'||publication,'prepare',jsonb_build_object('versionId',publication,'measureRefs',jsonb_build_array(p_vote->>'id')));
 end loop;
 return v;
end $$;

-- Emptied only if every row is present in its official record; any difference cancels the migration.
create function editorial.clear_duplicate_votes() returns void language plpgsql set search_path='' as $$
begin
 lock table editorial.individual_votes in access exclusive mode;
 if exists(
 with stored as (
 select revision_id,count(*) as n,sum(hashtextextended(concat_ws('|',actor_id,mandate_id,group_id,position),0)) as checksum from editorial.individual_votes group by revision_id
 ), official as (
 select v.id,count(*) as n,sum(hashtextextended(concat_ws('|',m->>'actorId',m->>'mandateId',m->>'groupId',m->>'position'),0)) as checksum
 from editorial.vote_revisions v cross join lateral jsonb_array_elements(v.official->'groups') g cross join lateral jsonb_array_elements(g->'members') m group by v.id
 ) select 1 from stored left join official on official.id=stored.revision_id where official.id is null or stored.n<>official.n or stored.checksum<>official.checksum
 ) then raise exception 'individual_votes_differ_from_official_records';end if;
 truncate editorial.individual_votes;
end $$;
select editorial.clear_duplicate_votes();
revoke execute on function editorial.clear_duplicate_votes() from public;
reset statement_timeout;
