begin;
do $$ declare assembly uuid;press_a uuid;press_b uuid;article uuid;other_article uuid;record uuid;result jsonb;vote jsonb;begin
 insert into editorial.origins(name,kind) values('Synthetic Assembly','institution') returning id into assembly;
 insert into editorial.origins(name,kind) values('Synthetic press A','media') returning id into press_a;
 insert into editorial.origins(name,kind) values('Synthetic press B','media') returning id into press_b;
 article:=public.ingest_document('https://press-a.example/1',press_a,'a','Synthetic article.',null,'preview','{"measureRefs":["VTANR5L17V1","VTANR5L17V2"]}');
 if (select count(*) from editorial.jobs where kind='prepare' and jsonb_array_length(payload->'measureRefs')=1)<>2 then raise exception 'one preparation per measure expected';end if;
 other_article:=public.ingest_document('https://press-b.example/1',press_b,'b','Independent article.',null,'preview','{"measureRefs":["VTANR5L17V1"]}');
 perform public.ingest_document('https://press-a.example/'||i,press_a,'a'||i,'Repeated origin.',null,'preview','{"measureRefs":["VTANR5L17V1"]}') from generate_series(2,9) i;
 delete from editorial.jobs;
 record:=public.ingest_document('https://www.assemblee-nationale.fr/dyn/17/scrutins/1',assembly,'s','{}','Assemblée nationale','full','{"measureRefs":["VTANR5L17V1"],"kind":"scrutin"}');
 perform public.ingest_document('https://data.assemblee-nationale.fr/a?record=PA1',assembly,'p','{}','Assemblée nationale','full','{"measureRefs":[],"kind":"actor"}');
 if exists(select 1 from editorial.jobs) then raise exception 'reference record started a dossier';end if;
 vote:='{"id":"VTANR5L17V1","legislature":17,"number":"1","date":"2025-01-01","text":null,"groups":[]}';
 perform public.store_vote(vote,record);perform public.store_vote(vote,record);
 if (select count(*) from editorial.jobs where key like 'vote:%' and payload->'measureRefs'='["VTANR5L17V1"]')<>1 then raise exception 'late vote did not schedule its publications once';end if;
 result:=public.candidate_votes(array['VTANR5L17V1']);
 if jsonb_array_length(result)<>1 or result->0->>'source_version'<>record::text then raise exception 'vote not found by official identifier';end if;
 result:=public.candidate_versions_for_measure(article,'VTANR5L17V1');
 if result->0->>'id'<>article::text or not result @> jsonb_build_array(jsonb_build_object('id',record)) or not result @> jsonb_build_array(jsonb_build_object('id',other_article)) then raise exception 'official record or independent origin crowded out';end if;
end $$;
rollback;
\echo 'Vote links passed: per-measure preparation, silent reference records, late votes, official identifiers and origin diversity.'
begin;
do $$ declare press uuid;v uuid;begin
 if public.configure_press_sources('[{"name":"Synthetic press","url":"https://press.example/rss"}]',7200)<>1 then raise exception 'press feed not configured';end if;
 perform public.configure_press_sources('[{"name":"Synthetic press","url":"https://press.example/rss"}]',7200);
 if (select count(*) from editorial.feeds where format='rss' and access='preview' and allowed_hosts=array['press.example'])<>1 then raise exception 'press feed duplicated or too permissive';end if;
 begin perform public.configure_press_sources('[{"name":"Synthetic press","url":"http://press.example/rss"}]',7200);raise exception 'insecure feed accepted';exception when raise_exception then if sqlerrm<>'invalid_press_source' then raise;end if;end;
 select id into press from editorial.origins where name='Synthetic press';
 v:=public.ingest_document('https://press.example/a',press,'h','No official link.',null,'preview','{"measureRefs":[]}');
 if not exists(select 1 from editorial.jobs where key='version:'||v and state='held' and attempts=0 and error like 'held:precise_measure%') then raise exception 'unlinked article used the worker or lost its reason';end if;
end $$;
set local role anon;
do $$ begin
 begin perform public.configure_press_sources('[]',7200);raise exception 'press configuration exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
\echo 'Press sources passed: configuration, HTTPS, private access and unlinked articles held without worker time.'
begin;
do $$ declare lcp uuid;press uuid[];o uuid;anchor uuid;articles uuid[]:='{}';v uuid;links jsonb;result jsonb;begin
 insert into editorial.origins(name,kind) values('Synthetic LCP','media') returning id into lcp;
 anchor:=public.ingest_document('https://lcp.example/1',lcp,'a','Cites the vote.',null,'preview','{"title":"Vote","measureRefs":["VTANR5L17V1","VTANR5L17V2"]}');
 for i in 1..4 loop
 insert into editorial.origins(name,kind) values('Synthetic publisher '||i,'media') returning id into o;press:=press||o;
 articles:=articles||public.ingest_document('https://p'||i||'.example/1',o,'b'||i,'Same subject.',null,'preview','{"title":"Same","measureRefs":[]}');
 end loop;
 if jsonb_array_length(public.recent_articles())<5 then raise exception 'recent press articles missing';end if;
 delete from editorial.jobs;
 select jsonb_agg(jsonb_build_object('anchorId',anchor,'articleId',articles[i],'score',10-i)) into links from generate_series(1,4) i;
 if public.link_articles(links)<>3 or public.link_articles(links)<>0 then raise exception 'links not limited to three publishers or not idempotent';end if;
 if exists(select 1 from editorial.article_links where article_version=articles[4]) then raise exception 'weakest link kept';end if;
 if (select count(*) from editorial.jobs where key like 'link:%')<>2 then raise exception 'one preparation per measure expected after linking';end if;
 if public.link_articles(jsonb_build_array(jsonb_build_object('anchorId',articles[1],'articleId',articles[2],'score',9),jsonb_build_object('anchorId',anchor,'articleId',anchor,'score',9)))<>0 then raise exception 'article without a vote used as anchor';end if;
 result:=public.candidate_versions_for_measure(anchor,'VTANR5L17V1');
 if jsonb_array_length(result)<>4 or result->0->>'linked'<>'false' or (select count(*) from jsonb_array_elements(result) c where (c->>'linked')::boolean)<>3 then raise exception 'linked coverage missing or not flagged';end if;
 if jsonb_array_length(public.candidate_versions_for_measure(articles[1],'VTANR5L17V1'))<>0 then raise exception 'linked article became its own anchor';end if;
 -- A corrected article loses its link until it is matched again.
 v:=public.ingest_document('https://p1.example/1',press[1],'b1-corrected','Corrected.',null,'preview','{"title":"Same","measureRefs":[]}');
 if jsonb_array_length(public.candidate_versions_for_measure(anchor,'VTANR5L17V1'))<>3 then raise exception 'outdated article still selected';end if;
 if public.link_articles(jsonb_build_array(jsonb_build_object('anchorId',anchor,'articleId',v,'score',9)))<>1 then raise exception 'corrected article not linked again';end if;
end $$;
set local role anon;
do $$ begin
 begin perform public.recent_articles();raise exception 'press corpus exposed';exception when insufficient_privilege then null;end;
 begin perform public.link_articles('[]');raise exception 'linking exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
\echo 'Related articles passed: three publishers, idempotence, flagged coverage, corrections and private access.'
begin;
delete from editorial.attempts;delete from editorial.jobs;
do $$ declare first editorial.jobs;second editorial.jobs;begin
 perform public.enqueue_job('votes','archive_batch','{"feed":{"format":"scrutins"}}');
 perform public.enqueue_job('identities','archive_batch','{"feed":{"format":"official_json"}}');
 update editorial.jobs set run_after=now()-interval '1 hour' where key='votes';
 select * into first from public.claim_job();select * into second from public.claim_job();
 if first.key<>'identities' or second.key<>'votes' then raise exception 'identities not imported before votes';end if;
end $$;
rollback;
\echo 'Import priority passed: identities before votes.'
begin;
do $$ declare o uuid;v uuid;plan text;line text;body text;mode text;begin
 insert into editorial.origins(name,kind) values('Synthetic volume','institution') returning id into o;
 insert into editorial.documents(url,origin_id) values('https://volume.example/1',o) returning id into v;
 insert into editorial.versions(document_id,hash,content,access) values(v,'h','{}','full') returning id into v;
 insert into editorial.scrutins(id,legislature,number,date,text_ref) select 'VOLUME'||i,99,i::text,'2025-01-01',case when i=7 then 'TEXTE7' end from generate_series(1,3000) i;
 insert into editorial.vote_revisions(scrutin_id,source_version,official) select 'VOLUME'||i,v,jsonb_build_object('id','VOLUME'||i) from generate_series(1,3000) i;
 update editorial.scrutins s set current_revision=r.id from editorial.vote_revisions r where r.scrutin_id=s.id and s.legislature=99;
 insert into editorial.group_votes select id,'G'||g,10,'{}' from editorial.vote_revisions,generate_series(1,12) g;
 if jsonb_array_length(public.candidate_votes(array['VOLUME3']))<>1 or jsonb_array_length(public.candidate_votes(array['TEXTE7']))<>1 or jsonb_array_length(public.candidate_votes(array['VOLUME7','TEXTE7']))<>1 then raise exception 'vote missing or duplicated';end if;
 -- Checks the function's own query with both kinds of plan the server may choose.
 select replace(prosrc,'p_refs','$1') into body from pg_proc where proname='candidate_votes';
 execute 'prepare vote_lookup(text[]) as '||body;
 foreach mode in array array['force_generic_plan','force_custom_plan'] loop
 perform set_config('plan_cache_mode',mode,true);plan:='';
 for line in execute 'explain execute vote_lookup(array[''VOLUME3''])' loop plan:=concat(plan,line,chr(10));end loop;
 if plan ~ 'Seq Scan on (vote_revisions|group_votes)' then raise exception 'every vote is read to find one: %',plan;end if;
 end loop;
 deallocate vote_lookup;
end $$;
rollback;
\echo 'Vote selection passed: one result per vote, without reading every record.'
begin;
do $$ declare o uuid;v uuid;r uuid;vote jsonb;begin
 insert into editorial.origins(name,kind) values('Synthetic nominal','institution') returning id into o;
 v:=public.ingest_document('https://nominal.example/1',o,'h','{}',null,'full','{"kind":"scrutin","measureRefs":["NOMINAL1"]}');
 vote:='{"id":"NOMINAL1","legislature":98,"number":"1","date":"2025-01-01","text":null,"groups":[{"id":"G","size":2,"counts":{},"members":[{"actorId":"A","mandateId":"M","groupId":"G","position":"for"},{"actorId":"B","mandateId":"N","groupId":"G","position":"against"}]}]}';
 r:=public.store_vote(vote,v);
 if exists(select 1 from editorial.individual_votes where revision_id=r) then raise exception 'nominal votes duplicated';end if;
 if jsonb_array_length(public.candidate_votes(array['NOMINAL1'])->0->'official'->'groups'->0->'members')<>2 then raise exception 'nominal votes missing from the official record';end if;
 insert into editorial.individual_votes values(r,'A','M','G','for'),(r,'B','N','G','for');
 begin perform editorial.clear_duplicate_votes();raise exception 'different votes were deleted';exception when raise_exception then if sqlerrm<>'individual_votes_differ_from_official_records' then raise;end if;end;
 update editorial.individual_votes set position='against' where revision_id=r and actor_id='B';
 perform editorial.clear_duplicate_votes();
 if exists(select 1 from editorial.individual_votes) then raise exception 'duplicates kept';end if;
end $$;
rollback;
\echo 'Nominal votes passed: kept in official records, duplicates cleared only when identical.'
