import pg from "pg";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  ingestDocument,
  prepareDossier,
} from "../supabase/functions/_shared/pipeline.ts";
import { Dossier } from "../supabase/functions/_shared/domain.ts";
import { JobSchema } from "../supabase/functions/_shared/contracts/schemas.ts";
import { importScrutin } from "../supabase/functions/worker/jobs/official.ts";
import { createPostgresStore } from "./postgres.ts";
import {
  createDraft,
  createGroupNames,
  createHistories,
  readScrutin,
  scrutinIds,
} from "./votes-fixture.ts";
const database = new pg.Client({
  connectionString:
    "postgres://postgres:prisme-local-only@127.0.0.1:54322/prisme_test",
});
await database.connect();
const store = createPostgresStore(database);
const origins = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
] as const;
const linkedVoteId = scrutinIds[0];
const text = "Les députés ont adopté le texte.";
async function importIdentities(raw: unknown) {
  const source = await ingestDocument({
    store,
    document: {
      url: "https://example.org/identities",
      origin: origins[2],
      content: "Identités synthétiques",
      author: null,
      access: "full",
      metadata: { measureRefs: [], kind: "official" },
    },
  });
  const histories = JSON.stringify(createHistories(raw));
  const rows = `jsonb_to_recordset($1::jsonb) as h(actor_id text,group_id text,name text,valid_from date)`;
  await database.query(
    "insert into editorial.groups select key,value,17,'2022-06-22' from jsonb_each_text($1::jsonb) on conflict do nothing",
    [JSON.stringify(createGroupNames(raw))],
  );
  await database.query(
    `insert into editorial.actors select actor_id,name from ${rows} on conflict do nothing`,
    [histories],
  );
  await database.query(
    `insert into editorial.mandates select actor_id||group_id,actor_id,'Assemblée nationale',17,valid_from from ${rows} on conflict do nothing`,
    [histories],
  );
  await database.query(
    `insert into editorial.memberships(mandate_id,group_id,valid_from,source_version) select actor_id||group_id,group_id,valid_from,$2 from ${rows}`,
    [histories, source],
  );
}
try {
  await database.query("begin");
  await database.query(
    "insert into editorial.origins(id,name,kind) values($1,'Synthetic A','media'),($2,'Synthetic B','media'),($3,'Assemblée nationale','institution')",
    [...origins],
  );
  for (const id of scrutinIds) {
    const raw = readScrutin(id);
    await importIdentities(raw);
    const versionIds: string[] = [];
    for (const origin of origins.slice(0, 2))
      versionIds.push(
        await ingestDocument({
          store,
          document: {
            url: `https://example.org/${origin}/${id}`,
            origin,
            content: text,
            author: null,
            access: "preview",
            // For the first vote, only the first publisher cites the official page.
            metadata: {
              measureRefs: id === linkedVoteId && versionIds.length ? [] : [id],
            },
          },
        }),
      );
    if (id === linkedVoteId)
      assert.equal(
        await store.rpc({
          name: "link_articles",
          args: {
            p_links: [
              { anchorId: versionIds[0], articleId: versionIds[1], score: 5 },
            ],
          },
        }),
        1,
      );
    await database.query("delete from editorial.attempts");
    await database.query("delete from editorial.jobs");
    await importScrutin({ raw, origin: origins[2], store });
    const job = JobSchema.parse(
      (await database.query("select * from public.claim_job()")).rows[0],
    );
    assert.equal(
      await prepareDossier({
        store,
        job,
        model: {
          prepare: async () => ({
            value: createDraft({ versionIds, text }),
            tokens: 1,
          }),
        },
        limits: { calls: 20, tokens: 500000, model: "synthetic-test" },
      }),
      "published",
    );
  }
  const published = z
    .array(z.object({ payload: Dossier }))
    .parse((await database.query("select * from public.feed_page()")).rows);
  assert.deepEqual(
    published.map(({ payload }) => payload.vote?.totals.for),
    [146, 105, 231, 305],
  );
  assert.deepEqual(
    published.map(({ payload }) =>
      payload.relation.justification.includes("sans renvoi direct"),
    ),
    [false, false, false, true],
  );
  await importScrutin({
    raw: {
      ...z.object({}).passthrough().parse(readScrutin("VTANR5L17V852")),
      corrected: true,
    },
    origin: origins[2],
    store,
  });
  assert.equal(
    (await database.query("select * from public.feed_page()")).rowCount,
    3,
  );
  console.log(
    "E2E votes passed: four official votes published, one with coverage linked by subject, corrected vote withdrawn. Synthetic press, identities and model.",
  );
  await database.query("rollback");
} finally {
  await database.end();
}
