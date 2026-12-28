-- Configuration template, deliberately not auto-seeded or published.
-- Confirm permissions, format and availability before enabling any feed.
insert into editorial.origins(name,kind) values('Assemblée nationale','institution'),('LCP','media') on conflict(name) do nothing;
insert into editorial.feeds(origin_id,url,enabled,access,allowed_hosts,format,legislature)
select id,'https://data.assemblee-nationale.fr/static/openData/repository/17/loi/scrutins/Scrutins.json.zip',false,'full',array['data.assemblee-nationale.fr'],'scrutins',17 from editorial.origins where name='Assemblée nationale'
on conflict(url) do nothing;
-- Add RSS URLs verified with the publisher, defaulting to preview access.
-- Add actor/organe archives using format official_json, after checking the actual JSON.
-- Source quotations and individual identities are required; missing records block publication.
