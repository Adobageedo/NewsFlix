-- Private editorial store. Only denormalized, gated publications are exposed.
create schema if not exists editorial;
revoke all on schema editorial from public;
create table editorial.origins(id uuid primary key default gen_random_uuid(),name text not null,kind text not null check(kind in ('media','institution','agency')),unique(name));
create table editorial.feeds(id uuid primary key default gen_random_uuid(),origin_id uuid references editorial.origins not null,url text unique not null,enabled boolean not null default true,access text not null default 'preview' check(access in ('full','preview','unavailable')),allowed_hosts text[] not null,format text not null check(format in ('rss','scrutins','official_json')),legislature int,last_collected timestamptz);
create table editorial.documents(id uuid primary key default gen_random_uuid(),url text unique not null,origin_id uuid references editorial.origins not null,current_version uuid);
create table editorial.versions(id uuid primary key default gen_random_uuid(),document_id uuid references editorial.documents not null,hash text not null,content text not null,author text,access text not null check(access in ('full','preview','unavailable')),collected_at timestamptz not null default now(),metadata jsonb not null default '{}',unique(document_id,hash));
alter table editorial.documents add foreign key(current_version) references editorial.versions;
create table editorial.parties(id text primary key,name text not null);
create table editorial.groups(id text primary key,name text not null,legislature int not null,valid_from date not null,valid_to date);
create table editorial.actors(id text primary key,name text not null);
create table editorial.mandates(id text primary key,actor_id text references editorial.actors not null,chamber text not null,legislature int not null,valid_from date not null,valid_to date);
create table editorial.memberships(id uuid primary key default gen_random_uuid(),mandate_id text references editorial.mandates not null,group_id text references editorial.groups,party_id text references editorial.parties,valid_from date not null,valid_to date,source_version uuid references editorial.versions not null,check(valid_to is null or valid_to>=valid_from));
create table editorial.measures(id text primary key,chamber text not null,legislature int not null,dossier_ref text not null,text_ref text not null,article_ref text,amendment_ref text);
create table editorial.text_versions(id uuid primary key default gen_random_uuid(),measure_id text references editorial.measures,version_ref text not null,stage text not null,source_version uuid references editorial.versions not null);
create table editorial.scrutins(id text primary key,legislature int not null,number text not null,date date not null,current_revision uuid,unique(legislature,number));
create table editorial.vote_revisions(id uuid primary key default gen_random_uuid(),scrutin_id text references editorial.scrutins not null,source_version uuid references editorial.versions not null,official jsonb not null,unique(scrutin_id,source_version));
create table editorial.individual_votes(revision_id uuid references editorial.vote_revisions,actor_id text not null,mandate_id text not null,group_id text not null,position text not null check(position in ('for','against','abstain','nonVoting')),primary key(revision_id,actor_id));
create table editorial.group_votes(revision_id uuid references editorial.vote_revisions,group_id text not null,historical_size int not null,counts jsonb not null,primary key(revision_id,group_id));
create table editorial.topics(id uuid primary key default gen_random_uuid(),question text not null);
create table editorial.events(id uuid primary key default gen_random_uuid(),topic_id uuid references editorial.topics,date date not null,source_version uuid references editorial.versions not null);
create table editorial.links(id uuid primary key default gen_random_uuid(),event_id uuid references editorial.events,measure_id text references editorial.measures,scrutin_id text references editorial.scrutins,kind text check(kind in ('direct','neighbor','historical','none')),justification text not null,source_version uuid references editorial.versions not null);
create table editorial.dossiers(id uuid primary key default gen_random_uuid(),topic_id uuid references editorial.topics);
create table editorial.revisions(id uuid primary key default gen_random_uuid(),dossier_id uuid references editorial.dossiers not null,number int not null,payload jsonb not null,status text not null default 'pending' check(status in ('pending','published','withdrawn')),reason text,created_at timestamptz not null default now(),unique(dossier_id,number));
create table editorial.revision_sources(revision_id uuid references editorial.revisions,version_id uuid references editorial.versions,primary key(revision_id,version_id));
create table editorial.arguments(id uuid primary key default gen_random_uuid(),revision_id uuid references editorial.revisions not null,actor_ref text not null,scope text not null check(scope in ('individual','group')),version_id uuid references editorial.versions not null,quote text not null,payload jsonb not null);
create table editorial.article_summaries(revision_id uuid references editorial.revisions,version_id uuid references editorial.versions,payload jsonb not null,primary key(revision_id,version_id));
create table editorial.checks(revision_id uuid references editorial.revisions,code text,pass boolean not null,detail text not null,primary key(revision_id,code));
create table public.publications(id bigint generated always as identity primary key,dossier_id uuid not null,revision_id uuid not null unique,published_at timestamptz not null default now(),payload jsonb not null);
create unique index publication_dossier on public.publications(dossier_id);
alter table public.publications enable row level security;
create policy published_read on public.publications for select to anon,authenticated using(true);
grant select on public.publications to anon,authenticated;
revoke insert,update,delete on public.publications from anon,authenticated;
create table editorial.jobs(id uuid primary key default gen_random_uuid(),key text unique not null,kind text not null,payload jsonb not null,state text not null default 'queued' check(state in ('queued','running','done','held')),attempts int not null default 0,max_attempts int not null default 5,run_after timestamptz not null default now(),lease_until timestamptz,lease_token uuid,error text,created_at timestamptz not null default now());
create table editorial.attempts(id bigint generated always as identity primary key,job_id uuid references editorial.jobs,token uuid not null,started_at timestamptz not null default now(),finished_at timestamptz,error text);
create table editorial.ai_cache(key text primary key,output jsonb not null,tokens int not null,created_at timestamptz not null default now());
create table editorial.budgets(day date primary key,calls int not null,tokens int not null default 0);
-- Functions live in public for PostgREST RPC; all are service-role only.
create function public.enqueue_job(p_key text,p_kind text,p_payload jsonb) returns uuid language sql security definer set search_path='' as $$
 insert into editorial.jobs(key,kind,payload) values(p_key,p_kind,p_payload) on conflict(key) do update set key=excluded.key returning id;
$$;
create function public.claim_job() returns setof editorial.jobs language plpgsql security definer set search_path='' as $$
declare j editorial.jobs;begin
 perform pg_advisory_xact_lock(738123);
 update editorial.jobs set state='held',error='lease_expired_max_attempts' where state='running' and lease_until<now() and attempts>=max_attempts;
 if (select count(*) from editorial.jobs where state='running' and lease_until>now())>=3 then return;end if;
 select * into j from editorial.jobs where (state='queued' and run_after<=now() or state='running' and lease_until<now()) and attempts<max_attempts order by run_after,id for update skip locked limit 1;
 if j.id is null then return;end if;
 update editorial.jobs set state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '90 seconds' where id=j.id returning * into j;
 insert into editorial.attempts(job_id,token) values(j.id,j.lease_token);return next j;
end $$;
create function public.finish_job(p_id uuid,p_token uuid,p_error text default null,p_hold boolean default false) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update editorial.jobs set state=case when p_error is null then 'done' when p_hold or attempts>=max_attempts then 'held' else 'queued' end,error=p_error,run_after=now()+make_interval(secs=>least(3600,30*power(2,attempts)::int)),lease_until=null where id=p_id and lease_token=p_token and state='running' and lease_until>now();
 if not found then return false;end if;
 update editorial.attempts set finished_at=now(),error=p_error where job_id=p_id and token=p_token;return true;
end $$;
create function editorial.assert_lease(p_job uuid,p_token uuid) returns void language plpgsql set search_path='' as $$
begin
 if p_job is not null then
 perform 1 from editorial.jobs where id=p_job and lease_token=p_token and state='running' and lease_until>now() for update;
 if not found then raise exception 'stale_lease';end if;
 end if;
end $$;
create function public.ingest_document(p_url text,p_origin uuid,p_hash text,p_content text,p_author text,p_access text,p_metadata jsonb,p_job uuid default null,p_token uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare doc editorial.documents;v uuid;old uuid;r record;begin
 perform editorial.assert_lease(p_job,p_token);
 insert into editorial.documents(url,origin_id) values(p_url,p_origin) on conflict(url) do nothing;
 select * into doc from editorial.documents where url=p_url for update;old:=doc.current_version;
 insert into editorial.versions(document_id,hash,content,author,access,metadata) values(doc.id,p_hash,p_content,p_author,p_access,p_metadata) on conflict(document_id,hash) do nothing;
 select id into v from editorial.versions where document_id=doc.id and hash=p_hash;
 if v is not distinct from old then return v;end if;
 update editorial.documents set current_version=v where id=doc.id;
 for r in select rev.id,rev.dossier_id from editorial.revisions rev join editorial.revision_sources rs on rs.revision_id=rev.id where rs.version_id=old loop
 update editorial.revisions set status='withdrawn',reason='source_corrected' where id=r.id;
 delete from public.publications where revision_id=r.id;
 perform public.enqueue_job('correct:'||r.id||':'||v,'prepare',jsonb_build_object('dossierId',r.dossier_id,'versionId',v));
 end loop;
 perform public.enqueue_job('version:'||v,'prepare',jsonb_build_object('versionId',v));return v;
end $$;
create function public.editorial_read(p_table text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_table='versions' then return (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'hash',v.hash,'content',v.content,'author',v.author,'access',v.access,'origin',o.name,'current',d.current_version=v.id,'url',d.url,'metadata',v.metadata)),'[]') from editorial.versions v join editorial.documents d on d.id=v.document_id join editorial.origins o on o.id=d.origin_id where v.id=d.current_version);
 elsif p_table='feeds' then return (select coalesce(jsonb_agg(f),'[]') from editorial.feeds f where enabled);
 elsif p_table='memberships' then return (select coalesce(jsonb_agg(x),'[]') from (select m.*,a.id as actor_id,a.name from editorial.memberships m join editorial.mandates md on md.id=m.mandate_id join editorial.actors a on a.id=md.actor_id) x);
 elsif p_table='votes' then return (select coalesce(jsonb_agg(v),'[]') from editorial.vote_revisions v join editorial.scrutins s on s.current_revision=v.id);
 elsif p_table='jobs' then return (select coalesce(jsonb_agg(j),'[]') from editorial.jobs j);
 else raise exception 'unsupported_read';end if;
end $$;
create function public.reserve_ai(p_limit int,p_tokens int) returns boolean language plpgsql security definer set search_path='' as $$
declare n int;begin
 if p_limit<1 or p_tokens<32768 then return false;end if;
 insert into editorial.budgets(day,calls,tokens) values(current_date,1,32768) on conflict(day) do update set calls=editorial.budgets.calls+1,tokens=editorial.budgets.tokens+32768 where editorial.budgets.calls<p_limit and editorial.budgets.tokens+32768<=p_tokens returning calls into n;return n is not null;
end $$;
create function public.ai_cached(p_key text,p_output jsonb default null,p_tokens int default 0) returns jsonb language plpgsql security definer set search_path='' as $$
begin if p_output is not null then insert into editorial.ai_cache values(p_key,p_output,p_tokens,now()) on conflict(key) do nothing;end if;return (select output from editorial.ai_cache where key=p_key);end $$;
create function public.store_vote(p_vote jsonb,p_version uuid,p_job uuid default null,p_token uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;g jsonb;m jsonb;begin
 perform editorial.assert_lease(p_job,p_token);
 insert into editorial.scrutins(id,legislature,number,date) values(p_vote->>'id',(p_vote->>'legislature')::int,p_vote->>'number',(p_vote->>'date')::date) on conflict(id) do nothing;
 insert into editorial.vote_revisions(scrutin_id,source_version,official) values(p_vote->>'id',p_version,p_vote) on conflict(scrutin_id,source_version) do update set official=excluded.official returning id into v;
 for g in select * from jsonb_array_elements(p_vote->'groups') loop
 insert into editorial.group_votes values(v,g->>'id',(g->>'size')::int,g->'counts') on conflict do nothing;
 for m in select * from jsonb_array_elements(g->'members') loop
 insert into editorial.individual_votes values(v,m->>'actorId',m->>'mandateId',m->>'groupId',m->>'position') on conflict do nothing;
 end loop;end loop;
 update editorial.scrutins set current_revision=v where id=p_vote->>'id';return v;
end $$;
create function public.save_revision(p_payload jsonb,p_checks jsonb,p_versions uuid[],p_job uuid,p_token uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare rev uuid;did uuid;num int;ok boolean;c jsonb;v uuid;a jsonb;begin
 perform 1 from editorial.jobs where id=p_job and lease_token=p_token and state='running' and lease_until>now() for update;if not found then raise exception 'stale_lease';end if;
 did:=(p_payload->>'id')::uuid;num:=(p_payload->>'revision')::int;
 perform pg_advisory_xact_lock(hashtext(did::text));
 insert into editorial.dossiers(id) values(did) on conflict do nothing;
 select coalesce(max(number),0)+1 into num from editorial.revisions where dossier_id=did;
 p_payload:=jsonb_set(p_payload,'{revision}',to_jsonb(num));
 insert into editorial.revisions(dossier_id,number,payload) values(did,num,p_payload) on conflict(dossier_id,number) do update set payload=excluded.payload where editorial.revisions.status='pending' returning id into rev;
 if rev is null then return null;end if;
 foreach v in array p_versions loop
 perform 1 from editorial.documents where current_version=v for share;if not found then raise exception 'source_changed';end if;
 insert into editorial.revision_sources values(rev,v) on conflict do nothing;
 end loop;
 for c in select * from jsonb_array_elements(p_checks) loop insert into editorial.checks values(rev,c->>'code',(c->>'pass')::boolean,c->>'detail') on conflict(revision_id,code) do update set pass=excluded.pass,detail=excluded.detail;end loop;
 for a in select * from jsonb_array_elements(p_payload->'articles') loop insert into editorial.article_summaries values(rev,(a->'evidence'->>'versionId')::uuid,a) on conflict do nothing;end loop;
 for a in select * from jsonb_array_elements(p_payload->'arguments') loop insert into editorial.arguments(revision_id,actor_ref,scope,version_id,quote,payload) values(rev,a->>'actor',a->>'scope',(a->'evidence'->>'versionId')::uuid,a->'evidence'->>'quote',a);end loop;
 select count(*)>=10 and bool_and(pass) into ok from editorial.checks where revision_id=rev;
 if ok and cardinality(p_versions)>0 and not exists(select 1 from unnest(array['source_versions','argument_evidence','article_evidence','independent_origins','grounded_narrative','intro_budget','measure_link','bounded_sources','official_numbers','measure_identity']) required(code) where not exists(select 1 from editorial.checks c where c.revision_id=rev and c.code=required.code and c.pass)) then
 delete from public.publications where dossier_id=did;
 insert into public.publications(dossier_id,revision_id,payload) values(did,rev,p_payload);
 update editorial.revisions set status='published',reason=null where id=rev;
 else update editorial.revisions set reason=(select string_agg(code,',') from editorial.checks where revision_id=rev and not pass) where id=rev;end if;
 return rev;
end $$;
create function public.feed_page(p_before bigint default null,p_limit int default 10) returns setof public.publications language sql stable set search_path='' as $$
 select * from public.publications where p_before is null or id<p_before order by id desc limit greatest(1,least(p_limit,30));
$$;
grant execute on function public.feed_page(bigint,int) to anon,authenticated;
-- Lock down every current and future editorial relation and privileged RPC.
do $$ declare t record;begin
 for t in select tablename from pg_tables where schemaname='editorial' loop execute format('alter table editorial.%I enable row level security',t.tablename);end loop;
end $$;
revoke all on all tables in schema editorial from anon,authenticated;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.feed_page(bigint,int) to anon,authenticated;
alter default privileges in schema editorial revoke all on tables from public,anon,authenticated;
-- Immutable private import archives; bounded batches can resume on another invocation.
do $$ begin if to_regclass('storage.buckets') is not null then
 insert into storage.buckets(id,name,public,file_size_limit) values('prisme-imports','prisme-imports',false,60000000) on conflict(id) do nothing;
end if;end $$;
create function public.store_actor(p_actor jsonb,p_version uuid,p_job uuid default null,p_token uuid default null) returns void language plpgsql security definer set search_path='' as $$
declare m jsonb;o jsonb;begin
 perform editorial.assert_lease(p_job,p_token);
 insert into editorial.actors values(p_actor->>'id',p_actor->>'name') on conflict(id) do update set name=excluded.name;
 for m in select * from jsonb_array_elements(p_actor->'mandates') loop
 if (m->>'legislature')::int>0 then
 insert into editorial.mandates values(m->>'id',p_actor->>'id','Assemblée nationale',(m->>'legislature')::int,(m->>'start')::date,(m->>'end')::date) on conflict(id) do update set valid_to=excluded.valid_to;
 for o in select * from jsonb_array_elements(m->'organs') loop
 if exists(select 1 from editorial.groups where id=o#>>'{}') then
 delete from editorial.memberships where mandate_id=m->>'id' and group_id=o#>>'{}';
 insert into editorial.memberships(mandate_id,group_id,valid_from,valid_to,source_version) values(m->>'id',o#>>'{}',(m->>'start')::date,(m->>'end')::date,p_version);
 end if;end loop;end if;end loop;
end $$;
create function public.store_group(p_raw jsonb,p_job uuid default null,p_token uuid default null) returns void language plpgsql security definer set search_path='' as $$
begin
 perform editorial.assert_lease(p_job,p_token);
 if p_raw->>'codeType'='GP' then
 insert into editorial.groups values(p_raw->>'uid',p_raw->>'libelle',(p_raw->>'legislature')::int,(p_raw->'viMoDe'->>'dateDebut')::date,(p_raw->'viMoDe'->>'dateFin')::date) on conflict(id) do update set name=excluded.name,valid_to=excluded.valid_to;
 end if;
end $$;
revoke execute on function public.store_actor(jsonb,uuid,uuid,uuid),public.store_group(jsonb,uuid,uuid) from public,anon,authenticated;
grant execute on function public.store_actor(jsonb,uuid,uuid,uuid),public.store_group(jsonb,uuid,uuid) to service_role;
-- Candidate selection stays inside PostgreSQL; do not download the full corpus per job.
create index version_refs on editorial.versions using gin((metadata->'measureRefs'));
create index version_search on editorial.versions using gin(to_tsvector('french',content));
create function public.candidate_versions(p_version uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]') from (
 select v.id,v.hash,v.content,v.author,v.access,o.name as origin,true as current,d.url,v.metadata
 from editorial.versions v join editorial.documents d on d.current_version=v.id join editorial.origins o on o.id=d.origin_id
 where v.id=p_version or (v.metadata->'measureRefs') ?| array(select jsonb_array_elements_text(metadata->'measureRefs') from editorial.versions where id=p_version)
 order by (v.id=p_version) desc,v.collected_at desc,v.id limit 6
 ) x;
$$;
create function public.candidate_votes(p_refs text[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(v),'[]') from editorial.vote_revisions v join editorial.scrutins s on s.current_revision=v.id where v.official->>'text'=any(p_refs);
$$;
create function public.candidate_memberships(p_actors text[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]') from (
 select m.*,a.id as actor_id,a.name from editorial.memberships m join editorial.mandates md on md.id=m.mandate_id join editorial.actors a on a.id=md.actor_id where a.id=any(p_actors)
 ) x;
$$;
revoke execute on function public.candidate_versions(uuid),public.candidate_votes(text[]),public.candidate_memberships(text[]) from public,anon,authenticated;
grant execute on function public.candidate_versions(uuid),public.candidate_votes(text[]),public.candidate_memberships(text[]) to service_role;
