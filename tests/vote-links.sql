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
