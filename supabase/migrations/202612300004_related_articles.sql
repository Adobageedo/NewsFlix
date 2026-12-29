-- An article citing an official vote anchors coverage of the same subject by other publishers.
create table editorial.article_links(anchor_version uuid references editorial.versions not null,article_version uuid references editorial.versions not null,score numeric not null,created_at timestamptz not null default now(),primary key(anchor_version,article_version));
create index article_links_article on editorial.article_links(article_version);

create function public.recent_articles() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]') from (
 select v.id,o.name as origin,coalesce(v.metadata->>'title','') as title,left(v.content,600) as excerpt,v.metadata->>'date' as date,coalesce(v.metadata->'measureRefs','[]') as "measureRefs"
 from editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where o.kind='media' and v.access<>'unavailable' and v.metadata->>'kind' is null and v.collected_at>now()-interval '5 days'
 order by v.collected_at desc,v.id limit 2000
 ) x;
$$;

-- Keeps the three best publishers per anchor, then prepares its votes again only when a link was added.
create function public.link_articles(p_links jsonb) returns int language plpgsql security definer set search_path='' as $$
declare link record;anchor uuid;measure_ref text;linked text;added uuid[]:='{}';n int:=0;begin
 perform pg_advisory_xact_lock(hashtext('article_links'));
 for link in select (l->>'anchorId')::uuid as anchor_id,(l->>'articleId')::uuid as article_id,(l->>'score')::numeric as score from jsonb_array_elements(p_links) l order by (l->>'score')::numeric desc loop
 continue when not exists(select 1 from editorial.versions a join editorial.documents da on da.current_version=a.id cross join editorial.versions b join editorial.documents db on db.current_version=b.id
 where a.id=link.anchor_id and b.id=link.article_id and da.origin_id<>db.origin_id and jsonb_array_length(coalesce(a.metadata->'measureRefs','[]'))>0 and jsonb_array_length(coalesce(b.metadata->'measureRefs','[]'))=0);
 continue when (select count(*)>=3 or bool_or(d.origin_id=(select origin_id from editorial.documents where current_version=link.article_id)) from editorial.article_links al join editorial.documents d on d.current_version=al.article_version where al.anchor_version=link.anchor_id);
 insert into editorial.article_links(anchor_version,article_version,score) values(link.anchor_id,link.article_id,link.score) on conflict do nothing;
 if found then n:=n+1;if not link.anchor_id=any(added) then added:=added||link.anchor_id;end if;end if;
 end loop;
 foreach anchor in array added loop
 select md5(string_agg(al.article_version::text,',' order by al.article_version)) into linked from editorial.article_links al join editorial.documents d on d.current_version=al.article_version where al.anchor_version=anchor;
 for measure_ref in select r from editorial.versions v,jsonb_array_elements_text(v.metadata->'measureRefs') r where v.id=anchor limit 20 loop
 continue when exists(select 1 from editorial.jobs where kind='prepare' and state='queued' and payload->>'versionId'=anchor::text and payload->'measureRefs'=jsonb_build_array(measure_ref));
 perform public.enqueue_job('link:'||anchor||':'||linked||':'||measure_ref,'prepare',jsonb_build_object('versionId',anchor,'measureRefs',jsonb_build_array(measure_ref)));
 end loop;end loop;
 return n;
end $$;

-- Coverage linked through an anchor is flagged, because it does not cite the vote itself.
create or replace function public.candidate_versions_for_measure(p_version uuid,p_ref text) returns jsonb language sql stable security definer set search_path='' as $$
 with direct as (
 select v.id from editorial.versions v join editorial.documents d on d.current_version=v.id
 where (v.metadata->'measureRefs') ? p_ref and v.access<>'unavailable'
 ), selected as (
 select id,false as linked from direct
 union all
 select distinct al.article_version,true from editorial.article_links al join direct on direct.id=al.anchor_version where al.article_version not in (select id from direct)
 ), ranked as (
 select v.id,v.hash,v.content,v.author,v.access,o.name as origin,true as current,d.url,v.metadata,s.linked,v.collected_at,
 row_number() over(partition by d.origin_id order by (v.id=p_version) desc,s.linked,v.collected_at desc,v.id) as origin_rank
 from selected s join editorial.versions v on v.id=s.id join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where v.access<>'unavailable' and exists(select 1 from direct where id=p_version)
 ) select coalesce(jsonb_agg(x),'[]') from (
 select id,hash,content,author,access,origin,current,url,metadata,linked from ranked
 order by (id=p_version) desc,(metadata->>'kind'='scrutin') desc nulls last,origin_rank,linked,collected_at desc,id limit 6
 ) x;
$$;
revoke execute on function public.recent_articles(),public.link_articles(jsonb) from public,anon,authenticated;
grant execute on function public.recent_articles(),public.link_articles(jsonb) to service_role;
