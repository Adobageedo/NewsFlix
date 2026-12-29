-- Thousands of official records are stored: selections must not read every full content.
create index documents_current_version on editorial.documents(current_version);
create index versions_collected_at on editorial.versions(collected_at);
create index vote_revisions_text on editorial.vote_revisions((official->>'text')) where official->>'text' is not null;
create index memberships_mandate on editorial.memberships(mandate_id);
create index mandates_actor on editorial.mandates(actor_id);

create or replace function public.candidate_votes(p_refs text[]) returns jsonb language sql stable security definer set search_path='' as $$
 with selected as (
 select s.current_revision as id from editorial.scrutins s where s.id=any(p_refs)
 union
 select v.id from editorial.vote_revisions v join editorial.scrutins s on s.current_revision=v.id where v.official->>'text' is not null and v.official->>'text'=any(p_refs)
 ) select coalesce(jsonb_agg(to_jsonb(v)||jsonb_build_object('group_names',(select coalesce(jsonb_object_agg(g.id,g.name),'{}') from editorial.group_votes gv join editorial.groups g on g.id=gv.group_id where gv.revision_id=v.id))),'[]')
 from selected join editorial.vote_revisions v on v.id=selected.id;
$$;

-- The case expression guarantees that only editorial contents are read.
create or replace view editorial.todays_editorial_versions as
 select v.*,d.origin_id from editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where v.collected_at>=((now() at time zone 'Europe/Paris')::date::timestamp at time zone 'Europe/Paris')
 and v.collected_at<(((now() at time zone 'Europe/Paris')::date+1)::timestamp at time zone 'Europe/Paris')
 and v.access<>'unavailable'
 and case when o.kind in ('media','agency') or v.metadata->>'kind' in ('debate','amendment','text') then length(btrim(v.content))>0 else false end;
